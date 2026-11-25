import type { ShallowRef } from "vue";
import type { Cursor, Inspector } from "../index.js";

/** Call in setup() with an existing inspector to observe it until unmount. */
export function useInspector<T, R>(
  inspector: Inspector<T, R>
): Readonly<ShallowRef<Cursor<T | undefined>>>;
