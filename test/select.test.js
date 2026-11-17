import { describe, expect, it } from "vitest";

import nspect from "./nspect.js";

const { inspect, select, spread } = nspect;

describe("select", () => {
  it.each([undefined, true, 1])(
    "treats a root selection of %j as a complete selection",
    (selection) => {
      const value = { field: 1 };

      expect(select(selection, value)).toBe(value);
    }
  );

  it.each([null, false, 0, ""])(
    "treats a root selection of %j as an empty selection",
    (selection) => {
      expect(select(selection, { field: 1 })).toBeUndefined();
    }
  );

  it.each([
    ["object", {}, { field: 1 }, {}],
    ["array", [], [1], []],
    ["Map", new Map(), new Map([["field", 1]]), new Map()],
  ])(
    "preserves the collection type of an empty %s mask",
    (_, mask, value, expected) => {
      expect(select(mask, value)).toEqual(expected);
    }
  );

  it("includes a complete subtree selected with a truthy leaf", () => {
    const value = {
      profile: { name: "Alice", email: "alice@example.com" },
      privateNotes: "private",
    };

    expect(select({ profile: 1 }, value)).toEqual({
      profile: value.profile,
    });
  });

  it("applies a nested mask to a subtree", () => {
    const value = {
      profile: { name: "Alice", email: "alice@example.com" },
    };

    expect(select({ profile: { name: true } }, value)).toEqual({
      profile: { name: "Alice" },
    });
  });

  it("uses spread as a default while honoring explicit exclusions", () => {
    const selection = spread(true, { privateNotes: false });
    const value = { name: "Alice", privateNotes: "private" };

    expect(select(selection, value)).toEqual({ name: "Alice" });
  });
});

describe("inspect root selection", () => {
  it.each([undefined, true, 1])(
    "treats a root selection of %j as full validation",
    (selection) => {
      const result = inspect({
        selection,
        spec: { field: () => "invalid" },
        value: { field: 1 },
      });

      expect(result.valid).toBe(false);
      expect(result.error.pathname).toBe("field");
    }
  );

  it.each([null, false, 0, ""])(
    "skips validation for a root selection of %j while preserving result shape",
    (selection) => {
      const result = inspect({
        selection,
        spec: { field: () => "invalid" },
        value: { field: 1 },
      });

      expect(result.valid).toBe(true);
      expect(result.result).toEqual({ field: undefined });
    }
  );
});
