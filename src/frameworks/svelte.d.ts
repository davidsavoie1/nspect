import type { Inspector, InspectorOptions, MaybeAsync } from "../index.js";

export function useInspector<T extends Inspector<any, any>>(instance: T): T;

export interface SvelteInspector<T = unknown, R = unknown> extends Omit<
  Inspector<T, R>,
  "submit"
> {
  submit(): MaybeAsync<Awaited<R> | undefined>;
}

export function useFormInspector<T, R = unknown>(
  readDraft: () => T,
  readOptions: () => InspectorOptions<T, R>
): SvelteInspector<T, R>;
