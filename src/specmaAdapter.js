import { SPREAD_KEY } from "./constants.js";
import { inspect } from "./inspect.js";
import { unwrapKeyReason } from "./key.js";
import { getMessage } from "./messages.js";
import { isOpt, opt } from "./opt.js";
import { checkPred } from "./pred.js";
import { explain, isResult } from "./results.js";
import { getSpread, setSpread } from "./spreadHelpers.js";
import {
  entries,
  fromMap,
  get,
  getPath,
  isColl,
  isNil,
  isPromise,
  keys,
  mergePaths,
  NOOP,
  set,
  then,
  typeOf,
} from "./util.js";

export { and } from "./and.js";
export { key } from "./key.js";
export { getMessage, setMessages } from "./messages.js";
export { isOpt, opt } from "./opt.js";
export { or } from "./or.js";
export { getPred } from "./pred.js";
export { spread } from "./spread.js";
export { getSpread };
const VALID = { valid: true, promise: Promise.resolve({ valid: true }) };

export function validatePred(pred, value, getFrom, options) {
  if (!pred) return interpretPredAnswer(true, value, options);
  const ans = checkPred(pred, value, getFrom, options);
  return interpretPredAnswer(ans, value, options);
}

function interpretPredAnswer(ans, value, options) {
  const { messages } = options || {};

  if (isResult(ans)) {
    const inspection = explain(ans, { value });
    if (inspection.valid) return VALID;

    return {
      valid: false,
      reason: inspection.error?.reason ?? getMessage("isInvalid", messages),
    };
  }

  if (ans === true) return VALID;

  if (isPromise(ans)) {
    return {
      valid: null,
      promise: ans.then((promisedAns) => {
        return interpretPredAnswer(promisedAns, value, options);
      }),
    };
  }

  return {
    valid: false,
    reason: unwrapKeyReason(ans) || getMessage("isInvalid", messages),
  };
}

export const util = {
  entries,
  fromMap,
  get,
  getPath,
  keys,
  mergePaths,
  typeOf,
  set(key, value, collection) {
    /* Specma mutates Maps in place and returns the assigned value for non-collections. */
    if (collection instanceof Map) return collection.set(key, value);
    if (isColl(collection)) return set(key, value, collection);
    return (collection[key] = value);
  },
};

export function select(selection, value) {
  /* Specma treats scalar and empty selections as pass-through. Nspect can
   * exclude a branch with false or project an empty collection with {}. */
  if (!isColl(selection) || !isColl(value)) return value;
  const explicit = new Map(
    entries(selection).filter(([key]) => key !== SPREAD_KEY)
  );
  const spread = getSpread(selection);
  if (!explicit.size && !spread) return value;

  const selected = new Map();
  for (const [key, child] of entries(value).filter(Boolean)) {
    const rule = explicit.has(key) ? explicit.get(key) : spread;
    if (!rule) continue;
    const projected = select(rule, child);
    if (projected !== undefined) selected.set(key, projected);
  }
  return fromMap(selected, value);
}

export function createSelection({ selection, spec, required }) {
  /* A truthy scalar enables automatic selection from both spec and required. */
  if (!selection) return undefined;
  if (isColl(selection)) return selection;
  return mergeSelection(spec, required);
}

function mergeSelection(left, right) {
  /* This merge combines entries by key. Legacy deepmerge can append
   * conflicting array items instead of replacing them at the same index. */
  if (!isColl(left)) return isColl(right) ? right : undefined;
  if (!isColl(right)) return left;
  if (typeOf(left) !== typeOf(right)) return right;

  const merged = new Map(entries(left));
  for (const [key, value] of entries(right)) {
    const previous = merged.get(key);
    merged.set(
      key,
      isColl(previous) && isColl(value)
        ? mergeSelection(previous, value)
        : value
    );
  }

  const result = fromMap(merged, left);
  const leftSpread = getSpread(left);
  const rightSpread = getSpread(right);
  setSpread(
    mergeSelection(leftSpread, rightSpread) ?? rightSpread ?? leftSpread,
    result
  );
  return isOpt(left) && isOpt(right) ? opt(result) : result;
}

