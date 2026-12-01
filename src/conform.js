import { inspect } from "./inspect.js";
import { then } from "./util.js";

/* Inspect value and return value if valid, throw result if invalid. */
export function conform({
  messages,
  required,
  requiredMode,
  selection,
  spec,
  stopEarly = false,
  value,
}) {
  return then(
    inspect({
      messages,
      required,
      requiredMode,
      selection,
      spec,
      stopEarly,
      value,
    }),
    interpretConform
  );
}

function interpretConform(result) {
  if (result.valid === true) {
    return Object.hasOwn(result, "projectedValue")
      ? result.projectedValue
      : result.value;
  }
  throw Object.assign(new Error(result.error.message), {
    details: result.error,
  });
}
