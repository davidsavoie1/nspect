import { describe, expect, it } from "vitest";

import nspect from "./nspect.js";

const { and, flex, inspect, or } = nspect;

const wait = (milliseconds, value) =>
  new Promise((resolve) => setTimeout(resolve, milliseconds, value));

describe("and", () => {
  it("returns the first invalid reason in declaration order", async () => {
    const spec = and(
      async () => wait(10, "first"),
      async () => wait(1, "second")
    );

    await expect(inspect({ spec, value: 1 })).resolves.toMatchObject({
      error: { reason: "first" },
      valid: false,
    });
  });
});

describe("or", () => {
  it("returns synchronously when a synchronous alternative succeeds", () => {
    const result = inspect({
      spec: or(
        async () => wait(10, "invalid"),
        () => true
      ),
      value: 1,
    });

    expect(result).not.toBeInstanceOf(Promise);
    expect(result.valid).toBe(true);
  });

  it("resolves as soon as an asynchronous alternative succeeds", async () => {
    const result = inspect({
      spec: or(
        async () => wait(20, "invalid"),
        async () => wait(1, true)
      ),
      value: 1,
    });

    await expect(result).resolves.toMatchObject({ valid: true });
  });

  it("preserves the first invalid alternative in declaration order", async () => {
    const result = inspect({
      spec: or(
        async () => wait(10, "first"),
        async () => wait(1, "second")
      ),
      value: 1,
    });

    await expect(result).resolves.toMatchObject({
      error: { reason: "first" },
      valid: false,
    });
  });

  it("supports structured alternatives and preserves their error path", () => {
    const result = inspect({
      spec: {
        payload: or({ name: () => "first" }, { name: () => "second" }),
      },
      value: { payload: { name: "taken" } },
    });

    expect(result).toMatchObject({
      error: { pathname: "payload.name", reason: "first" },
      valid: false,
    });
  });

  it("keeps getFrom relative to the original root in structured alternatives", () => {
    const result = inspect({
      spec: {
        payload: or(
          {
            amount: (amount, getFrom) =>
              amount === getFrom("../../expected") || "wrong amount",
          },
          { amount: () => "fallback failed" }
        ),
      },
      value: { expected: 2, payload: { amount: 2 } },
    });

    expect(result.valid).toBe(true);
  });

  it("supports flex alternatives", () => {
    const result = inspect({
      spec: {
        payload: or(
          flex((value, getFrom) =>
            getFrom("../kind") === "number"
              ? { amount: (amount) => amount > 0 }
              : { amount: () => "wrong kind" }
          ),
          { amount: () => "fallback failed" }
        ),
      },
      value: { kind: "number", payload: { amount: 2 } },
    });

    expect(result.valid).toBe(true);
  });
});
