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
import { isFlex, unflex } from "./flex.js";
import { getPred } from "./pred.js";
import { flatMapErrors, isResult } from "./results.js";
import { getNonSpreadKeys, getSpread } from "./spreadHelpers.js";
import {
  anyDepChanged,
  inspectOwnValue,
  validatePred,
} from "./inspectionHelpers.js";
import { getSubSelection } from "./select.js";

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
  let ownDeps;

  /* PREPARATION */
  const selection = selectionPlan ? selectionPlan.selection : selectionArg;

  if (!selection) {
    return {
      active,
      required,
      value: nextValue,
      differs: !equal(prevAcc.value, nextValue),
    };
  }

  const dynamicSpec = isFlex(specArg);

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

  const isActive = isNodeActive(active);
  const activationChanged = isNodeActive(prevActive) !== isActive;

  const requiredChanged = !equal(prevRequired, required);

  const depChanged = anyDepChanged({
    deps: prevDeps,
    path,
    prevRootValue,
    rootValue,
  });

  const invalidated =
    dynamicSelection ||
    dynamicSpec ||
    activationChanged ||
    requiredChanged ||
    depChanged;

  /* Prepare a predicate function to validate own predicate. */
  const validateOwn = (x) =>
    validatePred(x, {
      getFrom,
      key,
      messages,
      path,
      pred: getPred(spec),
      rootValue,
    });

  /* EXECUTION */

  /* If not a collection, replace value entirely */
  if (!isColl(nextValue)) {
    const differs = !equal(prevValue, nextValue);
    const baseReturn = {
      active,
      differs,
      required,
    };

    const reusePrevious = !(invalidated || differs);

    if (reusePrevious) {
      return {
        ...prevAcc,
        ...baseReturn,
      };
    }

    const ownRes = inspectOwnValue(nextValue, {
      active: isActive,
      messages,
      required,
      selection,
      spec,
      validateOwn,
    });

    /* If value did change, return undefined when inactive,
     * invalid meta result if invalid
     * or validate next value. */
    return then(
      ownRes,

      (nextRes) => ({
        ...baseReturn,
        deps: ownDeps,
        res: nextRes,
        value: nextValue,
      })
    );
  }

  /* If collection, reduce children in new reduced values */
  const nextType = typeOf(nextValue);
  /* A marked previous result came from a complete alternative spec. Its
   * children are not cached results of the current collection spec. */
  const prevChildRes = isResult(prevRes) ? undefined : prevRes;

  const allKeys = getNonSpreadKeys(spec, required, selection, nextValue);

  return then(
    allKeys.reduce(
      (accMaybePromise, k) => {
        return then(accMaybePromise, (acc) => {
          const subVal = get(k, nextValue);

          const subSelection = getSubSelection(k, selection);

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
    ({ differs: childrenDiffer, deps, res, value }) => {
      /* Collection predicates see the full input when selection is dynamic. */
      const inspectedValue = dynamicSelection ? nextValue : value;
      const differs =
        childrenDiffer || collectionShapeChanged(prevValue, inspectedValue);

      return then(
        inspectOwnValue(inspectedValue, {
          active: isActive,
          messages,
          required,
          selection,
          spec,
          validateOwn: (x) =>
            invalidated || differs ? validateOwn(x) : getOwn(prevRes),
        }),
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
}

function collectionShapeChanged(prevValue, nextValue) {
  if (typeOf(prevValue) !== typeOf(nextValue)) return true;

  const prevKeys = keys(prevValue);
  const nextKeys = keys(nextValue);
  if (prevKeys.length !== nextKeys.length) return true;

  const nextKeySet = new Set(nextKeys);
  return prevKeys.some((key) => !nextKeySet.has(key));
}
