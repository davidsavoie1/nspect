import { getMessage } from "./messages";
import { isOpt } from "./opt";
import { assertSync, isFunc } from "./util";

export const ALLOW_EMPTY = Symbol("ALLOW_EMPTY"); // "" accepted
export const DEFINED = Symbol("DEFINED"); // null or "" accepted
export const ALLOW_NULL = Symbol("ALLOW_NULL"); // null accepted

const EMPTY_STRING = "";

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

export function isRequired(required) {
  return !!required && !isOpt(required);
}

export function createRequiredPred(required) {
  if (!isRequired(required)) return () => true;

  return function satisfiesRequired(value) {
    const requiredMessage = getMessage("isRequired");

    /* Any truthy required rejects on undefined. */
    if (value === undefined) return requiredMessage;

    /* DEFINED only rejects on undefined, already rejected */
    if (required === DEFINED) return true;

    if (value === null) return required === ALLOW_NULL || requiredMessage;
    if (value === EMPTY_STRING)
      return required === ALLOW_EMPTY || requiredMessage;

    return true;
  };
}
