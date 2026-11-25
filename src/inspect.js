import {
  assertSync,
  entries,
  fromEntries,
  get,
  getFromValue,
  isColl,
  isFunc,
  keys,
  mapColl,
  setInPlace,
  then,
  thenAll,
  typeOf,
} from "./util.js";
import { ERRORS, OWN } from "./constants.js";
import { unflex } from "./flex.js";
import { unwrapKeyReason } from "./key.js";
import { getPred } from "./pred.js";
import {
  createRequiredPred,
  expandRequired,
  hasRequiredRule,
} from "./required.js";
import { explain, flatMapErrors, isResult } from "./results.js";
import { select } from "./select.js";
import { getSpread } from "./spreadHelpers.js";
import {
  combineSyncPreds,
  createCollTypePred,
  validatePred,
} from "./inspectionHelpers.js";

/**
 * Inspect a value without retaining state between calls. A synchronous spec
 * returns its inspection directly; asynchronous predicates may defer it.
 */
export function inspect({
  required = undefined,
  selection = undefined,
  spec,
  stopEarly = false, // Should validation stop as soon as an error is encountered,
  value,
}) {
  const expandedRequired = expandRequired(select(selection, required), value);

  return inspectSpec({
    explained: true,
    required: expandedRequired,
    rootValue: value,
    selection,
    spec,
    stopEarly,
    value,
  });
}

/* Return the inspection synchronously or throw if it requires a thenable. */
export function inspectSync(options) {
  return assertSync(
    inspect(options),
    "inspectSync() cannot return an asynchronous inspection"
  );
}

export function inspectSpec({
  explained = false, // Should result be explained
  key = undefined,
  path = [],
  required = undefined,
  rootValue = undefined,
  selection = true,
  spec: specArg = undefined,
  stopEarly = false, // Should validation stop as soon as an error is encountered,
  value = undefined,
} = {}) {
  /* PREPARATION */
  const spec = unflex(specArg, value, getFrom);
  const shouldValidate =
    !!selection && (hasRequiredRule(required) || value !== undefined);

  const firstColl = [spec, required, selection].find(isColl);
  const collType = firstColl && typeOf(firstColl);

  /* Create a predicate function that will check synchronously all "meta" data,
   * such as presence, requirement or collection type. */
  const checkMeta = combineSyncPreds(
    createRequiredPred(required),
    createCollTypePred(collType)
  );

  const ownPred = getPred(spec);

  function enhanceResult(result) {
    if (!explained) return result;
    return explain(result, { active: true, required, value });
  }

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
      if (isResult(ownRes)) return enhanceResult(ownRes);

      /* If not a collection, return own result only. */
      if (!isColl(value)) return enhanceResult(ownRes);

      /* If collection, reduce children in new reduced result */
      const nextType = typeOf(value);

      const baseAcc = fromEntries([], nextType);

      /* If stopping early and base value is already invalid, do not validate children */
      if (stopEarly && ownRes !== undefined)
        return enhanceResult(attachOwnRes({ ownRes, res: baseAcc, value }));

      const allKeys = [spec, required, selection, value]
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
              key: k,
              path: [...path, k],
              required: get(k, required),
              rootValue,
              selection: subSelection,
              spec: get(k, spec) ?? getSpread(spec),
              stopEarly,
              value: subVal,
            }),
            (subRes) => [k, subRes]
          );
        }, baseAcc),

        (resEntries) => {
          const res = resEntries.reduce(
            (acc, [k, subRes]) => setInPlace(k, subRes, acc),
            baseAcc
          );

          return enhanceResult(attachOwnRes({ ownRes, res, value }));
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
