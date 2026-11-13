import { inspect } from "./inspect";
import { getMessage } from "./messages";
import { then } from "./util";

/* Inspect value and return true if valid, first error if invalid.
 * Stop early, since only the first error is returned. */
export function check({ ensure, required, selection, spec, value }) {
  return then(
    inspect({
      ensure,
      required,
      selection,
      spec,
      stopEarly: true,
      value,
    }),
    (res) => (res.valid ? true : res?.error?.message || getMessage("isInvalid"))
  );
}
