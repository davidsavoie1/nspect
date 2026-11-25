"use client";

import { useSyncExternalStore } from "react";

export function useInspector(
  inspector,
  getServerSnapshot = inspector.getSnapshot
) {
  return useSyncExternalStore(
    inspector.subscribe,
    inspector.getSnapshot,
    getServerSnapshot
  );
}
