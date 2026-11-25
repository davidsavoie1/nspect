import { expect, it } from "vitest";
import { addReason, inspect, inspectSync } from "nspect";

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
