import type { Inspector, InspectorOptions, MaybeAsync } from "../index.js";

export function useInspector<T extends Inspector<any, any>>(instance: T): T;

export interface SvelteInspector<T = unknown, R = unknown> extends Omit<
  Inspector<T, R>,
  "submit" | "handleSubmit"
> {
  submit(value?: T): MaybeAsync<Awaited<R> | undefined>;
  handleSubmit(
    event: Parameters<Inspector<T, R>["handleSubmit"]>[0],
    value?: T
  ): MaybeAsync<Awaited<R> | undefined>;
}

export function useFormInspector<T, R = unknown>(
  readDraft: () => T,
  readOptions: () => InspectorOptions<T, R>
): SvelteInspector<T, R>;
