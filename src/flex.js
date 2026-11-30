import { FLEX } from "./constants.js";
import { errorToReason } from "./pred.js";
import { assertSync, isFunc } from "./util.js";

/* A flex spec definition function is one that returns a normal one
 * based on the value to verify. */
export function flex(getSpec) {
  function flexSpec(value, getFrom) {
    try {
      const unflexed = getSpec(value, getFrom);
      return assertSync(unflexed, "A flex spec must resolve synchronously");
    } catch (error) {
      /* Return a predicate that will return a failure reason using runtime messages */
      return (_value, _getFrom, _options) =>
        errorToReason(error, _options?.messages);
    }
  }

  flexSpec[FLEX] = true;
  return flexSpec;
}

export function isFlex(spec) {
  return isFunc(spec) && !!spec[FLEX];
}

export function unflex(spec, value, getFrom) {
  if (!isFlex(spec)) return spec;

  const nextSpec = spec(value, getFrom);
  return unflex(nextSpec, value, getFrom);
}
