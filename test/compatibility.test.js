import { afterEach, describe, expect, it, vi } from "vitest";

import { and, getMessages, key, or, setMessages } from "nspect";
import { and as adapterAnd, validate, validatePred } from "nspect/specma";

describe("Specma validatePred compatibility", () => {
  afterEach(() => vi.restoreAllMocks());

  it.each([
    ["display reason", "technical message", "display reason"],
    ["   ", "technical message", "technical message"],
    [true, "technical message", "technical message"],
    [true, true, "failed validation"],
  ])(
    "uses a textual error reason or fallback (%j, %j)",
    async (reason, message, expected) => {
      const error = { reason, message };
      const logger = vi.spyOn(console, "error").mockImplementation(() => {});
      const result = validatePred(async () => {
        throw error;
      }, "value");

      await expect(result.promise).resolves.toEqual({
        valid: false,
        reason: expected,
      });
      expect(logger).toHaveBeenCalledExactlyOnceWith(error);
    }
  );

  it("reports a rejection from a standalone asynchronous predicate", async () => {
    const error = new Error("name already exists");
    const logger = vi.spyOn(console, "error").mockImplementation(() => {});
    const result = validatePred(async () => {
      throw error;
    }, "existant");

    expect(result.valid).toBeNull();
    await expect(result.promise).resolves.toEqual({
      valid: false,
      reason: error.message,
    });
    expect(logger).toHaveBeenCalledExactlyOnceWith(error);
  });

  it("uses the configurable fallback without a console or an error message", () => {
    const { failed } = getMessages();
    expect(failed).toBe("failed validation");
    setMessages({ failed: "validation unavailable" });
    vi.stubGlobal("console", undefined);
    try {
      expect(
        validatePred(() => {
          throw null;
        }, 1)
      ).toEqual({
        valid: false,
        reason: "validation unavailable",
      });
    } finally {
      vi.unstubAllGlobals();
      setMessages({ failed });
    }
  });

  it("adapts a rejected predicate combined with and to an invalid reason", async () => {
    const error = new Error("name already exists");
    expect(adapterAnd).toBe(and);
    const result = validatePred(
      and(
        () => true,
        async () => {
          throw error;
        }
      ),
      "existant"
    );

    expect(result.valid).toBeNull();
    await expect(result.promise).resolves.toEqual({
      valid: false,
      reason: "name already exists",
    });
  });

  it("reports the field path when an and-combined field predicate rejects", async () => {
    const error = new Error("name already exists");
    const value = { name: "existant" };
    const result = validate(
      {
        name: and(
          () => true,
          async () => {
            throw error;
          }
        ),
      },
      value
    );

    expect(result.valid).toBeNull();
    await expect(result.promise).resolves.toMatchObject({
      valid: false,
      reason: "name already exists",
      failedPath: ["name"],
      failedValue: "existant",
      value,
    });
  });

  it("returns a displayable reason for an invalid key", () => {
    const result = validatePred(
      key(() => "invalid key"),
      1,
      undefined,
      {
        key: "bad",
      }
    );
    expect(result).toEqual({ valid: false, reason: "invalid key" });
  });

  it("adapts a synchronous structured or failure to its first reason", () => {
    const result = validatePred(
      or({ name: () => "first failure" }, { name: () => "second failure" }),
      { name: "value" }
    );

    expect(result).toEqual({
      valid: false,
      reason: "first failure",
    });
  });

  it("adapts an asynchronous structured or failure to its first reason", async () => {
    const result = validatePred(
      or(
        { name: async () => "first failure" },
        { name: async () => "second failure" }
      ),
      { name: "value" }
    );

    expect(result.valid).toBeNull();
    await expect(result.promise).resolves.toEqual({
      valid: false,
      reason: "first failure",
    });
  });

  it("preserves a structured or success", () => {
    const result = validatePred(
      or({ name: () => "failure" }, { name: () => true }),
      { name: "value" }
    );

    expect(result.valid).toBe(true);
  });
});
