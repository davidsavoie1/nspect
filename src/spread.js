import { and } from "./and.js";
import { getSpread, setSpread } from "./spreadHelpers.js";
import { isColl } from "./util.js";

/** Attach a fallback spec in place, combining it with any existing fallback. */
export function spread(spec, coll = []) {
  if (!isColl(coll))
    throw new TypeError(
      "Spread (...) can only be applied on a collection spec"
    );

  const currSpread = getSpread(coll);

  const newSpread = currSpread ? and(currSpread, spec) : spec;

  return setSpread(newSpread, coll);
}
