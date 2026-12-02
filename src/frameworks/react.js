"use client";

import { useEffect, useMemo, useRef, useSyncExternalStore } from "react";
import { inspector as createInspector } from "../inspector.js";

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
  const inspector = useMemo(() => createInspector(options), [options]);
  const cursor = useInspector(inspector);
  const lastRun = useRef(null);

  useEffect(() => {
    if (
      lastRun.current?.inspector === inspector &&
      lastRun.current.draft === draft
    ) {
      return;
    }
    lastRun.current = { inspector, draft };
    void inspector.inspect(draft);
  }, [inspector, draft]);

  function prepareSubmission(values) {
    if (inspector.getSnapshot().submitting) return;
    lastRun.current = { inspector, draft };
    return values.length ? values[0] : draft;
  }

  return {
    ...inspector,
    cursor,
    submit(...values) {
      return inspector.submit(prepareSubmission(values));
    },
    handleSubmit(event, ...values) {
      return inspector.handleSubmit(event, prepareSubmission(values));
    },
  };
}
