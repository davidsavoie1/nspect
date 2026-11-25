import type { Cursor, Inspector } from "../index.js";

/** Observe an existing inspector. The server snapshot must match on hydration. */
export function useInspector<T, R>(
  inspector: Inspector<T, R>,
  getServerSnapshot?: () => Cursor<T | undefined>
): Cursor<T | undefined>;
