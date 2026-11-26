import { PRED } from "./constants.js";
import { getMessage } from "./messages.js";
import { isColl, isFunc, isPromise } from "./util.js";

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

/* Execution failures become invalid predicate answers. */
export function checkPred(pred, ...args) {
  const defaultReason = pred.name
    ? `failed '${pred.name}'`
    : getMessage("isInvalid");

  try {
    const answer = pred(...args);
    if (isPromise(answer)) {
      return Promise.resolve(answer).then(
        (result) => result || defaultReason,
        errorToReason
      );
    }
    return answer || defaultReason;
  } catch (error) {
    return errorToReason(error);
  }
}

export function errorToReason(error) {
  globalThis.console?.error?.(error);

  return (
    conformErrorMessage(error?.reason) ??
    conformErrorMessage(error?.message) ??
    getMessage("failed")
  );
}

function conformErrorMessage(message) {
  return typeof message === "string" && message.trim() ? message : undefined;
}
