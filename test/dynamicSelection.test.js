import { expect, it, vi } from "vitest";
import {
  and,
  autoSelect,
  conform,
  flex,
  inspect,
  inspector,
  opt,
  satisfiesRequired,
  select,
  spread,
} from "nspect";
import { createSelection, select as legacySelect } from "nspect/specma";

it.each([
  ["inspect", (options, value) => inspect({ ...options, value })],
  ["inspector", (options, value) => inspector(options).inspect(value)],
])("%s uses the selected field's rules to validate its type", (_, run) => {
  const selection = { address: { city: true } };
  const required = { address: opt({ city: true }) };
  const acceptsString = vi.fn((value) => typeof value === "string");

  expect(run({ selection }, { address: null }).valid).toBe(true);
  expect(
    run(
      { selection, spec: { address: acceptsString } },
      { address: "Montreal" }
    ).valid
  ).toBe(true);
  expect(acceptsString).toHaveBeenCalledOnce();
  for (const mask of [undefined, autoSelect, selection]) {
    expect(run({ selection: mask, required }, { address: null }).valid).toBe(
      true
    );
  }
  expect(run({ selection, required }, { address: {} }).message).toBe(
    "address.city is required"
  );
  expect(
    run({ selection, required, spec: { address: {} } }, { address: null })
      .message
  ).toBe("address must be of type object");
});

it("applies a static mask to a standalone presence check", () => {
  const options = {
    value: { name: "", other: "" },
    required: spread(true, {}),
    selection: { name: true },
  };
  expect(satisfiesRequired({ ...options, path: ["name"] })).toBe(false);
  expect(satisfiesRequired({ ...options, path: ["other"] })).toBe(true);
});

it("resolves nested selectors with the original context and skips excluded validation", () => {
  const reject = vi.fn(() => "excluded");
  const parent = vi.fn(() => true);
  const value = { group: { kind: "short", name: "Ada", hidden: 1 } };
  const spec = {
    group: and(parent, { name: () => true, hidden: reject }),
  };
  const selection = {
    group: {
      name: ({ getFrom, key, path, value }) =>
        getFrom("../kind") === "short" &&
        key === "name" &&
        path.join(".") === "group.name" &&
        value === "Ada",
      hidden: () => false,
    },
  };
  const result = inspect({ selection, spec, value });
  expect(result).toMatchObject({
    valid: true,
    value,
    projectedValue: { group: { name: "Ada" } },
  });
  expect(parent.mock.calls[0][0]).toBe(value.group);
  expect(reject).not.toHaveBeenCalled();
});

it("projects with the same flex and presence rules used to validate", () => {
  const pred = vi.fn(async () => true);
  const resolveSpec = vi.fn((_, getFrom) =>
    getFrom("../kind") === "full" ? { name: pred } : undefined
  );
  const required = vi.fn(() => ({ id: true }));
  const spec = { profile: flex(resolveSpec) };
  const value = { kind: "full", id: 1, profile: { name: "Ada", extra: 2 } };
  const selection = autoSelect;
  const expected = { id: 1, profile: { name: "Ada" } };

  expect(select(selection, value, { spec, required })).toEqual(expected);
  expect(pred).not.toHaveBeenCalled();
  resolveSpec.mockClear();
  required.mockClear();

  return expect(conform({ required, selection, spec, value }))
    .resolves.toEqual(expected)
    .then(() => {
      expect(resolveSpec).toHaveBeenCalledTimes(1);
      expect(required).toHaveBeenCalledTimes(1);
      expect(pred).toHaveBeenCalledTimes(1);
    });
});

it("auto-selects spread entries and keeps shape-free leaves intact", () => {
  const value = new Map([["item", { keep: { nested: 1 }, drop: 2 }]]);
  const spec = spread({ keep: () => true }, new Map());
  expect(select(autoSelect, value, { spec })).toEqual(
    new Map([["item", { keep: { nested: 1 } }]])
  );
});

it("matches the legacy projection for static rules with overlapping keys", () => {
  const spec = {
    contact: { name: () => true },
    ignored: () => true,
  };
  const required = { contact: true, ignored: false, id: true };
  const value = {
    contact: { name: "Ada", phone: "123" },
    ignored: "old",
    id: 1,
    extra: 2,
  };
  const legacy = createSelection({ selection: true, spec, required });
  expect(select(autoSelect, value, { spec, required })).toEqual(
    legacySelect(legacy, value)
  );
});

it("compares independent projections and reuses the submission projection", async () => {
  const validate = vi.fn(async () => true);
  const resolveProfile = vi.fn((_, getFrom) =>
    getFrom("../enabled") ? { name: validate } : undefined
  );
  const submit = vi.fn();
  const form = inspector({
    selection: autoSelect,
    spec: { profile: flex(resolveProfile) },
    submit,
  });
  const initial = { enabled: false, profile: { name: "Ada" } };
  const current = { ...initial, enabled: true };
  expect(form.changed(initial, current)).toBe(true);
  expect(form.changed(current, { ...current, extra: 1 })).toBe(false);
  expect(validate).not.toHaveBeenCalled();

  resolveProfile.mockClear();
  await form.submit(current);
  expect(resolveProfile).toHaveBeenCalledTimes(1);
  expect(submit).toHaveBeenCalledWith({ profile: { name: "Ada" } }, form);
});

it("rejects an asynchronous selection rule", () => {
  expect(() => select(async () => true, 1)).toThrow(
    "A selection rule must resolve synchronously"
  );
});
