import type { ShallowRef } from "vue";
import type {
  Cursor,
  Inspector,
  InspectorOptions,
  MaybeAsync,
} from "../index.js";

/** Call in setup() with an existing inspector to observe it until unmount. */
export function useInspector<T, R>(
  inspector: Inspector<T, R>
): Readonly<ShallowRef<Cursor<T | undefined>>>;

export interface VueFormInspector<T = unknown, R = unknown> extends Omit<
  Inspector<T, R>,
  "submit"
> {
  cursor: Readonly<ShallowRef<Cursor<T | undefined>>>;
  submit(): MaybeAsync<Awaited<R> | undefined>;
}

export function useFormInspector<T, R = unknown>(
  readDraft: () => T,
  readOptions: () => InspectorOptions<T, R>
): VueFormInspector<T, R>;
