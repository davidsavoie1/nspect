import { OR } from "./constants.js";
import { isFlex } from "./flex.js";
import { inspectSpec } from "./inspect.js";
import { checkPred } from "./pred.js";
import { isInspectionValid, tagAsResult } from "./results.js";
import { isFunc, isPromise, isSpec, NOOP, then } from "./util.js";

/* Combine multiple specs into a single predicate. Evaluate all alternatives
 * concurrently, return `true` as soon as one is valid or preserve the first
 * invalid result when every alternative fails. */
export function or(...specs) {
  const usableSpecs = specs.filter(isSpec).flatMap(flattenOrSpec);

  function anyPass(value, getFrom, options) {
    const alternatives = usableSpecs.map((spec) => {
      try {
        return { result: inspectAlternative(spec, value, getFrom, options) };
      } catch (error) {
        return { error };
      }
    });
    return firstValid(alternatives);
  }

  /* Attach predicates on the function itself, for reference. */
  anyPass[OR] = usableSpecs;
  return anyPass;
}

function flattenOrSpec(spec) {
  const nestedSpecs = spec[OR];
  return nestedSpecs ? nestedSpecs.flatMap(flattenOrSpec) : [spec];
}

function inspectAlternative(spec, value, getFrom, options = {}) {
  /* Preserve the exact predicate arguments when a full structured
   * inspection is unnecessary. Flex specs must first be expanded. */
  if (isFunc(spec) && !isFlex(spec)) {
    return checkPred(spec, value, getFrom, options);
  }

  /* A structured alternative may read dependencies below this node.
   * Report it as opaque so an incremental inspector safely reevaluates it. */
  if (getFrom) getFrom(() => undefined);

  return then(
    inspectSpec({
      key: options.key,
      messages: options.messages,
      path: options.path,
      rootValue: options.rootValue ?? value,
      spec,
      stopEarly: true,
      value,
    }),
    (result) => (isInspectionValid(result, value) ? true : tagAsResult(result))
  );
}

function firstValid(alternatives) {
  const firstSyncValid = alternatives.find(({ result }) => result === true);
  const pending = alternatives
    .map(({ result }, index) => ({ index, result }))
    .filter(({ result }) => isPromise(result));

  if (firstSyncValid) {
    /* The overall result is already known. Observe pending rejections so
     * concurrently started alternatives cannot become unhandled promises. */
    pending.forEach(({ result }) => Promise.resolve(result).catch(NOOP));
    return true;
  }

  if (pending.length < 1) return finalFailure(alternatives);

  return new Promise((resolve, reject) => {
    let remaining = pending.length;
    let settled = false;

    pending.forEach(({ index, result }) => {
      Promise.resolve(result).then(
        (resolved) => {
          alternatives[index] = { result: resolved };
          remaining -= 1;

          if (!settled && resolved === true) {
            settled = true;
            resolve(true);
            return;
          }

          if (!settled && remaining < 1) {
            settled = true;
            settleFailure(alternatives, resolve, reject);
          }
        },
        (error) => {
          alternatives[index] = { error };
          remaining -= 1;

          if (!settled && remaining < 1) {
            settled = true;
            settleFailure(alternatives, resolve, reject);
          }
        }
      );
    });
  });
}

function finalFailure(alternatives) {
  const failed = alternatives.find((alternative) => "error" in alternative);
  if (failed) throw failed.error;

  return alternatives.find(
    ({ result }) => result !== true && !isPromise(result)
  )?.result;
}

function settleFailure(alternatives, resolve, reject) {
  try {
    resolve(finalFailure(alternatives));
  } catch (error) {
    reject(error);
  }
}
