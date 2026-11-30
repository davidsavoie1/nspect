import { OPTIONAL } from "./constants.js";
import { getMessage } from "./messages.js";
import { isOpt } from "./opt.js";
import {
  assertSync,
  get,
  getFromValue,
  isColl,
  isFunc,
  keys,
  newColl,
  setInPlace,
} from "./util.js";
import { getSpread } from "./spreadHelpers.js";

export const ALLOW_EMPTY = Symbol("ALLOW_EMPTY"); // "" accepted
export const DEFINED = Symbol("DEFINED"); // null or "" accepted
export const ALLOW_NULL = Symbol("ALLOW_NULL"); // null accepted

const EMPTY_STRING = "";

/* Exposed in main API */
export function satisfiesRequired({
  path = [],
  required: rootRequired,
  value: rootValue,
}) {
  let required = expandRequired(rootRequired, rootValue, path);
  let value = rootValue;

  for (const key of path) {
    /* Do not require descendants of an absent optional branch. */
    if (isOpt(required) && value === undefined) return true;

    required = get(key, required);
    value = get(key, value);
  }

  return checkRequired({ required, value });
}

/* Expand a complete required tree for one inspection. Dynamic rules are
 * resolved once at their concrete path and spreads are materialized from
 * the keys present in the inspected value. */
export function expandRequired(requirable, rootValue, concretePath = []) {
  return expandAt(requirable, rootValue, [], concretePath);

  function expandAt(requirableAtPath, value, path, remainingConcretePath) {
    const required = resolve(requirableAtPath, value, createGetFrom(path));

    if (!isColl(required)) return required;

    const expanded = newColl(required);
    const spreadRequired = getSpread(required);
    const concreteKeys =
      remainingConcretePath.length > 0 ? [remainingConcretePath[0]] : [];
    const allKeys = [...keys(required), ...keys(value), ...concreteKeys].reduce(
      (acc, key) => (key === "..." || acc.includes(key) ? acc : [...acc, key]),
      []
    );

    for (const key of allKeys) {
      const childRequired = get(key, required) ?? spreadRequired;
      const childValue = get(key, value);
      setInPlace(
        key,
        expandAt(
          childRequired,
          childValue,
          [...path, key],
          key === remainingConcretePath[0] ? remainingConcretePath.slice(1) : []
        ),
        expanded
      );
    }

    if (required[OPTIONAL]) expanded[OPTIONAL] = true;

    return expanded;
  }

  function createGetFrom(path) {
    return function getFrom(relPathOrFn) {
      if (isFunc(relPathOrFn)) return relPathOrFn();

      return getFromValue(relPathOrFn, path, rootValue);
    };
  }
}

/* A dynamic rule may return another dynamic rule. */
function resolve(requirable, value, getFrom) {
  if (isFunc(requirable)) {
    const expanded = assertSync(
      requirable(value, getFrom),
      "A presence rule must resolve synchronously"
    );
    return resolve(expanded, value, getFrom);
  }
  return requirable;
}

export function hasRequiredRule(required) {
  return !!required && !isOpt(required);
}

export function createRequiredPred(required, messages) {
  return (value) =>
    checkRequired({ required, value }) || getMessage("isRequired", messages);
}

/* Internal verification. `required` should already be expanded. */
function checkRequired({ required, value }) {
  if (!required) return true;
  if (isOpt(required)) return true;

  /* Any truthy required rejects on undefined. */
  if (value === undefined) return false;

  /* DEFINED only rejects on undefined, already rejected */
  if (required === DEFINED) return true;

  if (value === null) return required === ALLOW_NULL;
  if (value === EMPTY_STRING) return required === ALLOW_EMPTY;

  return true;
}
