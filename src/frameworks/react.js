"use client";

import { useEffect, useMemo, useRef, useSyncExternalStore } from "react";
import { inspector } from "../inspector.js";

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

export function useFormInspector(draft, options) {
  const form = useMemo(() => inspector(options), [options]);
  const cursor = useInspector(form);
  const lastRun = useRef(null);

  useEffect(() => {
    if (lastRun.current?.form === form && lastRun.current.draft === draft) {
      return;
    }
    lastRun.current = { form, draft };
    void form.inspect(draft);
  }, [form, draft]);

  return {
    ...form,
    cursor,
    submit() {
      lastRun.current = { form, draft };
      return form.submit(draft);
    },
  };
}
