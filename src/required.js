import {
  ALLOW_EMPTY,
  ALLOW_NULL,
  DEFINED,
  NIL_VALUES,
  OPTIONAL,
  // SPREAD_KEY,
  STRICT,
} from "./constants.js";
import { getRequiredMode } from "./configure.js";
import { isOpt } from "./opt.js";
import {
  assertSync,
  get,
  getFromValue,
  isColl,
  isFunc,
  newColl,
  setInPlace,
} from "./util.js";
import { getNonSpreadKeys, getSpread } from "./spreadHelpers.js";
import { getSubSelection } from "./select.js";

const EMPTY_STRING = "";
const REQUIRED_CONSTANTS = [ALLOW_EMPTY, ALLOW_NULL, DEFINED, STRICT];

/* Exposed in main API */
export function satisfiesRequired({
  path = [],
  required: rootRequired,
  requiredMode: reqModeArg,
  selection,
  value: rootValue,
}) {
  let required = expandRequired(rootRequired, {
    path,
    requiredMode: getRequiredMode(reqModeArg),
    selection,
    value: rootValue,
  });
  let value = rootValue;

  for (const key of path) {
    /* Do not require descendants of an absent optional branch. */
    if (isOpt(required) && NIL_VALUES.includes(value)) return true;

    required = get(key, required);
    value = get(key, value);
  }

  return checkRequired({ required, value });
}

/* Expand a complete required tree for one inspection. Dynamic rules are
 * resolved once at their concrete path and spreads are materialized from
 * the keys present in the inspected value. */
export function expandRequired(
  requirable,
  {
    path: concretePath = [],
    requiredMode,
    selection = true,
    staticOnly = false,
    value: rootValue = undefined,
  }
) {
  return expandAt(requirable, {
    path: [],
    remainingConcretePath: concretePath,
    selection,
    value: rootValue,
  });

  function expandAt(
    requirableAtPath,
    { path, remainingConcretePath, selection, value }
  ) {
    if (!selection) return undefined;
    if (staticOnly && (isFunc(selection) || isFunc(requirableAtPath))) {
      return undefined;
    }

    const required = resolveRequired(requirableAtPath, {
      getFrom: createGetFrom(path),
      requiredMode,
      value,
    });

    if (!isColl(required)) return required;

    const expanded = newColl(required);
    const spreadRequired = getSpread(required);

    const concreteKeysMap = new Map(
      remainingConcretePath.length > 0 ? [[remainingConcretePath[0], null]] : []
    );

    const allKeys = getNonSpreadKeys(required, value, concreteKeysMap);

    for (const key of allKeys) {
      const subSelection = getSubSelection(key, selection);

      if (!subSelection) continue;

      const childRequired = get(key, required) ?? spreadRequired;
      const childValue = get(key, value);
      setInPlace(
        key,
        expandAt(childRequired, {
          path: [...path, key],
          remainingConcretePath:
            key === remainingConcretePath[0]
              ? remainingConcretePath.slice(1)
              : [],
          selection: subSelection,
          value: childValue,
        }),
        expanded
      );
    }

    if (required[OPTIONAL]) expanded[OPTIONAL] = true;

    return expanded;
  }

  function createGetFrom(path) {
    return function getFrom(relPathOrFn) {
      if (isFunc(relPathOrFn)) return relPathOrFn();

      return getFromValue(relPathOrFn, path, rootValue);
    };
  }
}

/* A dynamic rule may return another dynamic rule. */
function resolveRequired(requirable, { getFrom, requiredMode, value }) {
  if (isFunc(requirable)) {
    const expanded = assertSync(
      requirable(value, getFrom),
      "A presence rule must resolve synchronously"
    );
    return resolveRequired(expanded, { getFrom, requiredMode, value });
  }

  if (isColl(requirable)) return requirable;

  /* Preserve the original rule when the default behavior is already strict. */
  if (requiredMode === STRICT) return requirable;

  if (REQUIRED_CONSTANTS.includes(requirable)) return requirable;

  return requirable ? requiredMode : requirable;
}

export function hasRequiredRule(required) {
  return !!required && !isOpt(required);
}

/* Internal verification. `required` should already be expanded. */
export function checkRequired({ required, value }) {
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
