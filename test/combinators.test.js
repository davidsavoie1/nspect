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

  it("propagates an error thrown by a predicate", () => {
    const error = new Error("and failed");
    const spec = and(
      () => true,
      () => {
        throw error;
      }
    );

    expect(() => inspect({ spec, value: 1 })).toThrow(error);
  });
});

describe("flex", () => {
  it("preserves getFrom through nested flex specs", () => {
    const result = inspect({
      spec: {
        payload: flex(() =>
          flex((value, getFrom) =>
            getFrom("../expected") === value
              ? () => true
              : () => "unexpected value"
          )
        ),
      },
      value: { expected: 2, payload: 2 },
    });

    expect(result.valid).toBe(true);
  });

  it("rejects an asynchronous spec resolver", () => {
    const spec = flex(async () => () => true);

    expect(() => inspect({ spec, value: 1 })).toThrowError(
      "A flex spec must resolve synchronously"
    );
  });

  it("allows a synchronous resolver to return an asynchronous predicate", async () => {
    const spec = flex(() => async () => true);

    await expect(inspect({ spec, value: 1 })).resolves.toMatchObject({
      valid: true,
    });
  });
});

describe("or", () => {
  it("ignores a synchronous error when another alternative succeeds", () => {
    const error = new Error("or failed");
    const spec = or(
      () => {
        throw error;
      },
      () => true
    );

    expect(inspect({ spec, value: 1 }).valid).toBe(true);
  });

  it("propagates a synchronous error when no alternative succeeds", () => {
    const error = new Error("or failed");
    const spec = or(
      () => {
        throw error;
      },
      () => "invalid"
    );

    expect(() => inspect({ spec, value: 1 })).toThrow(error);
  });

  it("allows an asynchronous success after another alternative rejects", async () => {
    const error = new Error("or failed");
    const result = inspect({
      spec: or(
        async () => {
          await wait(1);
          throw error;
        },
        async () => wait(10, true)
      ),
      value: 1,
    });

    await expect(result).resolves.toMatchObject({ valid: true });
  });

  it("rejects when an alternative fails and none succeeds", async () => {
    const error = new Error("or failed");
    const result = inspect({
      spec: or(
        async () => {
          throw error;
        },
        async () => "invalid"
      ),
      value: 1,
    });

    await expect(result).rejects.toBe(error);
  });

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
