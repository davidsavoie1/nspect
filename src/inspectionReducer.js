import { equal } from "./equal.js";
import { childActivation, isNodeActive } from "./activation.js";
import {
  entries,
  fromEntries,
  get,
  getFromValue,
  getOwn,
  isArr,
  isColl,
  isFunc,
  keys,
  setInPlace,
  then,
  typeOf,
} from "./util.js";
import { DEPS, DEPS_SEPARATOR, ERRORS, OWN } from "./constants.js";
import { unflex } from "./flex.js";
import { getPred } from "./pred.js";
import { createRequiredPred, hasRequiredRule } from "./required.js";
import { flatMapErrors, isResult, tagAsResult } from "./results.js";
import { getSpread } from "./spreadHelpers.js";
import {
  anyDepChanged,
  combineSyncPreds,
  createCollTypePred,
  validatePred,
} from "./inspectionHelpers.js";

/**
 * @typedef {object} InspectionState
 * @property {*} [active]
 * @property {*} [deps]
 * @property {boolean} [differs]
 * @property {*} [required]
 * @property {*} [res]
 * @property {*} [value]
 */

/** @returns {InspectionState | PromiseLike<InspectionState>} */
export function inspectionReducer(
  prevAcc = {},
  nextValue,
  {
    active = undefined,
    key = undefined,
    messages = undefined,
    path = [],
    prevRootValue = undefined,
    required = undefined,
    rootValue = undefined,
    selection: selectionArg = true,
    selectionPlan = undefined,
    dynamicSelection = false,
    spec: specArg = undefined,
  } = {}
) {
  /* PREPARATION */
  const selection = selectionPlan ? selectionPlan.selection : selectionArg;
  if (dynamicSelection && !selection) {
    return {
      active,
      required,
      value: nextValue,
      differs: !equal(prevAcc.value, nextValue),
    };
  }

  const spec = selectionPlan?.children
    ? selectionPlan.spec
    : unflex(specArg, nextValue, getFrom);

  const {
    active: prevActive,
    deps: prevDeps,
    required: prevRequired,
    res: prevRes,
    value: prevValue,
  } = prevAcc;

  const prevIsActive = isNodeActive(prevActive);
  const isActive = isNodeActive(active);
  const activated = !prevIsActive && isActive;

  const depChanged = anyDepChanged({
    deps: prevDeps,
    path,
    prevRootValue,
    rootValue,
  });

  /* A selector can change which rules apply even when this value is unchanged. */
  const invalidated = dynamicSelection || activated || depChanged;

  const shouldValidate =
    !!selection && (hasRequiredRule(required) || nextValue !== undefined);

  const firstColl = [spec, required, selection].find(isColl);
  const collType = firstColl && typeOf(firstColl);

  /* Create a predicate function that will check synchronously all "meta" data,
   * such as presence, requirement or collection type. */
  const checkMeta = tagAsResult(
    combineSyncPreds(
      createRequiredPred(required, messages),
      createCollTypePred(collType)
    )
  );

  const ownPred = getPred(spec);

  let ownDeps;

  /* Create `getFrom` pred validation second argument */
  function getFrom(relPathOrFn) {
    if (isFunc(relPathOrFn)) {
      /* If a dependency is a function, set ownDeps to true so that
       * result will always be invalidated, since we don't know
       * what potential side-effect the function might invoke. */
      ownDeps = true;
      return relPathOrFn();
    }

    /* Keep track of dependencies so that, on next inspection,
     * if any of those values changes, it will invalidate this result. */
    if (isArr(relPathOrFn)) {
      /* Typed paths may contain keys that cannot be serialized safely.
       * Until dependencies use a typed representation too, conservatively
       * invalidate the node on every inspection. */
      ownDeps = true;
    } else {
      ownDeps = [ownDeps || "", relPathOrFn]
        .filter((x) => x)
        .join(DEPS_SEPARATOR);
    }

    return getFromValue(relPathOrFn, path, rootValue);
  }

  /* Prepare a predicate function to validate own predicate. */
  const validateOwn = (x) => {
    if (!isActive) return undefined;
    return validatePred(x, {
      getFrom,
      key,
      messages,
      path,
      pred: ownPred,
      rootValue,
    });
  };

  /* EXECUTION */

  /* If not a collection, replace value entirely */
  if (!isColl(nextValue)) {
    const differs = !equal(prevValue, nextValue);
    const metaRes = checkMeta(nextValue);
    const baseReturn = {
      active,
      differs,
      required,
    };

    if (invalidated || differs || !equal(prevRequired, required)) {
      /* If value did change, return undefined when inactive,
       * invalid meta result if invalid
       * or validate next value. */
      return then(
        !isActive || !shouldValidate
          ? undefined
          : metaRes !== true
            ? metaRes
            : validateOwn(nextValue),

        (nextRes) => ({
          ...baseReturn,
          deps: ownDeps,
          res: nextRes,
          value: nextValue,
        })
      );
    } else {
      /* If inactive or not to be validated, return undefined result. */
      if (!isActive || !shouldValidate)
        return {
          ...prevAcc,
          ...baseReturn,
          res: undefined,
        };

      /* If meta result is invalid, return as new result. */
      if (metaRes !== true)
        return {
          ...prevAcc,
          ...baseReturn,
          res: metaRes,
        };

      /* Otherwise, reuse previous result and accumulator value. */
      return {
        ...prevAcc,
        ...baseReturn,
      };
    }
  }

  /* If collection, reduce children in new reduced values */
  const nextType = typeOf(nextValue);
  /* A marked previous result came from a complete alternative spec. Its
   * children are not cached results of the current collection spec. */
  const prevChildRes = isResult(prevRes) ? undefined : prevRes;

  const allKeys = [spec, required, selection, nextValue]
    .filter(isColl)
    .flatMap(keys)
    .reduce((ks, k) => (ks.includes(k) || k === "..." ? ks : [...ks, k]), []);

  return then(
    allKeys.reduce(
      (accMaybePromise, k) => {
        return then(accMaybePromise, (acc) => {
          const subVal = get(k, nextValue);

          const subSelection = isColl(selection)
            ? (get(k, selection) ?? getSpread(selection) ?? false)
            : selection;

          const subAcc =
            typeOf(prevValue) !== nextType
              ? {}
              : {
                  active: childActivation(prevActive, k),
                  deps: get(k, prevDeps),
                  required: get(k, prevRequired),
                  res: get(k, prevChildRes),
                  value: get(k, prevValue),
                };

          return then(
            inspectionReducer(subAcc, subVal, {
              active: childActivation(active, k),
              key: k,
              messages,
              path: [...path, k],
              prevRootValue,
              required: get(k, required),
              rootValue,
              selection: subSelection,
              selectionPlan: selectionPlan?.children?.get(k),
              dynamicSelection,
              spec: get(k, spec) ?? getSpread(spec),
            }),
            (subReduced) => {
              const {
                deps: subDeps,
                differs: subDiffers,
                res: subRes,
                value: subValue,
              } = subReduced;

              return {
                ...acc,
                deps: setInPlace(k, subDeps, acc.deps),
                differs: acc.differs || subDiffers,
                res: setInPlace(k, subRes, acc.res),
                value: setInPlace(k, subValue, acc.value),
              };
            }
          );
        });
      },
      {
        deps: fromEntries([], nextType),
        res: fromEntries([], nextType),
        value: fromEntries([], nextType),
      }
    ),
    ({ differs, deps, res, value }) => {
      /* Collection predicates see the full input when selection is dynamic. */
      const inspectedValue = dynamicSelection ? nextValue : value;
      const metaRes = checkMeta(inspectedValue);
      return then(
        !isActive || !shouldValidate
          ? undefined
          : metaRes !== true
            ? metaRes
            : invalidated || differs
              ? validateOwn(inspectedValue)
              : getOwn(prevRes),
        (ownRes) => {
          const baseReturn = {
            active,
            deps,
            differs,
            required,
            value: inspectedValue,
          };

          if (ownDeps) deps[DEPS] = ownDeps;

          /* A structured result returned by a combinator already represents
           * the complete result for this node. */
          if (isResult(ownRes)) {
            return {
              ...baseReturn,
              res: ownRes,
            };
          }

          if (ownRes !== undefined) res[OWN] = ownRes;

          const errors = flatMapErrors(entries(res), ownRes, inspectedValue);
          if (errors.length > 0) res[ERRORS] = errors;

          return {
            ...baseReturn,
            res,
          };
        }
      );
    }
  );
}
