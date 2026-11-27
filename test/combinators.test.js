import { describe, expect, it } from "vitest";

import nspect from "./nspect.js";

const { and, flex, inspect, isOpt, opt, or, spread } = nspect;

const wait = (milliseconds, value) =>
  new Promise((resolve) => setTimeout(resolve, milliseconds, value));

const getTaggedItems = (combinator, description) => {
  const symbol = Object.getOwnPropertySymbols(combinator).find(
    (candidate) => candidate.description === description
  );
  return combinator[symbol];
};

describe("and", () => {
  it("flattens nested and predicates without mutating the inner combinator", () => {
    const pred1 = () => true;
    const pred2 = () => true;
    const pred3 = () => true;
    const pred4 = () => true;
    const inner = and(pred2, and(pred3, pred4));
    const innerPreds = getTaggedItems(inner, "AND");
    const outer = and(pred1, inner);

    expect(getTaggedItems(outer, "AND")).toEqual([pred1, pred2, pred3, pred4]);
    expect(getTaggedItems(inner, "AND")).toBe(innerPreds);
    expect(innerPreds).toEqual([pred2, pred3, pred4]);
  });

  it("returns the first asynchronously observed invalid reason", async () => {
    const spec = and(
      async () => wait(10, "first"),
      async () => wait(1, "second")
    );

    await expect(inspect({ spec, value: 1 })).resolves.toMatchObject({
      error: { reason: "second" },
      valid: false,
    });
  });

  it("uses declaration order for synchronous invalid reasons", () => {
    const result = inspect({
      spec: and(
        () => "first",
        () => "second"
      ),
      value: 1,
    });

    expect(result.error.reason).toBe("first");
  });

  it("does not await later predicates after an asynchronous invalidity", async () => {
    let resolveSlow;
    const slow = new Promise((resolve) => {
      resolveSlow = resolve;
    });
    const result = inspect({
      spec: and(
        async () => "invalid",
        () => slow
      ),
      value: 1,
    });

    const settled = await Promise.race([result, wait(50, "timeout")]);
    expect(settled).toMatchObject({
      error: { reason: "invalid" },
      valid: false,
    });
    resolveSlow(true);
  });

  it("treats predicate errors like other invalid answers", async () => {
    const error = new Error("and failed");
    const syncResult = inspect({
      spec: and(
        () => "invalid",
        () => {
          throw error;
        }
      ),
      value: 1,
    });
    const asyncResult = inspect({
      spec: and(
        async () => {
          throw error;
        },
        async () => wait(1, "invalid")
      ),
      value: 1,
    });

    expect(syncResult.error.reason).toBe("invalid");
    await expect(asyncResult).resolves.toMatchObject({
      error: { reason: error.message },
      valid: false,
    });
  });

  it("reports an error thrown by a predicate", () => {
    const error = new Error("and failed");
    const spec = and(
      () => true,
      () => {
        throw error;
      }
    );

    expect(inspect({ spec, value: 1 })).toMatchObject({
      valid: false,
      reason: error.message,
    });
  });

  it.each([
    [
      "Object",
      { first: () => true },
      { second: () => true },
      { first: 1, second: 2 },
    ],
    ["Array", [() => true], [undefined, () => true], [1, 2]],
    [
      "Map",
      new Map([["first", () => true]]),
      new Map([["second", () => true]]),
      new Map([
        ["first", 1],
        ["second", 2],
      ]),
    ],
  ])("merges disjoint %s specs", (_, first, second, value) => {
    expect(inspect({ spec: and(first, second), value }).valid).toBe(true);
  });

  it.each([
    [
      "Object",
      (first, second) => [{ field: first }, { field: second }],
      { field: 1 },
    ],
    ["Array", (first, second) => [[first], [second]], [1]],
    [
      "Map",
      (first, second) => [
        new Map([["field", first]]),
        new Map([["field", second]]),
      ],
      new Map([["field", 1]]),
    ],
  ])("combines predicates sharing a %s key", (_, createSpecs, value) => {
    const specs = createSpecs(
      () => "first failure",
      () => "second failure"
    );
    const result = inspect({ spec: and(...specs), value });

    expect(result.valid).toBe(false);
    expect(result.error.reason).toBe("first failure");
  });

  it("preserves optionality only when every collection is optional", () => {
    const allOptional = and(opt({ first: true }), opt({ second: true }));
    const partiallyOptional = and(opt({ first: true }), { second: true });

    expect(isOpt(allOptional)).toBe(true);
    expect(isOpt(partiallyOptional)).toBe(false);
  });

  it("rejects collections of different types", () => {
    expect(() => and({ field: () => true }, [() => true])).toThrowError(
      "Collection specs to combine must be of the same type"
    );
  });

  it("does not mutate the string-keyed shape of source specs", () => {
    const first = { first: () => true };
    const second = { second: () => true };
    const combined = and(first, second);

    expect(Object.keys(first)).toEqual(["first"]);
    expect(Object.keys(second)).toEqual(["second"]);
    expect(combined).not.toBe(first);
    expect(combined).not.toBe(second);
  });

  it("does not attach a combined predicate to a single source collection", () => {
    const documentIds = spread((id) => typeof id === "string");
    const itemSetIds = and(
      documentIds,
      (ids) => ids.length > 0 || "must contain at least one item"
    );

    expect(inspect({ spec: itemSetIds, value: [] }).valid).toBe(false);
    expect(inspect({ spec: documentIds, value: [] }).valid).toBe(true);
    expect(inspect({ spec: itemSetIds, value: [1] }).valid).toBe(false);
    expect(inspect({ spec: itemSetIds, value: ["document-id"] }).valid).toBe(
      true
    );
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

  it.each([
    ["at the root", (spec) => spec, {}, []],
    [
      "on a collection field",
      (spec) => ({ field: spec }),
      { field: {} },
      ["field"],
    ],
  ])(
    "reports an asynchronous spec resolver as invalid %s",
    (_, wrap, value, path) => {
      const spec = flex(async () => () => true);

      expect(inspect({ spec: wrap(spec), value })).toMatchObject({
        valid: false,
        error: { path, reason: "A flex spec must resolve synchronously" },
      });
    }
  );

  it("allows a synchronous resolver to return an asynchronous predicate", async () => {
    const spec = flex(() => async () => true);

    await expect(inspect({ spec, value: 1 })).resolves.toMatchObject({
      valid: true,
    });
  });
});

describe("or", () => {
  it("flattens nested or specs without mutating the inner combinator", () => {
    const spec1 = () => "first";
    const spec2 = () => "second";
    const spec3 = { type: () => "third" };
    const spec4 = { type: () => "fourth" };
    const inner = or(spec2, or(spec3, spec4));
    const innerSpecs = getTaggedItems(inner, "OR");
    const outer = or(spec1, inner);

    expect(getTaggedItems(outer, "OR")).toEqual([spec1, spec2, spec3, spec4]);
    expect(getTaggedItems(inner, "OR")).toBe(innerSpecs);
    expect(innerSpecs).toEqual([spec2, spec3, spec4]);
  });

  it("does not flatten or through and", () => {
    const pred1 = () => true;
    const pred2 = () => true;
    const nestedOr = or(pred1, pred2);
    const combinedAnd = and(() => true, nestedOr);

    expect(getTaggedItems(combinedAnd, "AND")).toContain(nestedOr);
  });

  it("does not flatten and through or", () => {
    const pred1 = () => true;
    const pred2 = () => true;
    const nestedAnd = and(pred1, pred2);
    const combinedOr = or(() => "invalid", nestedAnd);

    expect(getTaggedItems(combinedOr, "OR")).toContain(nestedAnd);
  });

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

    expect(inspect({ spec, value: 1 })).toMatchObject({
      valid: false,
      reason: error.message,
    });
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

  it("reports the first failure when no alternative succeeds", async () => {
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

    await expect(result).resolves.toMatchObject({
      valid: false,
      reason: error.message,
    });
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

  it("preserves declaration order when every alternative is invalid", async () => {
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

  it("preserves declaration order when every alternative throws", async () => {
    const first = new Error("first");
    const second = new Error("second");
    const result = inspect({
      spec: or(
        async () => {
          await wait(10);
          throw first;
        },
        async () => {
          await wait(1);
          throw second;
        }
      ),
      value: 1,
    });

    await expect(result).resolves.toMatchObject({
      valid: false,
      reason: first.message,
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
