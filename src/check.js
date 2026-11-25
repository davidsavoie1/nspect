import { inspect } from "./inspect.js";
import { getMessage } from "./messages.js";
import { then } from "./util.js";

/* Inspect value and return true if valid, first error if invalid.
 * Stop early, since only the first error is returned. */
export function check({ required, selection, spec, value }) {
  return then(
    inspect({
      required,
      selection,
      spec,
      stopEarly: true,
      value,
    }),
    (res) => (res.valid ? true : res?.error?.message || getMessage("isInvalid"))
  );
}
