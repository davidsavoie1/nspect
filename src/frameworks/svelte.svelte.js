import { flushSync, untrack } from "svelte";
import { fromStore, toStore } from "svelte/store";
import { inspector as createInspector } from "../inspector.js";

export function useInspector(instance) {
  return instance;
}

export function useFormInspector(readDraft, readOptions) {
  const inspector = $derived.by(() => {
    const options = readOptions();
    return untrack(() => createInspector(options));
  });
  const cursor = $derived(fromStore(inspector));
  const { subscribe } = toStore(() => cursor.current);

  $effect(() => {
    const instance = inspector;
    const value = $state.snapshot(readDraft());
    untrack(() => instance.inspect(value));
  });

  function prepareSubmission(values) {
    if (inspector.getSnapshot().submitting) return;
    /* Run queued draft inspections before starting a potentially async submit. */
    flushSync();
    const value = values.length ? values[0] : readDraft();
    return $state.snapshot(value);
  }

  return {
    activate(active) {
      return inspector.activate(active);
    },
    activatePath(path, active) {
      return inspector.activatePath(path, active);
    },
    changed(initialValue, value) {
      return inspector.changed(initialValue, value);
    },
    getSnapshot() {
      return inspector.getSnapshot();
    },
    inspect(value) {
      return inspector.inspect($state.snapshot(value));
    },
    reinspect() {
      return inspector.reinspect();
    },
    reset() {
      return inspector.reset();
    },
    submit(...values) {
      const value = prepareSubmission(values);
      return inspector.submit(value);
    },
    handleSubmit(event, ...values) {
      const value = prepareSubmission(values);
      return inspector.handleSubmit(event, value);
    },
    subscribe,
  };
}
