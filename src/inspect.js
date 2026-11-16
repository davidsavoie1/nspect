import {
  entries,
  fromEntries,
  get,
  getFromValue,
  isColl,
  isFunc,
  keys,
  mapColl,
  set,
  then,
  thenAll,
  typeOf,
} from "./util";
import { ERRORS, OWN } from "./constants";
import { unflex } from "./flex";
import { isOpt } from "./opt";
import { unwrapKeyReason } from "./key";
import { getPred } from "./pred";
import { getSpread } from "./spreadHelpers";
import { explain, flatMapErrors, isResult } from "./results";
import {
  combineSyncPreds,
  createCollTypePred,
  expandRequired,
  hasValue,
  isPresent,
  validatePred,
} from "./inspectionHelpers";

export function inspect({
  ensure,
  required,
  selection,
  spec,
  stopEarly = false, // Should validation stop as soon as an error is encountered,
  value,
}) {
  return then(
    inspectSpec({
      ensure,
      required,
      rootValue: value,
      selection,
      spec,
      stopEarly,
      value,
    }),
    (inspection) => ({
      ...explain(inspection, value),
      result: unwrapKeyReason(inspection),
      value,
    })
  );
}

export function inspectSpec({
  ensure,
  key,
  path = [],
  required,
  rootValue,
  selection = true,
  spec,
  stopEarly = false, // Should validation stop as soon as an error is encountered,
  value,
} = {}) {
  /* PREPARATION */
  const _ensure = expandRequired(ensure, value, getFrom);
  const _spec = unflex(spec, value, getFrom);
  const _required = expandRequired(required, value, getFrom);

  const isRequired = _required && !isOpt(_required);
  const mustEnsure = _ensure && !isOpt(_ensure);
  const shouldValidate =
    !!selection && (isRequired || mustEnsure || value !== undefined);

  const firstColl = [_spec, _required, _ensure, selection].find(isColl);
  const collType = firstColl && typeOf(firstColl);

  /* Create a predicate function that will check synchronously all "meta" data,
   * such as presence, requirement or collection type. */
  const checkMeta = combineSyncPreds(
    isRequired && hasValue,
    mustEnsure && isPresent,
    createCollTypePred(collType)
  );

  const ownPred = getPred(_spec);

  /* Create `getFrom` pred validation second argument */
  function getFrom(relPathOrFn) {
    if (isFunc(relPathOrFn)) return relPathOrFn();

    return getFromValue(relPathOrFn, path, rootValue);
  }

  /* Prepare a predicate function to validate own predicate. */
  const validateOwn = (x) =>
    validatePred(x, { getFrom, key, path, pred: ownPred, rootValue });

  /* EXECUTION */

  const metaRes = checkMeta(value);
  return then(
    !shouldValidate
      ? undefined
      : metaRes !== true
        ? metaRes
        : validateOwn(value),
    (ownRes) => {
      /* A structured result returned by a combinator already represents
       * the inspection of this node and should not be interpreted as its
       * own predicate result or traversed a second time. */
      if (isResult(ownRes)) return ownRes;

      /* If not a collection, return own result only. */
      if (!isColl(value)) return ownRes;

      /* If collection, reduce children in new reduced result */
      const nextType = typeOf(value);

      const baseAcc = fromEntries([], nextType);

      /* If stopping early and base value is already invalid, do not validate children */
      if (stopEarly && ownRes !== undefined)
        return attachOwnRes({ ownRes, res: baseAcc, value });

      const allKeys = [_spec, _required, _ensure, selection, value]
        .filter(isColl)
        .flatMap(keys)
        .reduce(
          (ks, k) => (ks.includes(k) || k === "..." ? ks : [...ks, k]),
          []
        );

      /* Execute all sub validations at once, in parallel */
      return thenAll(
        allKeys.map((k) => {
          const subVal = get(k, value);

          const subSelection = isColl(selection)
            ? (get(k, selection) ?? getSpread(selection) ?? false)
            : selection;

          return then(
            inspectSpec({
              ensure: get(k, _ensure) ?? getSpread(_ensure),
              key: k,
              path: [...path, k],
              required: get(k, _required) ?? getSpread(_required),
              rootValue,
              selection: subSelection,
              spec: get(k, _spec) ?? getSpread(_spec),
              stopEarly,
              value: subVal,
            }),
            (subRes) => [k, subRes]
          );
        }, baseAcc),
        (resEntries) => {
          const res = resEntries.reduce(
            (acc, [k, subRes]) => set(k, subRes, acc),
            baseAcc
          );

          return attachOwnRes({ ownRes, res, value });
        }
      );
    }
  );
}

function attachOwnRes({ ownRes, res, value }) {
  if (ownRes !== undefined) res[OWN] = ownRes;

  const errors = flatMapErrors(entries(res), ownRes, value);
  if (errors.length > 0) res[ERRORS] = errors;

  const unwrappedRes = mapColl(unwrapKeyReason, res);

  if (ownRes !== undefined) unwrappedRes[OWN] = unwrapKeyReason(ownRes);

  return unwrappedRes;
}
