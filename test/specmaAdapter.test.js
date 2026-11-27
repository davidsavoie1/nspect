import { spread } from "nspect";
import { expect, it, vi } from "vitest";
import { check, conform, select, validate } from "nspect/specma";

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

it("reports a failure after a valid entry in an array", () => {
  const spec = {
    choices: spread({
      value: (value) => typeof value === "number" || "doit être un nombre",
    }),
  };
  const value = { choices: [{ value: 1 }, { value: null }] };

  expect(validate(spec, value)).toMatchObject({
    valid: false,
    reason: "doit être un nombre",
    failedPath: ["choices", 1, "value"],
    failedValue: null,
  });
  expect(() => conform(spec, value)).toThrow(
    "'choices.1.value' doit être un nombre"
  );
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
