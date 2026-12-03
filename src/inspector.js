import { equal } from "./equal.js";
import { childActivation, isNodeActive, setActivation } from "./activation.js";
import { inspectionReducer } from "./inspectionReducer.js";
import { expandRequired } from "./required.js";
import { getRequiredMode } from "./configure.js";
import { explain } from "./results.js";
import { hasDynamicSelection, resolveSelection, select } from "./select.js";
import {
  get,
  getPath,
  isArr,
  isFunc,
  isPromise,
  isString,
  swallowPromiseErrors,
  then,
} from "./util.js";

/**
 * Create a stateful inspector. Subscribers receive the current cursor
 * immediately, then receive updates as inspections start and settle.
 */
export function inspector({
  debounce,
  messages,
  required,
  requiredMode: reqModeArg,
  selection,
  spec,
  //
  latent = false, // Inactive at first, waiting for activation or first submit?
  selectOnSubmit = true, // Should `selection` be applied to submitted value?
  //
  onSubmitPrevented, // (cursor, inspector) Function to call when submit inspection failed
  submit, // (value, inspector) Function to call after a successful inspection
}) {
  const requiredMode = getRequiredMode(reqModeArg);
  const subscribers = new Map();
  const initialRequired = expandRequired(required, {
    requiredMode,
    selection,
    staticOnly: true,
  });

  let active = !latent;
  let submitting = false;
  let state = {};
  let publishedValidity;
  let publishedCursor = createCursor({ required: initialRequired, submitting });

  const dynamicSelection = hasDynamicSelection(selection);
  const baseArgs = {
    messages,
    required,
    selection,
    spec,
  };
  /* Submission reuses the projection belonging to its completed cursor. */
  const projections = new WeakMap();

  let revision = 0;
  let deferInspect = false;
  let scheduled;

  function clearScheduled() {
    if (!scheduled) return;
    clearTimeout(scheduled.timer);
    scheduled = undefined;
  }

  function inspect(getPrevValue, getNextValue) {
    /* Compare with the last committed value, even if another run is pending. */
    const prevValue = getPrevValue();
    const nextValue = getNextValue();
    const newRevision = ++revision;
    let selectionPlan;

    function complete(reduced) {
      /* Callers can still read an older result, but it cannot update subscribers. */
      if (revision !== newRevision) {
        return createCursor({ ...reduced, expired: true, submitting });
      }

      state = reduced;
      return publish({}, selectionPlan);
    }

    /** @returns {never} */
    function fail(error) {
      if (revision === newRevision) publish({ valid: false });
      throw error;
    }

    let result;
    try {
      const expandedRequired = expandRequired(baseArgs.required, {
        requiredMode,
        selection: dynamicSelection ? true : selection,
        value: nextValue,
      });
      if (dynamicSelection) {
        selectionPlan = resolveSelection({
          required: expandedRequired,
          selection,
          spec,
          value: nextValue,
        });
      }
      result = inspectionReducer({ ...state, value: prevValue }, nextValue, {
        prevRootValue: prevValue,
        rootValue: nextValue,
        ...baseArgs,
        required: expandedRequired,
        selectionPlan,
        dynamicSelection,
        active,
      });
    } catch (error) {
      return fail(error);
    }

    if (!isPromise(result)) return complete(result);

    const completion = Promise.resolve(result).then(complete, fail);
    /* Pending cursors expose the last committed snapshot with valid: null. */
    if (revision === newRevision) publish({ valid: null });
    return completion;
  }

  function inspectValue(value) {
    return inspect(
      () => state.value,
      () => value
    );
  }

  function publish({ valid = undefined } = {}, selectionPlan) {
    /* Create a new root cursor */
    const rootCursor = createCursor({
      required: initialRequired,
      ...state,
      valid,
      submitting,
    });
    if (selectionPlan) projections.set(rootCursor, selectionPlan.value);

    /* Save current root cursor so it can be subscribed to */
    publishedCursor = rootCursor;
    publishedValidity = valid;

    for (const sub of subscribers.values()) {
      sub(rootCursor);
    }

    return rootCursor;
  }

  function activatePath(path, newActive = true) {
    const normalizedPath = normalizeActivationPath(path, state.value);

    const nextActive = setActivation(active, normalizedPath, newActive);

    /* If activation didn't change, don't reinspect. */
    if (nextActive === active) return publishedCursor;

    active = nextActive;

    const currValue = state.value;

    return inspect(
      () => currValue,
      () => state.value
    );
  }

  const instance = {
    activate(newActive = true) {
      return activatePath([], newActive);
    },

    activatePath,

    changed(initialValue, value) {
      const context = {
        spec,
        required,
        requiredMode,
      };
      return !equal(
        select(selection, initialValue, context),
        select(selection, value, context)
      );
    },

    inspect(newValue = scheduled ? scheduled.value : state.value) {
      if (debounce === undefined) return inspectValue(newValue);

      if (!deferInspect) {
        deferInspect = true;
        swallowPromiseErrors(inspectValue(newValue));
        return publishedCursor;
      }

      clearScheduled();
      const timer = setTimeout(() => {
        scheduled = undefined;
        /* Failures are published by inspect; the scheduled call has no awaiting caller. */
        try {
          swallowPromiseErrors(inspectValue(newValue));
        } catch {
          return;
        }
      }, debounce);
      scheduled = { timer, value: newValue };
      return publishedCursor;
    },

    reinspect() {
      return inspect(
        () => undefined,
        () => state.value
      );
    },

    reset() {
      const currValue = state.value;

      clearScheduled();
      deferInspect = false;
      active = !latent;
      state = {};

      return inspect(
        () => currValue,
        () => currValue
      );
    },

    getSnapshot() {
      return publishedCursor;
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

    handleSubmit(event, newValue) {
      event?.preventDefault?.();
      return instance.submit(newValue);
    },

    submit(newValue = scheduled ? scheduled.value : state.value) {
      if (submitting) return;

      if (!isFunc(submit)) {
        throw new Error("Inspector didn't receive a 'submit' callback");
      }

      clearScheduled();
      active = true;
      submitting = true;

      function finish() {
        submitting = false;
        publish({ valid: publishedValidity });
      }

      let result;
      try {
        publish({ valid: publishedValidity });
        result = then(inspectValue(newValue), (cursor) => {
          if (cursor.valid && !cursor.expired) {
            const valueToSubmit = selectOnSubmit
              ? dynamicSelection
                ? projections.get(cursor)
                : select(selection, newValue)
              : newValue;

            return submit(valueToSubmit, this);
          }
          onSubmitPrevented?.(cursor, this);
        });
        if (isPromise(result)) return Promise.resolve(result).finally(finish);
      } catch (error) {
        finish();
        throw error;
      }
      finish();
      return result;
    },
  };

  return instance;

  function createCursor(data, ...path) {
    const normalizedPath = normalizePaths(path);

    function cursor(...subPath) {
      return createCursor(data, ...normalizedPath, ...subPath);
    }

    const { submitting, valid } = data;

    const explainedResult = interpretPath(data, normalizedPath);

    if (valid !== undefined) explainedResult.valid = valid;
    if (valid === null) explainedResult.pending = true;
    if (!normalizedPath.length) explainedResult.submitting = submitting;

    if (data.expired) {
      explainedResult.expired = true;
    }

    const explainedCursor = Object.assign(cursor, explainedResult);

    /* Add an `inspection` getter */
    Object.defineProperty(cursor, "inspection", {
      get: () => ({ ...explainedResult }),
    });

    cursor.activatePath = (subPath, newActive) => {
      return activatePath([...normalizedPath, subPath], newActive);
    };

    cursor.activate = (newActive) => {
      return activatePath(normalizedPath, newActive);
    };

    return explainedCursor;
  }
}

function interpretPath(state, path = []) {
  const required = getPath(path, state.required);
  let active = state.active;
  let res = state.res;
  let value = state.value;

  for (const key of path) {
    active = childActivation(active, activationKey(value, key));
    res = get(key, res);
    value = get(key, value);
  }

  return explain(res, { active: isNodeActive(active), required, value });
}

function normalizeActivationPath(path, rootValue) {
  let parentValue = rootValue;
  return normalizePaths(path).map((key) => {
    const normalizedKey = activationKey(parentValue, key);
    parentValue = get(normalizedKey, parentValue);
    return normalizedKey;
  });
}

function activationKey(value, key) {
  if (isArr(value) && typeof key === "string" && /^(0|[1-9]\d*)$/.test(key)) {
    const index = Number(key);
    if (index < 2 ** 32 - 1) return index;
  }
  return key;
}

function normalizePaths(path) {
  if (isArr(path)) return path.flatMap(normalizePaths);
  if (isString(path)) return path.split(".");
  return path;
}
