import { expect, it } from "vitest";
import { addReason, inspect, inspectSync, setReason } from "nspect";

it.each([addReason, setReason])(
  "$name rejects a non-function before inspection",
  (wrap) => {
    const createPredicate = () => wrap({}, "invalid");
    expect(createPredicate).toThrow(TypeError);
    expect(createPredicate).toThrow(
      `${wrap.name}() expects a predicate function`
    );
  }
);

it("adapts a generic predicate to a spec with a field-specific failure reason", () => {
  const integer = addReason(Number.isInteger, "must be an integer");
  const spec = { quantity: integer };

  expect(inspectSync({ spec, value: { quantity: 0 } }).valid).toBe(true);
  expect(inspectSync({ spec, value: { quantity: 1.5 } }).error).toMatchObject({
    path: ["quantity"],
    reason: "must be an integer",
    message: "quantity must be an integer",
  });
});

it("uses the resolved result of an async predicate", async () => {
  const reason = { code: "unavailable" };
  const spec = addReason(async (value) => value === "available", reason);

  expect(await inspect({ spec, value: "available" })).toMatchObject({
    valid: true,
  });
  expect((await inspect({ spec, value: "taken" })).error?.reason).toBe(reason);
});

it.each([false, undefined, "original failure", { code: "original" }, 1])(
  "replaces the non-true result %j",
  (answer) => {
    const reason = { code: "replacement" };
    expect(setReason(() => answer, reason)()).toBe(reason);
  }
);

it("preserves true and forwards cross-field access and context", () => {
  const spec = {
    confirmation: setReason(
      (value, getFrom, { key }) =>
        (key === "confirmation" && value === getFrom("../email")) ||
        "original failure",
      "must match email"
    ),
  };

  expect(
    inspectSync({ spec, value: { email: "a", confirmation: "a" } }).valid
  ).toBe(true);
  expect(
    inspectSync({ spec, value: { email: "a", confirmation: "b" } }).reason
  ).toBe("must match email");
});

it("replaces resolved async failures and propagates execution errors", async () => {
  expect(await setReason(async () => true, "replacement")()).toBe(true);
  expect(await setReason(async () => "original", "replacement")()).toBe(
    "replacement"
  );

  const error = new Error("execution failure");
  const fail = () => {
    throw error;
  };
  expect(() => setReason(fail, "replacement")()).toThrow(error);
  await expect(setReason(async () => fail(), "replacement")()).rejects.toBe(
    error
  );
});