function findMissingPath(required, value, path = []) {
  /* Specma considers only null and undefined missing. Check sibling fields
   * before descending so a missing parent-level field takes precedence. */
  const rules = entries(required).filter(
    ([key, rule]) => key !== SPREAD_KEY && rule
  );
  const spread = getSpread(required);
  if (spread) {
    for (const key of keys(value)) rules.push([key, spread]);
  }

  for (const [key, rule] of rules) {
    if (!isOpt(rule) && isNil(get(key, value))) return [...path, key];
  }
  for (const [key, rule] of rules) {
    const child = get(key, value);
    if (!isColl(rule) || isNil(child)) continue;
    const missing = findMissingPath(rule, child, [...path, key]);
    if (missing) return missing;
  }
  return undefined;
}

export function validate(
  spec,
  input,
  { messages = undefined, required = undefined, selection = undefined } = {},
  cb = NOOP
) {
  /* Project first so cross-field predicates see the same value that is returned. */
  const value = select(createSelection({ selection, spec, required }), input);
  const missing =
    isColl(spec) && typeOf(spec) === typeOf(value)
      ? findMissingPath(required, value)
      : undefined;
  if (missing) {
    return finishValidation(
      {
        valid: false,
        reason: getMessage("isRequired", messages),
        failedPath: missing,
        failedValue: value,
        value,
      },
      value,
      cb
    );
  }

  /* Translate Nspect's inspection into Specma's single-failure result.
   * Competing async failures follow Nspect's engine. */
  const result = then(
    inspect({ messages, spec, value, stopEarly: true }),
    ({ valid, error }) => {
      if (valid) return { valid, value };
      const failedPath = error.path?.length ? error.path : undefined;
      return {
        valid,
        reason: error.reason,
        failedPath,
        failedValue: getPath(failedPath, value),
        value,
      };
    }
  );
  return finishValidation(result, value, cb);
}

function finishValidation(result, value, cb) {
  /* Specma returns an immediate pending result and notifies the callback
   * again when validation settles. Synchronous results also expose a promise. */
  const promise = Promise.resolve(result);
  if (isPromise(result)) {
    const pending = { valid: null, promise, value };
    cb(pending);
    if (cb !== NOOP) promise.then(cb).catch(NOOP);
    return pending;
  }
  const complete = { ...result, promise };
  cb(complete);
  return complete;
}

export function validateAsync(...args) {
  return validate(...args).promise;
}

function message({ failedPath = [], reason }) {
  /* Specma formats nested failures with a quoted, dot-delimited path. */
  const path = failedPath.join(".");
  const detail =
    typeof reason === "object" ? JSON.stringify(reason) : String(reason);
  return path ? `'${path}' ${detail}` : detail;
}

function interpret(result, handle) {
  return result.valid === null ? result.promise.then(handle) : handle(result);
}

function run(handle, spec, value, options, cb) {
  const result = validate(
    spec,
    value,
    options,
    cb &&
      ((state) => {
        const response = interpret(state, handle);
        if (isPromise(response)) Promise.resolve(response).catch(NOOP);
        cb(response);
      })
  );
  return interpret(result, handle);
}

export function check(spec, value, options, cb) {
  return run(
    (result) => result.valid || message(result),
    spec,
    value,
    options,
    cb
  );
}

export async function checkAsync(...args) {
  return check(...args);
}

export function conform(spec, value, options, cb) {
  return run(
    (result) => {
      if (result.valid) return result.value;
      throw Object.assign(new Error(message(result)), { details: result });
    },
    spec,
    value,
    options,
    cb
  );
}

export function conformAsync(...args) {
  /* Specma evaluates conform before wrapping it, so sync failures still throw. */
  return Promise.resolve(conform(...args));
}

export function isValid(spec, value, options, cb) {
  return run((result) => result.valid, spec, value, options, cb);
}

export function isValidAsync(...args) {
  return Promise.resolve(isValid(...args));
}
