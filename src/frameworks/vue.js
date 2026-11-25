import {
  computed,
  onBeforeUnmount,
  onMounted,
  shallowReadonly,
  shallowRef,
  toRaw,
  watch,
} from "vue";
import { inspector } from "../inspector.js";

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
  const current = computed(() => inspector(readOptions()));
  const snapshot = computed(() => copyDraft(readDraft()));
  const cursor = shallowRef(current.value.getSnapshot());
  let lastForm;
  let lastDraft;

  watch(
    current,
    (form, _, onCleanup) =>
      onCleanup(
        form.subscribe((value) => {
          cursor.value = value;
        })
      ),
    { immediate: true }
  );

  watch(
    [current, snapshot],
    ([form, draft]) => {
      if (lastForm === form && lastDraft === draft) return;
      lastForm = form;
      lastDraft = draft;
      void form.inspect(draft);
    },
    { immediate: true }
  );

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
    submit() {
      lastForm = current.value;
      lastDraft = snapshot.value;
      return lastForm.submit(lastDraft);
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
