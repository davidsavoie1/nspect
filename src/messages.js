import { then } from "./util.js";

export const defaultMessages = {
  isInvalid: "is invalid",
  isRequired: "is required",
};

export function getMessage(key, messages = defaultMessages) {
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
  return (x) => then(pred(x), (result) => (result ? true : message));
}
