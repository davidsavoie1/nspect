import { inspect } from "./inspect";
import { then } from "./util";

/* Inspect value and return if valid.
 * Stop early, since only the first error is returned. */
export function isValid({ ensure, required, selection, spec, value }) {
  return then(
    inspect({
      ensure,
      required,
      selection,
      spec,
      stopEarly: true,
      value,
    }),
    (res) => res.valid
  );
}
