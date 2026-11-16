import equal from "fast-deep-equal/es6";
import { inspectionReducer } from "./inspectionReducer";
import { explain } from "./results";
import { select } from "./select";
import { collFromKey, isColl, normalizePath, setPath, then } from "./util";

export function inspector({
  latent = false, // Inactive at first, waiting for activation or first submit?
  ensure,
  required,
  selection,
  spec,
  submit, // (value) Function to call withh value after a successful inspection
  to, // (inpsectResult) Function to handle inspect result
}) {
  let active = !latent,
    state = {};

  const baseArgs = {
    ensure: select(selection, ensure),
    required: select(selection, required),
    selection,
    spec: select(selection, spec),
  };

  let promiseId;

  function inspect(getPrevValue, getNextValue) {
    /* Ensure the last inspection promise has resolved before inspecting. */
    const prevValue = getPrevValue();
    const nextValue = getNextValue();

    const now = Date.now();
    promiseId = now;

    return then(
      inspectionReducer({ ...state, value: prevValue }, nextValue, {
        prevRootValue: prevValue,
        rootValue: nextValue,
        ...baseArgs,
        active,
      }),
      (reduced) => {
        /* If the promiseId has changed, another validation
         * has been requested, so the current result should
         * be invalidated. */
        if (promiseId !== now) return;

        state = reduced;

        if (to) to(state.res);

        return state.res;
      }
    );
  }

  return {
    get result() {
      return state.res;
    },

    get state() {
      return state;
    },

    activate(pathOrBool) {
      if (active !== true) {
        const path = normalizePath(pathOrBool);
        if (!path) active = !!pathOrBool;

        const activeColl = isColl(active) ? active : collFromKey(path[0]);
        active = setPath(path, true, activeColl);
      }

      const currValue = state.value;

      return inspect(
        () => currValue,
        () => state.value
      );
    },

    changed(initialValue, value) {
      return !equal(select(selection, initialValue), select(selection, value));
    },

    explain,

    inspect(newValue) {
      return inspect(
        () => state.value,
        () => newValue
      );
    },

    reinspect() {
      return inspect(
        () => undefined,
        () => state.value
      );
    },

    reset() {
      const currValue = state.value;

      active = !latent;
      state = {};

      return inspect(
        () => currValue,
        () => currValue
      );
    },

    submit(newValue) {
      active = true;

      return then(
        inspect(
          () => state.value,
          () => newValue
        ),
        (res) => {
          if (submit && explain(res, newValue).valid) {
            const valueToSubmit = selection
              ? select(selection, newValue)
              : newValue;

            return submit(valueToSubmit, this);
          }
        }
      );
    },
  };
}
