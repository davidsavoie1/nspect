import { isFunc, then } from "./util.js";

export const defaultMessages = {
  failed: "failed validation",
  isInvalid: "is invalid",
  isRequired: "is required",
  ofType: "must be of type",
};

export function getMessage(key, messages = {}) {
  return messages[key] || defaultMessages[key];
}

export function getMessages() {
  return { ...defaultMessages };
}

export function setMessages(messages = {}) {
  Object.assign(defaultMessages, messages);
}

/** Adapt a unary predicate, using its resolved truthiness to choose the result. */
export function addReason(pred, message) {
  if (!isFunc(pred)) {
    throw new TypeError("addReason() expects a predicate function");
  }
  return (x) => then(pred(x), (result) => (result ? true : message));
}

/* Replace the reason while preserving the strict predicate success check. */
export function setReason(pred, reason) {
  if (!isFunc(pred)) {
    throw new TypeError("setReason() expects a predicate function");
  }
  return (...args) =>
    then(pred(...args), (result) => (result === true ? true : reason));
}
