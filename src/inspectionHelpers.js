import { equal } from "./equal.js";
import { getFromValue, isColl, isFunc, then, typeOf } from "./util.js";
import { DEPS, DEPS_SEPARATOR, NIL_VALUES } from "./constants.js";
import { checkPred } from "./pred.js";
import { checkRequired, hasRequiredRule } from "./required.js";
import { tagAsResult } from "./results.js";
import { isOpt } from "./opt.js";
import { getMessage } from "./messages.js";

export function anyDepChanged({ deps, path, prevRootValue, rootValue }) {
  const relPaths = depsToRelPaths(deps);
  if (!relPaths) return false;
  if (relPaths === true) return true;

  return relPaths.some((relPath) => {
    const prevVal = getFromValue(relPath, path, prevRootValue);
    const nextVal = getFromValue(relPath, path, rootValue);
    return !equal(prevVal, nextVal);
  });
}

function depsToRelPaths(deps) {
  if (!deps) return undefined;
  if (deps === true) return true;
  if (typeOf(deps) === "string") return deps.split(DEPS_SEPARATOR);
  if (isColl(deps)) return depsToRelPaths(deps[DEPS]);
  return undefined;
}

export function combineSyncPreds(...preds) {
  const fnPreds = preds.filter(isFunc);
  if (fnPreds.length < 1) return () => true;
  if (fnPreds.length === 1) return fnPreds[0];
  return (...args) =>
    fnPreds.reduce(
      (res, fnPred) => (res !== true ? res : fnPred(...args)),
      true
    );
}

/* Validate a value against a predicate */
export function validatePred(value, { getFrom, pred, ...options }) {
  if (!pred) return undefined;
  return then(checkPred(pred, value, getFrom, options), (res) =>
    res === true ? undefined : res
  );
}

export function inspectOwnValue(
  value,
  { active, messages, required, selection, spec, validateOwn }
) {
  const shouldValidate =
    active && !!selection && (hasRequiredRule(required) || value !== undefined);

  if (!shouldValidate) return undefined;

  if (!checkRequired({ required, value })) {
    return tagAsResult(getMessage("isRequired", messages));
  }

  const collType = getFirstCollType({ required, spec, value });

  if (collType && typeOf(value) !== collType) {
    return `${getMessage("ofType", messages)} ${collType}`;
  }

  return validateOwn(value);
}

export function getFirstCollType({
  required = undefined,
  spec = undefined,
  value = undefined,
}) {
  const neglectOptColl = NIL_VALUES.includes(value) && isOpt(required);

  const collsToConsider = [spec, required].filter((x) => {
    if (!isColl(x)) return false;
    if (neglectOptColl) return !isOpt(x);
    return true;
  });

  const firstColl = collsToConsider.find(isColl);
  return firstColl && typeOf(firstColl);
}
