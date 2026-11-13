import { inspect } from "./inspect";
import { then } from "./util";

/* Inspect value and return value if valid, throw result if invalid. */
export function conform({
  ensure,
  required,
  selection,
  spec,
  stopEarly = false,
  value,
}) {
  return then(
    inspect({
      ensure,
      required,
      selection,
      spec,
      stopEarly,
      value,
    }),
    interpretConform
  );
}

function interpretConform(result) {
  if (result.valid === true) return result.value;
  const error = new Error(result.error.message);
  error.details = result.error;
  throw error;
}
