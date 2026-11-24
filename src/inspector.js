import equal from "fast-deep-equal/es6";
import { inspectionReducer } from "./inspectionReducer";
import { expandRequired } from "./required";
import { explain } from "./results";
import { select } from "./select";
import {
  collFromKey,
  get,
  getPath,
  isArr,
  isColl,
  isFunc,
  isString,
  setPath,
  then,
} from "./util";

export function inspector({
  latent = false, // Inactive at first, waiting for activation or first submit?
  required,
  selection,
  spec,
  //
  onSubmitPrevented, // (cursor, inspector) Function to call when submit inspection failed
  submit, // (value, inspector) Function to call after a successful inspection
}) {
  const subscribers = new Map();

  let active = !latent;
  let state = {};
  let publishedCursor = createCursor(state);

  const baseArgs = {
    required: select(selection, required),
    selection,
    spec: select(selection, spec),
  };

  let revision = 0;

  function inspect(getPrevValue, getNextValue) {
    /* Ensure the last inspection promise has resolved before inspecting. */
    const prevValue = getPrevValue();
    const nextValue = getNextValue();
    const expandedRequired = expandRequired(baseArgs.required, nextValue);

    const newRevision = revision + 1;
    revision = newRevision;

    return then(
      inspectionReducer({ ...state, value: prevValue }, nextValue, {
        prevRootValue: prevValue,
        rootValue: nextValue,
        ...baseArgs,
        required: expandedRequired,
        active,
      }),
      (reduced) => {
        /* If the revision has changed, another validation
         * has been requested, so the current result should
         * be invalidated. */
        if (revision !== newRevision) {
          return createCursor({ ...reduced, expired: true });
        }

        state = reduced;
        return publish();
      }
    );
  }

  function publish() {
    /* Create a new root cursor */
    const rootCursor = createCursor(state);

    /* Save current root cursor so it can be subscribed to */
    publishedCursor = rootCursor;

    for (const sub of subscribers.values()) {
      sub(rootCursor);
    }

    return rootCursor;
  }

  return {
    get result() {
      return state.res;
    },

    get state() {
      return state;
    },

    activate(newActive) {
      if (active === newActive) return;

      active = !newActive;

      const currValue = state.value;

      return inspect(
        () => currValue,
        () => state.value
      );
    },

    activatePath(path, newActive = true) {
      const normalizedPath = normalizePaths(path);

      const activeColl = isColl(active)
        ? active
        : collFromKey(normalizedPath[0]);
      active = setPath(normalizedPath, newActive, activeColl);

      const currValue = state.value;

      return inspect(
        () => currValue,
        () => state.value
      );
    },

    changed(initialValue, value) {
      return !equal(select(selection, initialValue), select(selection, value));
    },

    inspect(newValue = state.value) {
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

    subscribe(sub) {
      const subscriberId = Symbol();
      subscribers.set(subscriberId, sub);

      function unsubscribe() {
        subscribers.delete(subscriberId);
      }

      sub(publishedCursor);

      return unsubscribe;
    },

    submit(newValue) {
      if (!isFunc(submit)) {
        throw new Error("Inspector didn't receive a 'submit' callback");
      }

      active = true;

      return then(
        inspect(
          () => state.value,
          () => newValue
        ),
        (cursor) => {
          if (cursor.valid && !cursor.expired) {
            const valueToSubmit = select(selection, newValue);

            return submit(valueToSubmit, this);
          } else {
            onSubmitPrevented?.(cursor, this);
          }
        }
      );
    },
  };
}

function createCursor(state, ...path) {
  const normalizedPath = normalizePaths(path);

  function cursor(...subPath) {
    return createCursor(state, ...normalizedPath, ...subPath);
  }

  const explainedResult = interpretPath(state, normalizedPath);

  if (state.expired) {
    explainedResult.expired = true;
  }

  attachProperties(cursor, explainedResult);

  /* Add an `inspection` getter */
  Object.defineProperty(cursor, "inspection", {
    get: () => ({ ...explainedResult }),
  });

  return cursor;
}

function interpretPath(state, path = []) {
  const required = getPath(path, state.required);
  let res = state.res;
  let value = state.value;

  for (const key of path) {
    if (!isColl(value)) return explain(undefined, { required });

    res = get(key, res);
    value = get(key, value);
  }

  return explain(res, { required, value });
}

function normalizePaths(path) {
  if (isArr(path)) return path.flatMap(normalizePaths);
  if (isString(path)) return path.split(".");
  return path;
}

/* Mutate `target` by attaching provided properties. */
function attachProperties(target, properties = {}) {
  Object.entries(properties).forEach(([k, v]) => (target[k] = v));
}
