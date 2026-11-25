import { validatePredSpecma } from "./inspectionHelpers.js";

export { and } from "./and.js";
export { check } from "./check.js";
export { conform } from "./conform.js";
export { flex, isFlex, unflex } from "./flex.js";
export { inspect, inspect as nspect, inspectSync } from "./inspect.js";
export { inspector, inspector as nspector } from "./inspector.js";
export { isValid } from "./isValid.js";
export { key } from "./key.js";
export { addReason, getMessage, getMessages, setMessages } from "./messages.js";
export { isOpt, nilable, opt } from "./opt.js";
export { or } from "./or.js";
export { getPred } from "./pred.js";
export {
  ALLOW_EMPTY,
  ALLOW_NULL,
  DEFINED,
  satisfiesRequired,
} from "./required.js";
export { select } from "./select.js";
export { spread } from "./spread.js";
export { getSpread } from "./spreadHelpers.js";

/* For retrocompatibility with Svelte-Specma `configure(specmaFns)`.
 * Particularly useful for progressive migration to Nspect. */
export { validatePredSpecma as validatePred };
