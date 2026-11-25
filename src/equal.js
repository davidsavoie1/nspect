import { createCustomEqual, strictEqual } from "fast-equals";

/* Shared equality for changed(), cached inspection results, and dependencies
 * read through getFrom(). Use the same rules when deciding whether to report a
 * change and whether to rerun a predicate.
 *
 * Overrides also apply to nested values. If a value was mutated in place, use
 * reinspect() to rerun validation against its current state.
 */
export const equal = createCustomEqual({
  createCustomConfig: () => ({
    /* A replacement counts as a change even if the bytes are identical. */
    areArrayBuffersEqual: strictEqual,
    areDataViewsEqual: strictEqual,

    /* Use tags so this also works in runtimes without File or Blob globals. */
    getUnsupportedCustomComparator(_a, _b, _state, tag) {
      if (tag === "[object File]" || tag === "[object Blob]")
        return strictEqual;
    },

    /* Preserve timestamp equality. Distinct invalid dates are unequal (NaN). */
    areDatesEqual: (a, b) => a.getTime() === b.getTime(),

    areMapsEqual(a, b, state) {
      if (a.size !== b.size) return false;

      /* Native lookup preserves key identity and supports NaN keys.
       * state.equals keeps these overrides active when comparing entry values. */
      for (const [key, value] of a) {
        if (
          !b.has(key) ||
          !state.equals(value, b.get(key), key, key, a, b, state)
        ) {
          return false;
        }
      }
      return true;
    },

    /* Set membership follows has(): order is irrelevant, objects use identity. */
    areSetsEqual(a, b) {
      if (a.size !== b.size) return false;
      for (const value of a) {
        if (!b.has(value)) return false;
      }
      return true;
    },
  }),
});
