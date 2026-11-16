import { OR } from "./constants";
import { isFlex } from "./flex";
import { inspectSpec } from "./inspect";
import { failSafeCheck } from "./pred";
import { explain, tagAsResult } from "./results";
import { isFunc, isPromise, isSpec, then } from "./util";

/* Combine multiple specs into a single predicate. Evaluate all alternatives
 * concurrently, return `true` as soon as one is valid or preserve the first
 * invalid result when every alternative fails. */
export function or(...specs) {
  const usableSpecs = specs.filter(isSpec);

  function anyPass(value, getFrom, options) {
    const results = usableSpecs.map((spec) =>
      inspectAlternative(spec, value, getFrom, options)
    );
    return firstValid(results);
  }

  /* Attach predicates on the function itself, for reference. */
  anyPass[OR] = usableSpecs;
  return anyPass;
}

function inspectAlternative(spec, value, getFrom, options = {}) {
  /* Preserve the exact predicate arguments when a full structured
   * inspection is unnecessary. Flex specs must first be expanded. */
  if (isFunc(spec) && !isFlex(spec)) {
    return failSafeCheck(spec, value, getFrom, options);
  }

  /* A structured alternative may read dependencies below this node.
   * Report it as opaque so an incremental inspector safely reevaluates it. */
  if (getFrom) getFrom(() => undefined);

  return then(
    inspectSpec({
      key: options.key,
      path: options.path,
      rootValue: options.rootValue ?? value,
      spec,
      stopEarly: true,
      value,
    }),
    (result) => (explain(result, value).valid ? true : tagAsResult(result))
  );
}

function firstValid(results) {
  const firstSyncValid = results.find((result) => result === true);
  const pending = results
    .map((result, index) => ({ index, result }))
    .filter(({ result }) => isPromise(result));

  if (firstSyncValid) {
    /* The overall result is already known. Observe pending rejections so
     * concurrently started alternatives cannot become unhandled promises. */
    pending.forEach(({ result }) => Promise.resolve(result).catch(() => {}));
    return true;
  }

  if (pending.length < 1) return firstInvalid(results);

  return new Promise((resolve, reject) => {
    const settledResults = [...results];
    let remaining = pending.length;
    let settled = false;

    pending.forEach(({ index, result }) => {
      Promise.resolve(result).then(
        (resolved) => {
          settledResults[index] = resolved;
          remaining -= 1;

          if (!settled && resolved === true) {
            settled = true;
            resolve(true);
            return;
          }

          if (!settled && remaining < 1) {
            settled = true;
            resolve(firstInvalid(settledResults));
          }
        },
        (error) => {
          if (!settled) {
            settled = true;
            reject(error);
          }
        }
      );
    });
  });
}

function firstInvalid(results) {
  return results.find((result) => result !== true && !isPromise(result));
}
