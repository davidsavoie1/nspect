import { describe, expect, it, vi } from "vitest";

import nspect from "./nspect.js";

const { nspector, or } = nspect;

function observeRoot(inspector) {
  let createCursor;
  inspector.subscribe((published) => {
    createCursor = published;
  });
  return () => createCursor();
}

describe("nspector", () => {
  it.each([undefined, true, 1])(
    "treats a root selection of %j as full validation",
    (selection) => {
      const value = { field: 1 };
      const inspector = nspector({
        selection,
        spec: { field: () => "invalid" },
      });

      const root = observeRoot(inspector);
      inspector.inspect(value);
      expect(root().valid).toBe(false);
    }
  );

  it.each([null, false, 0, ""])(
    "skips validation for a root selection of %j",
    (selection) => {
      const value = { field: 1 };
      const inspector = nspector({
        selection,
        spec: { field: () => "invalid" },
      });

      const root = observeRoot(inspector);
      inspector.inspect(value);
      expect(root().valid).toBe(true);
    }
  );

  it("treats an empty root collection as an explicit empty mask", () => {
    const value = { field: 1 };
    const inspector = nspector({
      selection: {},
      spec: { field: () => "invalid" },
    });

    const root = observeRoot(inspector);
    inspector.inspect(value);
    expect(root().valid).toBe(true);
  });

  it("projects changed and submitted values through an empty root selection", () => {
    const submit = vi.fn();
    const inspector = nspector({ selection: false, submit });

    expect(inspector.changed({ field: 1 }, { field: 2 })).toBe(false);
    inspector.submit({ field: 2 });
    expect(submit).toHaveBeenCalledWith(undefined, inspector);
  });

  it("revalidates structured or dependencies across inspections", async () => {
    const inspector = nspector({
      spec: {
        payload: or(
          {
            amount: (amount, getFrom) =>
              amount === getFrom("../../expected") || "wrong amount",
          },
          { amount: () => "fallback failed" }
        ),
      },
    });

    const validValue = { expected: 2, payload: { amount: 2 } };
    const root = observeRoot(inspector);
    await inspector.inspect(validValue);
    expect(root().valid).toBe(true);

    const invalidValue = { expected: 3, payload: { amount: 2 } };
    await inspector.inspect(invalidValue);
    const invalid = root();
    expect(invalid.valid).toBe(false);
    expect(invalid.error).toMatchObject({
      pathname: "payload.amount",
      reason: "wrong amount",
    });

    await inspector.inspect(validValue);
    expect(root().valid).toBe(true);
  });
});
