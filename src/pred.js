import { PRED } from "./constants.js";
import { getMessage } from "./messages.js";
import { isColl, isFunc, then } from "./util.js";

export function getPred(spec) {
  if (isFunc(spec)) return spec;
  return spec && spec[PRED];
}

export function setPred(pred, coll) {
  if (!isColl(coll)) {
    throw new TypeError("A pred can only be attached to a collection");
  }

  if (isFunc(pred)) {
    coll[PRED] = pred;
  }

  return coll;
}

/* Check a value against a predicate. A thrown error means that validation
 * could not be executed and must remain distinct from an invalid reason. */
export function checkPred(pred, ...args) {
  const defaultReason = pred.name
    ? `failed '${pred.name}'`
    : getMessage("isInvalid");
  return then(pred(...args), (result) => result || defaultReason);
}
