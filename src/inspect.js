import {
  assertSync,
  entries,
  fromEntries,
  get,
  getFromValue,
  isColl,
  isFunc,
  isPromise,
  mapColl,
  setInPlace,
  swallowPromiseErrors,
  then,
  thenAll,
  typeOf,
} from "./util.js";
import { ERRORS, OWN } from "./constants.js";
import { getRequiredMode } from "./configure.js";
import { unflex } from "./flex.js";
import { unwrapKeyReason } from "./key.js";
import { getPred } from "./pred.js";
import { expandRequired } from "./required.js";
import {
  explain,
  flatMapErrors,
  isInspectionValid,
  isResult,
} from "./results.js";
import {
  getSubSelection,
  hasDynamicSelection,
  resolveSelection,
} from "./select.js";
import { getNonSpreadKeys, getSpread } from "./spreadHelpers.js";
import { inspectOwnValue, validatePred } from "./inspectionHelpers.js";

/**
 * Inspect a value without retaining state between calls. A synchronous spec
 * returns its inspection directly; asynchronous predicates may defer it.
 */
export function inspect({
  messages = undefined,
  required = undefined,
  requiredMode: reqModeArg = undefined,
  selection = undefined,
  spec,
  stopEarly = false, // Should validation stop as soon as an error is encountered,
  value,
}) {
  const requiredMode = getRequiredMode(reqModeArg);
  const dynamic = hasDynamicSelection(selection);
  const expandedRequired = expandRequired(required, {
    requiredMode,
    selection: dynamic ? true : selection,
    value,
  });

  const selectionPlan = dynamic
    ? resolveSelection({ required: expandedRequired, selection, spec, value })
    : undefined;

  const inspection = inspectSpec({
    explained: true,
    messages,
    required: expandedRequired,
    rootValue: value,
    selection,
    selectionPlan,
    dynamicSelection: dynamic,
    spec,
    stopEarly,
    value,
  });
  return selectionPlan
    ? then(inspection, (result) => ({
        ...result,
        projectedValue: selectionPlan.value,
      }))
    : inspection;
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
  messages = undefined,
  path = [],
  required = undefined,
  rootValue = undefined,
  selection: selectionArg = true,
  selectionPlan = undefined,
  dynamicSelection = false,
  spec: specArg = undefined,
  stopEarly = false, // Should validation stop as soon as an error is encountered,
  value = undefined,
} = {}) {
  const selection = selectionPlan ? selectionPlan.selection : selectionArg;
  if (!selection) return enhanceResult(undefined);

  /* Dynamic plan nodes already resolved their flex spec during projection. */
  const spec = selectionPlan?.children
    ? selectionPlan.spec
    : unflex(specArg, value, getFrom);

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

  const ownResult = inspectOwnValue(value, {
    active: true,
    messages,
    required,
    selection,
    spec,
    validateOwn,
  });

  if (stopEarly && isColl(value) && isPromise(ownResult)) {
    return inspectChildren(ownResult);
  }

  return then(ownResult, inspectChildren);

  function enhanceResult(result) {
    if (!explained) return result;
    return explain(result, { active: true, required, value });
  }

  /* Create `getFrom` pred validation second argument */
  function getFrom(relPathOrFn) {
    if (isFunc(relPathOrFn)) return relPathOrFn();

    return getFromValue(relPathOrFn, path, rootValue);
  }

  function inspectChildren(ownRes) {
    /* A structured result returned by a combinator already represents
     * the inspection of this node and should not be interpreted as its
     * own predicate result or traversed a second time. */
    if (isResult(ownRes)) return enhanceResult(ownRes);

    /* If not a collection, return own result only. */
    if (!isColl(value)) return enhanceResult(ownRes);

    /* If collection, reduce children in new reduced result */
    const baseAcc = fromEntries([], typeOf(value));

    /* If stopping early and base value is already invalid,
     * do not validate children */
    if (stopEarly && ownRes !== undefined && !isPromise(ownRes)) {
      return enhanceResult(attachOwnRes({ ownRes, res: baseAcc, value }));
    }

    /* If `stopEarly`, return as soon as an invalid entry is detected. */
    const ownEntryKey = Symbol("own inspection");
    const entries = isPromise(ownRes)
      ? [
          Promise.resolve(ownRes).then((result) => [
            ownEntryKey,
            result,
            isResult(result)
              ? !isInspectionValid(result, value)
              : result !== undefined,
          ]),
        ]
      : [];

    /* Prevent asynchronous errors from being unhandled. */
    const swallowEntriesErrors = () => entries.forEach(swallowPromiseErrors);

    try {
      const allKeys = getNonSpreadKeys(spec, required, selection, value);

      if (!stopEarly) return thenAll(allKeys.map(keyToEntry), finishEntries);

      for (const key of allKeys) {
        const entry = keyToEntry(key);

        /* Return first invalid synchronous entry if present. */
        if (isInvalidEntry(entry)) {
          swallowEntriesErrors();
          return finishEntries([entry]);
        }

        entries.push(entry);
      }
    } catch (error) {
      swallowEntriesErrors();
      throw error;
    }

    return then(firstInvalidEntries(entries), finishEntries);

    function keyToEntry(key) {
      return then(inspectKey(key), (res) => [
        key,
        res,
        !isInspectionValid(res, get(key, value)),
      ]);
    }

    /* Take a key and return a [key, inspectResult] entry. */
    function inspectKey(k) {
      const subVal = get(k, value);

      const subSelection = getSubSelection(k, selection);

      return inspectSpec({
        key: k,
        messages,
        path: [...path, k],
        required: get(k, required),
        rootValue,
        selection: subSelection,
        selectionPlan: selectionPlan?.children?.get(k),
        dynamicSelection,
        spec: get(k, spec) ?? getSpread(spec),
        stopEarly,
        value: subVal,
      });
    }

    /* Assemble a list of [key, inspectResult] entries in original shape */
    function finishEntries(resEntries) {
      const hasOwnEntry = resEntries[0]?.[0] === ownEntryKey;
      const resolvedOwn = hasOwnEntry
        ? resEntries[0][1]
        : isPromise(ownRes)
          ? undefined
          : ownRes;
      if (isResult(resolvedOwn)) return enhanceResult(resolvedOwn);

      const childEntries = hasOwnEntry ? resEntries.slice(1) : resEntries;
      const res = childEntries.reduce(
        (acc, [k, subRes]) => setInPlace(k, subRes, acc),
        baseAcc
      );

      return enhanceResult(attachOwnRes({ ownRes: resolvedOwn, res, value }));
    }
  }
}

