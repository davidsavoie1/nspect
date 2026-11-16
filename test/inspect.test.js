import { describe, expect, it } from "vitest";

import nspect from "./nspect.js";

const { and, check, conform, inspect, isValid } = nspect;

describe("inspect", () => {
  it("stays synchronous when every predicate is synchronous", () => {
    const result = inspect({ spec: (value) => value > 0, value: 1 });

    expect(result).not.toBeInstanceOf(Promise);
    expect(result.valid).toBe(true);
    expect(result.value).toBe(1);
  });

  it("becomes asynchronous when a predicate returns a promise", async () => {
    const result = inspect({
      spec: async (value) => value > 0 || "must be positive",
      value: -1,
    });

    expect(result).toBeInstanceOf(Promise);
    await expect(result).resolves.toMatchObject({
      error: { reason: "must be positive", value: -1 },
      valid: false,
      value: -1,
    });
  });

  it("propagates rejected asynchronous predicates", async () => {
    const error = new Error("service unavailable");
    const result = inspect({
      spec: async () => {
        throw error;
      },
      value: 1,
    });

    await expect(result).rejects.toBe(error);
  });

  it("propagates errors thrown by synchronous predicates", () => {
    const error = new Error("predicate failed");

    expect(() =>
      inspect({
        spec: () => {
          throw error;
        },
        value: 1,
      })
    ).toThrow(error);
  });

  it("treats a returned Error as an invalid reason", () => {
    const reason = new Error("invalid value");
    const result = inspect({ spec: () => reason, value: 1 });

    expect(result.valid).toBe(false);
    expect(result.error.reason).toBe(reason);
  });

  it.each([
    ["Object", () => ({ code: "invalid" })],
    ["Array", () => ["invalid"]],
    ["Map", () => new Map([["code", "invalid"]])],
  ])("accepts an %s as an invalid reason", (_, createReason) => {
    const rootReason = createReason();
    const root = inspect({ spec: () => rootReason, value: "value" });

    expect(root.valid).toBe(false);
    expect(root.error.reason).toBe(rootReason);

    const childReason = createReason();
    const child = inspect({
      spec: { field: () => childReason },
      value: { field: "value" },
    });

    expect(child.valid).toBe(false);
    expect(child.error.reason).toBe(childReason);
  });

  it("accepts a collection as the own invalid reason of a collection", () => {
    const reason = { code: "invalid collection" };
    const value = { field: "value" };
    const result = inspect({
      spec: and(() => reason, { field: () => true }),
      value,
    });

    expect(result.valid).toBe(false);
    expect(result.error).toMatchObject({ path: [], value });
    expect(result.error.reason).toBe(reason);
    expect(result.ownError).toBe(result.error);
    expect(result.ownInvalid).toBe(true);
  });
});

describe("inspection conveniences", () => {
  const spec = (value) => value > 0 || "must be positive";

  it("adapts check and isValid to synchronous predicates", () => {
    expect(check({ spec, value: -1 })).toBe("must be positive");
    expect(isValid({ spec, value: 1 })).toBe(true);
  });

  it("returns the valid value from conform", () => {
    expect(conform({ spec, value: 1 })).toBe(1);
  });

  it("throws an Error containing validation details from conform", () => {
    expect(() => conform({ spec, value: -1 })).toThrowError("must be positive");

    try {
      conform({ spec, value: -1 });
    } catch (error) {
      expect(error.details).toMatchObject({
        reason: "must be positive",
        value: -1,
      });
    }
  });
});
