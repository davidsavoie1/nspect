import { equal } from "./equal.js";
import {
  getFromValue,
  isColl,
  isFunc,
  then,
  typeOf,
} from "./util.js";
import { DEPS, DEPS_SEPARATOR } from "./constants.js";
import { checkPred } from "./pred.js";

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

export function createCollTypePred(collType) {
  if (!collType) return () => true;
  return function isCollType(x) {
    return typeOf(x) === collType || `must be of type ${collType}`;
  };
}

/* Validate a value against a predicate */
export function validatePred(value, { getFrom, pred, ...options }) {
  if (!pred) return undefined;
  return then(checkPred(pred, value, getFrom, options), (res) =>
    res === true ? undefined : res
  );
}
