import { OPTIONAL } from "./constants.js";
import { flex } from "./flex.js";

/** Mark a rule in place so it does not require the value to be present. */
export function opt(selection = {}) {
  selection[OPTIONAL] = true;
  return selection;
}

export function isOpt(selection) {
  return !selection || !!selection[OPTIONAL];
}

/* Enhance a spec to allow null or undefined value instead of being validated. */
export function nilable(spec) {
  return flex((x) => ([null, undefined].includes(x) ? () => true : spec));
}
