import { getMessage } from "./messages";
import { isOpt } from "./opt";
import { assertSync, get, getFromValue, isFunc } from "./util";
import { getSpread } from "./spreadHelpers";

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
  let currPath = [];
  let required = expandRequired(
    rootRequired,
    rootValue,
    createGetFrom(currPath)
  );
  let value = rootValue;

  for (const key of path) {
    /* Do not require descendants of an absent optional branch. */
    if (isOpt(required) && value === undefined) return true;

    required = get(key, required) ?? getSpread(required);
    value = get(key, value);
    currPath = [...currPath, key];
    required = expandRequired(required, value, createGetFrom(currPath));
  }

  return checkRequired({ required, value });

  /* Create `getFrom` pred validation second argument */
  function createGetFrom(path) {
    return function getFrom(relPathOrFn) {
      if (isFunc(relPathOrFn)) return relPathOrFn();

      return getFromValue(relPathOrFn, path, rootValue);
    };
  }
}

/* `requirable` can be a function that will return a `required` prop
 * when passed in the value and the `getFrom` function. */
export function expandRequired(requirable, value, getFrom) {
  if (isFunc(requirable)) {
    const expanded = assertSync(
      requirable(value, getFrom),
      "A presence rule must resolve synchronously"
    );
    return expandRequired(expanded, value, getFrom);
  }
  return requirable;
}

export function hasRequiredRule(required) {
  return !!required && !isOpt(required);
}

export function createRequiredPred(required) {
  return (value) =>
    checkRequired({ required, value }) || getMessage("isRequired");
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
