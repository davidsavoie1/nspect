import { Blob, File } from "node:buffer";
import { expect, it, vi } from "vitest";
import { inspector } from "nspect";
import { equal } from "../src/equal.js";

it.each([
  ["ArrayBuffer", () => new ArrayBuffer(4)],
  ["DataView", () => new DataView(new ArrayBuffer(4))],
  ["File", () => new File(["data"], "file.txt")],
  ["Blob", () => new Blob(["data"])],
])("compares %s by identity inside nested Map values", (_name, makeValue) => {
  const value = makeValue();
  const wrap = (entry) => ({ entries: new Map([["key", [entry]]]) });

  expect(equal(wrap(value), wrap(value))).toBe(true);
  expect(equal(wrap(value), wrap(makeValue()))).toBe(false);
});

it("matches Map keys and Set members as native collections do", () => {
  const key = { id: 1 };

  expect(
    equal(new Map([[key, { ok: true }]]), new Map([[key, { ok: true }]]))
  ).toBe(true);
  expect(equal(new Map([[key, 1]]), new Map([[{ ...key }, 1]]))).toBe(false);
  expect(equal(new Set([key, NaN]), new Set([NaN, key]))).toBe(true);
  expect(equal(new Set([key]), new Set([{ ...key }]))).toBe(false);
});

it("revalidates a replaced buffer and predicates that depend on it", () => {
  const buffer = new ArrayBuffer(4);
  const validateBuffer = vi.fn(() => true);
  const validateLabel = vi.fn(
    (_label, getFrom) => getFrom("../buffer") === buffer || "buffer changed"
  );
  const form = inspector({
    spec: { buffer: validateBuffer, label: validateLabel },
  });
  const initial = { buffer, label: "name" };
  const next = { ...initial, buffer: new ArrayBuffer(4) };

  expect(form.inspect(initial).valid).toBe(true);
  expect(form.inspect({ ...initial }).valid).toBe(true);
  expect(form.changed(initial, next)).toBe(true);
  expect(form.inspect(next)("label").reason).toBe("buffer changed");
  expect(validateBuffer).toHaveBeenCalledTimes(2);
  expect(validateLabel).toHaveBeenCalledTimes(2);
});