function firstInvalidEntries(entries) {
  if (!entries.length) return [];

  /* If all results are synchronous, return them. */
  if (!entries.some(isPromise)) return entries;

  /* At least some asynchronous inspections. */
  const { promise, reject, resolve } = Promise.withResolvers();

  /* First invalid entry will resolve the returned promise. */
  const observedEntries = entries.map((entry) => {
    if (!isPromise(entry)) return entry;

    return entry.then((entry) => {
      if (isInvalidEntry(entry)) resolve([entry]);
      return entry;
    });
  });

  /* If all entries are settled and promise is still not resolved,
   * it means all entries are valid. */
  Promise.all(observedEntries).then(resolve, reject);

  return promise;
}

function isInvalidEntry(entry) {
  /* Cannot consider a pending result as invalid yet */
  if (isPromise(entry)) return false;

  const [, , invalid] = entry;

  return invalid;
}

function attachOwnRes({ ownRes, res, value }) {
  if (ownRes !== undefined) res[OWN] = ownRes;

  const errors = flatMapErrors(entries(res), ownRes, value);
  if (errors.length > 0) res[ERRORS] = errors;

  const unwrappedRes = mapColl(unwrapKeyReason, res);

  if (ownRes !== undefined) unwrappedRes[OWN] = unwrapKeyReason(ownRes);

  return unwrappedRes;
}
