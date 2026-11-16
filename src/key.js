import { KEY_REASON } from "./constants";
import { failSafeCheck } from "./pred";
import { isFunc, then } from "./util";

/* Create a predicate that will check a value's key
 * instead of the value itself. */
export function key(keyPred) {
  return function checkKey(value, getFrom, options = {}) {
    return then(
      failSafeCheck(keyPred, options.key, getFrom, options),
      (res) => {
        if (res === true) return true;

        const thunk = () => ({ key: options.key, reason: res });
        thunk[KEY_REASON] = true;
        return thunk;
      }
    );
  };
}

export function isKeyReason(x) {
  if (!isFunc(x)) return false;
  return x?.[KEY_REASON] === true;
}

export function unwrapKeyReason(x) {
  if (!isKeyReason(x)) return x;
  return x().reason;
}
