import { flushSync, untrack } from "svelte";
import { fromStore, toStore } from "svelte/store";
import { inspector } from "../inspector.js";

export function useInspector(instance) {
  return instance;
}

export function useFormInspector(readDraft, readOptions) {
  const current = $derived.by(() => {
    const options = readOptions();
    return untrack(() => inspector(options));
  });
  const cursor = $derived(fromStore(current));
  const { subscribe } = toStore(() => cursor.current);

  $effect(() => {
    const instance = current;
    const value = $state.snapshot(readDraft());
    untrack(() => instance.inspect(value));
  });

  return {
    activate(active) {
      return current.activate(active);
    },
    activatePath(path, active) {
      return current.activatePath(path, active);
    },
    changed(initialValue, value) {
      return current.changed(initialValue, value);
    },
    getSnapshot() {
      return current.getSnapshot();
    },
    inspect(value) {
      return current.inspect($state.snapshot(value));
    },
    reinspect() {
      return current.reinspect();
    },
    reset() {
      return current.reset();
    },
    submit() {
      /* Run queued draft inspections before starting a potentially async submit. */
      flushSync();
      return current.submit($state.snapshot(readDraft()));
    },
    subscribe,
  };
}
