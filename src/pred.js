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
export function checkPred(pred, value, getFrom, options) {
  const { messages } = options || {};
  const defaultReason = pred.name
    ? `failed '${pred.name}'`
    : getMessage("isInvalid", messages);

  try {
    const answer = pred(value, getFrom, options);
    if (isPromise(answer)) {
      return Promise.resolve(answer).then(
        (result) => result || defaultReason,
        (error) => errorToReason(error, messages)
      );
    }
    return answer || defaultReason;
  } catch (error) {
    return errorToReason(error, messages);
  }
}

export function errorToReason(error, messages) {
  globalThis.console?.error?.(error);

  return (
    conformErrorMessage(error?.reason) ??
    conformErrorMessage(error?.message) ??
    getMessage("failed", messages)
  );
}

function conformErrorMessage(message) {
  return typeof message === "string" && message.trim() ? message : undefined;
}
