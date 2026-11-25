import { describe, expect, it } from "vitest";

import { or } from "nspect";
import { validatePred } from "nspect/specma";

describe("Specma validatePred compatibility", () => {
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
