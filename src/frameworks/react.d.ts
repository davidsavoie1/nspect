import type {
  Cursor,
  Inspector,
  InspectorOptions,
  MaybeAsync,
} from "../index.js";

/** Observe an existing inspector. The server snapshot must match on hydration. */
export function useInspector<T, R>(
  inspector: Inspector<T, R>,
  getServerSnapshot?: () => Cursor<T | undefined>
): Cursor<T | undefined>;

export interface ReactFormInspector<T = unknown, R = unknown> extends Omit<
  Inspector<T, R>,
  "submit"
> {
  cursor: Cursor<T | undefined>;
  submit(): MaybeAsync<Awaited<R> | undefined>;
}

export function useFormInspector<T, R = unknown>(
  draft: T,
  options: InspectorOptions<T, R>
): ReactFormInspector<T, R>;
