import type { Inspector, InspectorOptions, MaybeAsync } from "../index.js";

export interface SvelteInspector<T = unknown, R = unknown> extends Omit<
  Inspector<T, R>,
  "submit"
> {
  submit(): MaybeAsync<Awaited<R> | undefined>;
}

export function createInspector<T, R = unknown>(
  readDraft: () => T,
  readOptions: () => InspectorOptions<T, R>
): SvelteInspector<T, R>;
