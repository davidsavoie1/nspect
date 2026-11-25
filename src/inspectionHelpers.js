import equal from "fast-deep-equal/es6/index.js";
import {
  getFromValue,
  isColl,
  isFunc,
  isPromise,
  then,
  typeOf,
} from "./util.js";
import { DEPS, DEPS_SEPARATOR, VALID } from "./constants.js";
import { checkPred } from "./pred.js";
import { getMessage } from "./messages.js";
import { explain, isResult } from "./results.js";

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

export function validatePredSpecma(pred, value, getFrom, options) {
  if (!pred) return interpretPredAnswer(true, value);
  const ans = checkPred(pred, value, getFrom, options);
  return interpretPredAnswer(ans, value);
}

function interpretPredAnswer(ans, value) {
  if (isResult(ans)) {
    const inspection = explain(ans, { value });
    if (inspection.valid) return VALID;

    return {
      valid: false,
      reason: inspection.error?.reason ?? getMessage("isInvalid"),
    };
  }

  if (ans === true) return VALID;

  if (isPromise(ans)) {
    return {
      valid: null,
      promise: ans.then((promisedAns) => {
        return interpretPredAnswer(promisedAns, value);
      }),
    };
  }

  return { valid: false, reason: ans || getMessage("isInvalid") };
}
