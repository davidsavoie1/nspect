import { AND } from "./constants.js";
import { flex, isFlex, unflex } from "./flex.js";
import { isOpt, opt } from "./opt.js";
import { checkPred, getPred, setPred } from "./pred.js";
import { getSpread, setSpread } from "./spreadHelpers.js";
import {
  get,
  isColl,
  isFunc,
  isPromise,
  keys,
  newColl,
  NOOP,
  setInPlace,
  typeOf,
} from "./util.js";

/* Combine multiple specs together, merging all the predicate functions
 * in a single one and reducing collections in a single one where each
 * key is also combined with `and`. */
export function and(...specs) {
  /* If any spec is a flex one, combine all specs as a single flex one. */
  const hasFlex = specs.find(isFlex);
  if (hasFlex) {
    return flex((...args) => {
      const definedSpecables = specs.map((spec) => unflex(spec, ...args));
      return and(...definedSpecables);
    });
  }

  const { collSpecs, predSpecs } = triageSpecs(specs);

  const pred = createAndPred(predSpecs);

  if (collSpecs.length < 1) return pred;

  /* Start from a fresh collection so attaching the combined predicate does not
   * mutate the first (or only) source spec. */
  const collSpec = collSpecs.reduce(combineCollSpecs, newColl(collSpecs[0]));

  const collWithPred = setPred(pred, collSpec);

  /* If all collection specs are optional, flag the combined one as optional too. */
  const allOptional = collSpecs.every(isOpt);

  return allOptional ? opt(collWithPred) : collWithPred;
}

function triageSpecs(specs = []) {
  return specs.reduce(
    (acc, spec) => {
      if (isFunc(spec)) return { ...acc, predSpecs: [...acc.predSpecs, spec] };

      if (isColl(spec)) {
        const predSpec = getPred(spec);
        if (!predSpec) return { ...acc, collSpecs: [...acc.collSpecs, spec] };
        return {
          ...acc,
          predSpecs: [...acc.predSpecs, predSpec],
          collSpecs: [...acc.collSpecs, spec],
        };
      }

      if (spec === undefined || spec === true) return acc;

      return { ...acc, predSpecs: [...acc.predSpecs, () => spec] };
    },
    { collSpecs: [], predSpecs: [] }
  );
}

/* Reducer function that combines two same type collection specs.
 * Their pred specs are not considered here; they should be combined
 * with all pred specs in a single function. */
function combineCollSpecs(coll1, coll2) {
  if (typeOf(coll1) !== typeOf(coll2)) {
    throw new TypeError("Collection specs to combine must be of the same type");
  }

  const combinedSpread = and(getSpread(coll1), getSpread(coll2));

  const allKeys = new Set([...keys(coll1), ...keys(coll2)]);

  const combinedCollSpec = Array.from(allKeys).reduce((acc, key) => {
    const spec1 = get(key, coll1);
    const spec2 = get(key, coll2);

    /* If both collections have a spec for this key,
     * combine them with `and`. */
    const spec =
      spec2 === undefined
        ? spec1
        : spec1 === undefined
          ? spec2
          : and(spec1, spec2);

    return setInPlace(key, spec, acc);
  }, newColl(coll1));

  return setSpread(combinedSpread, combinedCollSpec);
}

function createAndPred(preds = []) {
  const fnPreds = preds.filter(isFunc).flatMap(flattenAndPred);
  if (fnPreds.length < 1) return undefined;

  /* If only a single function pred, return it. */
  if (fnPreds.length === 1) return fnPreds[0];

  function allPass(value, getFrom, options) {
    const attempts = fnPreds.map((pred) => {
      try {
        return { result: checkPred(pred, value, getFrom, options) };
      } catch (error) {
        return { error };
      }
    });

    return firstInvalid(attempts);
  }

  /* Attach predicates on the function itself, for reference. */
  allPass[AND] = fnPreds;
  return allPass;
}

function flattenAndPred(pred) {
  const nestedPreds = pred[AND];
  return nestedPreds ? nestedPreds.flatMap(flattenAndPred) : [pred];
}

function firstInvalid(attempts) {
  const syncInvalid = attempts.find(
    ({ result }) =>
      result !== undefined && result !== true && !isPromise(result)
  );
  const pending = attempts
    .map(({ result }, index) => ({ index, result }))
    .filter(({ result }) => isPromise(result));

  if (syncInvalid) {
    observePending(pending);
    return syncInvalid.result;
  }

  const errors = attempts
    .filter((attempt) => "error" in attempt)
    .map(({ error }) => error);

  if (pending.length < 1) {
    if (errors.length > 0) throw errors[0];
    return true;
  }

  return new Promise((resolve, reject) => {
    let remaining = pending.length;
    let settled = false;

    pending.forEach(({ index, result }) => {
      Promise.resolve(result).then(
        (resolved) => {
          attempts[index] = { result: resolved };
          remaining -= 1;

          if (!settled && resolved !== true) {
            settled = true;
            resolve(resolved);
            return;
          }

          if (!settled && remaining < 1) {
            settled = true;
            settleAllValid(errors, resolve, reject);
          }
        },
        (error) => {
          attempts[index] = { error };
          errors.push(error);
          remaining -= 1;

          if (!settled && remaining < 1) {
            settled = true;
            settleAllValid(errors, resolve, reject);
          }
        }
      );
    });
  });
}

function observePending(pending) {
  pending.forEach(({ result }) => Promise.resolve(result).catch(NOOP));
}

function settleAllValid(errors, resolve, reject) {
  if (errors.length > 0) reject(errors[0]);
  else resolve(true);
}
