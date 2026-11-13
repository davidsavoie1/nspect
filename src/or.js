import { OR } from "./constants";
import { failSafeCheck } from "./pred";
import { isFunc, then } from "./util";

/* Combine multiple function predicate specs into a single predicate
 * that will return `true` as soon as one of the predicates is valid.
 * Otherwise, return the first invalid result. */
export function or(...specs) {
  if (!specs.every(isFunc)) {
    throw new TypeError(
      "'or' can only be used with function predicate specs. For more complex validation, use a 'flex' spec instead."
    );
  }

  return createOrPred(specs);
}

function createOrPred(preds = []) {
  const fnPreds = preds.filter(isFunc);
  if (fnPreds.length < 1) return undefined;

  function anyPass(value, getFrom, options) {
    const fns = fnPreds.map(
      (pred) => () => failSafeCheck(pred, value, getFrom, options)
    );
    return runUntilTrue(fns);
  }

  /* Attach predicates on the function itself, for reference. */
  anyPass[OR] = fnPreds;
  return anyPass;
}

function runUntilTrue(fns, acc) {
  const [fn, ...restFns] = fns;
  if (!fn) return acc;
  return then(fn(), (res) => {
    if (res === true) return true;
    return runUntilTrue(restFns, acc === undefined ? res : acc);
  });
}
