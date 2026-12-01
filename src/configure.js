import { STRICT } from "./constants.js";

let configuration = {
  requiredMode: STRICT,
};

export function configure(overrides) {
  configuration = getConfiguration(overrides);
}

export function getConfiguration({
  requiredMode = configuration.requiredMode,
} = {}) {
  return { requiredMode };
}

export function getRequiredMode(requiredModeArg) {
  return getConfiguration({ requiredMode: requiredModeArg }).requiredMode;
}
