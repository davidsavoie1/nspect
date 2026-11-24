import { expect, it, vi } from "vitest";
const { check, conform, select, validate } = require("nspect/specma");

it("reports a nested Specma failure and formats its path", () => {
  const spec = { name: () => "too short" };
  const value = { name: "A" };
  expect(validate(spec, value)).toMatchObject({
    valid: false,
    reason: "too short",
    failedPath: ["name"],
    failedValue: "A",
    value,
  });
  expect(check(spec, value)).toBe("'name' too short");
  expect(() => conform(spec, value)).toThrow("'name' too short");
});

it("notifies legacy callbacks when asynchronous validation settles", async () => {
  const callback = vi.fn();
  const state = validate(async () => "invalid", 1, {}, callback);
  expect(state.valid).toBe(null);
  expect(callback).toHaveBeenNthCalledWith(1, state);
  const result = await state.promise;
  expect(result).toMatchObject({ valid: false, reason: "invalid" });
  expect(callback).toHaveBeenNthCalledWith(2, result);
});

it("uses legacy selection and required-field rules", () => {
  const value = { name: "", extra: 1 };
  expect(select({}, value)).toBe(value);
  const options = { selection: true, required: { name: true } };
  expect(conform({}, value, options)).toEqual({ name: "" });
  expect(check({}, {}, options)).toBe("'name' is required");
});
