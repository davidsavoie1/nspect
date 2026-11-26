import { describe, expect, it } from "vitest";

import nspect from "./nspect.js";

const { inspect, key, spread } = nspect;

const keySpec = (predicate, collection) => spread(key(predicate), collection);

function expectKeyError(error, { key: expectedKey, path, reason }) {
  expect(error).toMatchObject({
    key: expectedKey,
    keyValidation: true,
    pathname: path,
    reason,
    value: expectedKey,
  });
}

describe("key", () => {
  it("reports an error thrown by a key predicate", () => {
    const error = new Error("key failed");
    const spec = keySpec(() => {
      throw error;
    }, {});

    expectKeyError(inspect({ spec, value: { bad: 123 } }).error, {
      key: "bad",
      path: "bad",
      reason: error.message,
    });
  });

  it("validates an object key synchronously", () => {
    const result = inspect({
      spec: keySpec((name) => name === "good" || "invalid key", {}),
      value: { bad: 123 },
    });

    expect(result).not.toBeInstanceOf(Promise);
    expectKeyError(result.error, {
      key: "bad",
      path: "bad",
      reason: "invalid key",
    });
    expect(result.result.bad).toBe("invalid key");
  });

  it("validates an object key asynchronously", async () => {
    const result = inspect({
      spec: keySpec(async (name) => name === "good" || "invalid key", {}),
      value: { bad: 123 },
    });

    expect(result).toBeInstanceOf(Promise);
    const inspection = await result;
    expectKeyError(inspection.error, {
      key: "bad",
      path: "bad",
      reason: "invalid key",
    });
    expect(inspection.result.bad).toBe("invalid key");
  });

  it("reports a numeric array index as the validated value", () => {
    const result = inspect({
      spec: keySpec((index) => index > 0 || "zero is forbidden", []),
      value: [123],
    });

    expectKeyError(result.error, {
      key: 0,
      path: "[0]",
      reason: "zero is forbidden",
    });
  });

  it("supports an explicit Map key spec", () => {
    const result = inspect({
      spec: new Map([["bad", key((name) => name === "good" || "invalid key")]]),
      value: new Map([["bad", 123]]),
    });

    expectKeyError(result.error, {
      key: "bad",
      path: "bad",
      reason: "invalid key",
    });
  });

  it("does not alter ordinary value errors", () => {
    const result = inspect({
      spec: { bad: () => "ordinary failure" },
      value: { bad: 123 },
    });

    expect(result.error).toMatchObject({
      key: "bad",
      reason: "ordinary failure",
      value: 123,
    });
    expect(result.error).not.toHaveProperty("keyValidation");
  });
});
