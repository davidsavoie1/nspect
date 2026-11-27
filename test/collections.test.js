import { describe, expect, it } from "vitest";

import nspect from "./nspect.js";
import { mapColl } from "../src/util.js";

const { inspect, spread } = nspect;

it("preserves array holes when mapping collection entries", () => {
  const value = new Array(4);
  value[1] = undefined;
  value[2] = "present";

  const result = mapColl((entry) => entry, value);

  expect(result).toStrictEqual(value);
});

describe("spread", () => {
  it.each([
    ["object", {}, { bad: 1 }],
    ["array", [], [1]],
    ["Map", new Map(), new Map([["bad", 1]])],
  ])("applies a spread predicate to a %s", (_, spec, value) => {
    const result = inspect({
      spec: spread(() => "spread failure", spec),
      value,
    });

    expect(result.valid).toBe(false);
    expect(result.error.reason).toBe("spread failure");
  });

  it.each([
    ["object", {}, { bad: 1 }],
    ["array", [], [1]],
    ["Map", new Map(), new Map([["bad", 1]])],
  ])("combines successive spread predicates on a %s", (_, spec, value) => {
    spread(() => true, spec);
    spread(() => "second failure", spec);

    const result = inspect({ spec, value });

    expect(result.valid).toBe(false);
    expect(result.error.reason).toBe("second failure");
  });

  it("supports the legacy '...' entry in a Map spec", () => {
    const result = inspect({
      spec: new Map([["...", () => "spread failure"]]),
      value: new Map([["bad", 1]]),
    });

    expect(result).toMatchObject({
      error: { reason: "spread failure" },
      valid: false,
    });
  });

  it("combines a new spread with the legacy '...' entry", () => {
    const spec = new Map([["...", () => true]]);
    spread(() => "second failure", spec);

    const result = inspect({
      spec,
      value: new Map([["bad", 1]]),
    });

    expect(result.valid).toBe(false);
    expect(result.error.reason).toBe("second failure");
  });
});

describe("Map keys", () => {
  it("does not classify an undefined-key entry error as an own error", () => {
    const result = inspect({
      spec: new Map([[undefined, () => "invalid entry"]]),
      value: new Map([[undefined, 123]]),
    });

    expect(result.error).toMatchObject({
      key: undefined,
      path: [undefined],
      pathname: "[undefined]",
      reason: "invalid entry",
      value: 123,
    });
    expect(result.ownError).toBeUndefined();
    expect(result.ownInvalid).toBe(false);
  });
});
