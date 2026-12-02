import {
  computed,
  onBeforeUnmount,
  onMounted,
  shallowReadonly,
  shallowRef,
  toRaw,
  watch,
} from "vue";
import { inspector as createInspector } from "../inspector.js";

export function useInspector(inspector) {
  const cursor = shallowRef(inspector.getSnapshot());
  let unsubscribe;

  onMounted(() => {
    unsubscribe = inspector.subscribe((snapshot) => {
      cursor.value = snapshot;
    });
  });
  onBeforeUnmount(() => unsubscribe?.());

  return shallowReadonly(cursor);
}

export function useFormInspector(readDraft, readOptions) {
  const current = computed(() => createInspector(readOptions()));
  const snapshot = computed(() => copyDraft(readDraft()));
  const cursor = shallowRef(current.value.getSnapshot());
  let lastForm;
  let lastDraft;

  watch(
    current,
    (inspector, _, onCleanup) =>
      onCleanup(
        inspector.subscribe((value) => {
          cursor.value = value;
        })
      ),
    { immediate: true }
  );

  watch(
    [current, snapshot],
    ([inspector, draft]) => {
      if (lastForm === inspector && lastDraft === draft) return;
      lastForm = inspector;
      lastDraft = draft;
      void inspector.inspect(draft);
    },
    { immediate: true }
  );

  function prepareSubmission(inspector, values) {
    if (inspector.getSnapshot().submitting) return;
    lastForm = inspector;
    lastDraft = snapshot.value;
    return values.length ? copyDraft(values[0]) : lastDraft;
  }

  return {
    cursor: shallowReadonly(cursor),
    activate(active) {
      return current.value.activate(active);
    },
    activatePath(path, active) {
      return current.value.activatePath(path, active);
    },
    changed(initialValue, value) {
      return current.value.changed(initialValue, value);
    },
    getSnapshot() {
      return current.value.getSnapshot();
    },
    inspect(value) {
      return current.value.inspect(copyDraft(value));
    },
    reinspect() {
      return current.value.reinspect();
    },
    reset() {
      return current.value.reset();
    },
    subscribe(run) {
      return watch(cursor, run, { immediate: true, flush: "sync" });
    },
    submit(...values) {
      const inspector = current.value;
      return inspector.submit(prepareSubmission(inspector, values));
    },
    handleSubmit(event, ...values) {
      const inspector = current.value;
      return inspector.handleSubmit(
        event,
        prepareSubmission(inspector, values)
      );
    },
  };
}

/* Read through Vue's proxies so nested edits invalidate the computed snapshot. */
function copyDraft(value) {
  if (Array.isArray(value)) return value.map(copyDraft);
  if (value instanceof Map) {
    return new Map(
      Array.from(value, ([key, entry]) => [toRaw(key), copyDraft(entry)])
    );
  }
  if (value && typeof value === "object") {
    const raw = toRaw(value);
    const prototype = Object.getPrototypeOf(raw);
    if (prototype === Object.prototype || prototype === null) {
      const entries = Reflect.ownKeys(value)
        .filter((key) => Object.prototype.propertyIsEnumerable.call(value, key))
        .map((key) => [key, copyDraft(value[key])]);
      return Object.fromEntries(entries);
    }
  }
  return toRaw(value);
}
