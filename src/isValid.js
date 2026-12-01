import { inspect } from "./inspect.js";
import { then } from "./util.js";

/* Inspect value and return if valid.
 * Stop early, since only the first error is returned. */
export function isValid({
  messages,
  required,
  requiredMode,
  selection,
  spec,
  value,
}) {
  return then(
    inspect({
      messages,
      required,
      requiredMode,
      selection,
      spec,
      stopEarly: true,
      value,
    }),
    (res) => res.valid
  );
}
