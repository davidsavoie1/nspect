export const AND = Symbol("AND");
export const DEPS = Symbol("DEPS");
export const ERRORS = Symbol("ERRORS");
export const EXPLAINED = Symbol("EXPLAINED");
export const FLEX = Symbol("FLEX");
export const KEY_REASON = Symbol("KEY_REASON");
export const OWN = Symbol("OWN");
export const OPTIONAL = Symbol("OPTIONAL");
export const OR = Symbol("OR");
export const PRED = Symbol("PRED");
export const RESULT = Symbol("RESULT");
export const SPREAD = Symbol("SPREAD");
export const SPREAD_KEY = "...";

/* `required` constants */
export const ALLOW_EMPTY = Symbol("ALLOW_EMPTY"); // "" accepted
export const ALLOW_NULL = Symbol("ALLOW_NULL"); // null accepted
export const DEFINED = Symbol("DEFINED"); // null or "" accepted
export const STRICT = Symbol("STRICT"); // undefined, null and "" rejected

export const DEPS_SEPARATOR = "|";
export const NIL_VALUES = [null, undefined];
