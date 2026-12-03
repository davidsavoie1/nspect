import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import nspect from "./nspect.js";

const {
  ALLOW_EMPTY,
  ALLOW_NULL,
  DEFINED,
  and,
  flex,
  key,
  nspector,
  or,
  spread,
} = nspect;

function observeRoot(inspector) {
  let createCursor;
  inspector.subscribe((published) => {
    createCursor = published;
  });
  return () => createCursor();
}

describe("nspector", () => {
  it.each([false, true])(
    "exposes static presence before inspection (latent: %s)",
    (latent) => {
      const dynamicRequired = vi.fn(() => true);
      const dynamicSelection = vi.fn(() => true);
      const predicate = vi.fn(() => true);
      const inspector = nspector({
        latent,
        required: {
          group: { field: true, dynamic: dynamicRequired, excluded: true },
          deferred: true,
        },
        selection: {
          group: { field: true, dynamic: true, excluded: false },
          deferred: dynamicSelection,
        },
        spec: { group: { field: predicate } },
      });

      const initial = inspector.getSnapshot();
      expect(initial("group", "field").required).toBe(true);
      expect(initial("group", "dynamic").required).toBe(false);
      expect(initial("group", "excluded").required).toBe(false);
      expect(initial("deferred").required).toBe(false);
      expect(dynamicRequired).not.toHaveBeenCalled();
      expect(dynamicSelection).not.toHaveBeenCalled();
      expect(predicate).not.toHaveBeenCalled();

      const inspected = inspector.inspect({ group: { field: "value" } });
      expect(inspected("group", "dynamic").required).toBe(true);
      expect(inspected("deferred").required).toBe(true);
    }
  );

  it("clears a collection predicate error after a property is removed", () => {
    const predicate = vi.fn(
      (conditions) =>
        Object.keys(conditions).length <= 1 || "Too many conditions"
    );
    const form = nspector({
      spec: {
        conditionsByAttribute: spread(
          and(
            key((id) => id.length < 42),
            predicate
          ),
          {}
        ),
      },
    });
    const inspect = (abc) =>
      form.inspect({ conditionsByAttribute: { abc } })(
        "conditionsByAttribute",
        "abc"
      ).messages;

    expect(inspect({ a: 1 })).toEqual([]);
    expect(inspect({ a: 1, b: 2 })).toEqual(["Too many conditions"]);
    expect(inspect({ a: 1 })).toEqual([]);

    predicate.mockClear();
    expect(inspect({ a: 1 })).toEqual([]);
    expect(predicate).not.toHaveBeenCalled();
  });

  describe("debounced inspection", () => {
    beforeEach(() => vi.useFakeTimers());
    afterEach(() => vi.useRealTimers());

    it("inspects isolated changes immediately without publishing again at the deadline", () => {
      const spec = vi.fn(() => true);
      const inspector = nspector({ spec, debounce: 100 });
      const subscriber = vi.fn();
      inspector.subscribe(subscriber);

      expect(inspector.inspect(false).value).toBe(false);
      vi.advanceTimersByTime(100);
      expect(inspector.inspect(true).value).toBe(true);
      vi.advanceTimersByTime(100);

      expect(spec).toHaveBeenCalledTimes(2);
      expect(subscriber).toHaveBeenCalledTimes(3);
    });

    it("keeps the published snapshot until the latest value stabilizes", () => {
      const spec = vi.fn(() => true);
      const inspector = nspector({ spec, debounce: 100 });
      const subscriber = vi.fn();
      const initial = inspector.inspect("initial");
      expect(initial.value).toBe("initial");
      expect(initial).toBe(inspector.getSnapshot());
      spec.mockClear();
      inspector.subscribe(subscriber);

      expect(inspector.inspect("first")).toBe(initial);
      vi.advanceTimersByTime(75);
      expect(inspector.inspect("latest")).toBe(initial);
      vi.advanceTimersByTime(99);
      expect(spec).not.toHaveBeenCalled();
      expect(subscriber).toHaveBeenCalledTimes(1);

      vi.advanceTimersByTime(1);
      expect(spec).toHaveBeenCalledOnce();
      expect(inspector.getSnapshot().value).toBe("latest");
      expect(subscriber).toHaveBeenCalledTimes(2);
    });

    it("allows a running inspection to finish while another is scheduled", async () => {
      const first = Promise.withResolvers();
      const spec = vi.fn(() => true).mockReturnValueOnce(first.promise);
      const inspector = nspector({ spec, debounce: 100 });

      const pending = inspector.inspect("first");
      expect(pending).toBe(inspector.getSnapshot());
      expect(pending.pending).toBe(true);
      expect(inspector.inspect("latest")).toBe(pending);

      first.resolve(true);
      await vi.advanceTimersByTimeAsync(0);
      expect(inspector.getSnapshot().value).toBe("first");
      vi.advanceTimersByTime(100);
      expect(inspector.getSnapshot().value).toBe("latest");
    });

    it("uses the scheduled value on submit and gives an explicit value priority", () => {
      const spec = vi.fn(() => true);
      const submit = vi.fn((value) => value);
      const inspector = nspector({ spec, debounce: 100, submit });

      inspector.inspect("initial");
      spec.mockClear();
      inspector.inspect("scheduled");
      expect(inspector.submit()).toBe("scheduled");
      inspector.inspect("new burst");
      inspector.inspect("superseded");
      expect(inspector.submit("explicit")).toBe("explicit");

      vi.runAllTimers();
      expect(spec).toHaveBeenCalledTimes(3);
      expect(inspector.getSnapshot().value).toBe("explicit");
    });

    it("cancels the queued inspection and rearms the immediate call on reset", () => {
      const spec = vi.fn(() => true);
      const inspector = nspector({ spec, debounce: 100 });

      inspector.inspect("initial");
      inspector.inspect("discarded");
      expect(inspector.reset().value).toBe("initial");
      expect(inspector.inspect("after reset").value).toBe("after reset");
      expect(inspector.inspect("deferred").value).toBe("after reset");
      vi.runAllTimers();
      expect(inspector.getSnapshot().value).toBe("deferred");
      expect(spec).toHaveBeenCalledTimes(4);
    });
  });

  it("uses the last inspected value when a submission omits the value", () => {
    const submit = vi.fn((value) => value);
    const onSubmitPrevented = vi.fn();
    const inspector = nspector({
      spec: (value) => value !== "invalid",
      submit,
      onSubmitPrevented,
    });
    const event = { preventDefault: vi.fn() };

    inspector.inspect("draft");
    expect(inspector.submit()).toBe("draft");
    expect(inspector.handleSubmit(event)).toBe("draft");

    inspector.inspect("invalid");
    expect(inspector.handleSubmit(event)).toBeUndefined();
    expect(onSubmitPrevented.mock.calls[0][0].value).toBe("invalid");
    expect(submit).toHaveBeenCalledTimes(2);
    expect(event.preventDefault).toHaveBeenCalledTimes(2);
  });

  it("prevents native submission before delegating, including while locked", async () => {
    const save = Promise.withResolvers();
    const event = { preventDefault: vi.fn() };
    const spec = vi.fn(() => {
      expect(event.preventDefault).toHaveBeenCalledOnce();
      return true;
    });
    const submit = vi.fn(() => save.promise);
    const inspector = nspector({ spec, submit });
    const { handleSubmit } = inspector;

    const completion = handleSubmit(event, "first");
    expect(handleSubmit(event, "duplicate")).toBeUndefined();
    expect(event.preventDefault).toHaveBeenCalledTimes(2);
    expect(spec).toHaveBeenCalledOnce();
    expect(submit).toHaveBeenCalledExactlyOnceWith("first", inspector);
    save.resolve("saved");
    await expect(completion).resolves.toBe("saved");
  });

  it("blocks duplicate submissions during validation and saving", async () => {
    const validation = Promise.withResolvers();
    const saving = Promise.withResolvers();
    const save = Promise.withResolvers();
    const spec = vi.fn(() => validation.promise);
    const submit = vi.fn(() => {
      saving.resolve();
      return save.promise;
    });
    const onSubmitPrevented = vi.fn();
    const inspector = nspector({ spec, submit, onSubmitPrevented });
    const snapshots = [];
    inspector.subscribe((cursor) => snapshots.push(cursor));

    const completion = inspector.submit("first");
    expect(inspector.getSnapshot().inspection).toMatchObject({
      submitting: true,
      pending: true,
    });
    expect(inspector.submit("duplicate")).toBeUndefined();
    expect(spec).toHaveBeenCalledOnce();

    validation.resolve(true);
    await saving.promise;
    expect(inspector.getSnapshot().inspection).toMatchObject({
      submitting: true,
      valid: true,
    });
    expect(inspector.getSnapshot().pending).toBeUndefined();
    expect(inspector.submit("duplicate")).toBeUndefined();
    expect(onSubmitPrevented).not.toHaveBeenCalled();

    save.resolve("saved");
    await expect(completion).resolves.toBe("saved");
    expect(inspector.getSnapshot().submitting).toBe(false);
    expect(snapshots.at(1).submitting).toBe(true);
    expect(submit).toHaveBeenCalledWith("first", inspector);
  });

  it("keeps newer validation pending when an expired submission ends", async () => {
    const first = Promise.withResolvers();
    const second = Promise.withResolvers();
    const submit = vi.fn();
    const onSubmitPrevented = vi.fn();
    const inspector = nspector({
      spec: (value) => (value === "first" ? first.promise : second.promise),
      submit,
      onSubmitPrevented,
    });

    const completion = inspector.submit("first");
    const inspection = inspector.inspect("second");
    first.resolve(true);
    await completion;
    expect(submit).not.toHaveBeenCalled();
    expect(onSubmitPrevented.mock.calls[0][0].expired).toBe(true);
    expect(inspector.getSnapshot().inspection).toMatchObject({
      pending: true,
      submitting: false,
      valid: null,
    });
    second.resolve(true);
    await inspection;
  });

  it("releases the submission lock after validation failure and handler errors", async () => {
    const error = new Error("save failed");
    const submit = vi
      .fn(() => "saved")
      .mockImplementationOnce(() => {
        throw error;
      })
      .mockRejectedValueOnce(error);
    const onSubmitPrevented = vi.fn();
    const inspector = nspector({ spec: Boolean, submit, onSubmitPrevented });

    expect(inspector.submit(false)).toBeUndefined();
    expect(onSubmitPrevented).toHaveBeenCalledOnce();
    expect(inspector.getSnapshot().submitting).toBe(false);
    expect(() => inspector.submit(true)).toThrow(error);
    expect(inspector.getSnapshot().submitting).toBe(false);
    await expect(inspector.submit(true)).rejects.toThrow(error);
    expect(inspector.getSnapshot().submitting).toBe(false);
    expect(inspector.submit(true)).toBe("saved");
  });

  it("keeps excluded values accessible through cursors and dependent predicates", () => {
    const buildSpec = vi.fn(() => () => "unexpected validation");
    const inspector = nspector({
      selection: { included: true },
      spec: {
        included: (_, getFrom) =>
          getFrom("../excluded/deep") === 2 || "changed",
        excluded: { deep: flex(buildSpec) },
      },
    });
    const root = inspector.inspect({ included: 1, excluded: { deep: 2 } });
    expect(root.valid).toBe(true);
    expect(root.result).toHaveProperty("excluded", undefined);
    expect(root("excluded")("deep").value).toBe(2);

    const next = inspector.inspect({ included: 1, excluded: null });
    expect(next("included").reason).toBe("changed");
    expect(next("excluded")("deep").value).toBeUndefined();
    expect(buildSpec).not.toHaveBeenCalled();
  });

  it("exposes the published cursor with stable identity between notifications", async () => {
    const inspector = nspector({ spec: async () => true });
    const { getSnapshot, subscribe } = inspector;
    const subscriber = vi.fn((cursor) => expect(getSnapshot()).toBe(cursor));
    const initial = getSnapshot();
    const unsubscribe = subscribe(subscriber);
    expect(getSnapshot()).toBe(initial);

    const completion = inspector.inspect("value");
    const pending = getSnapshot();
    expect(pending).not.toBe(initial);
    expect(pending.pending).toBe(true);
    expect(getSnapshot()).toBe(pending);

    const settled = await completion;
    expect(settled).not.toBe(pending);
    expect(getSnapshot()).toBe(settled);
    expect(subscriber).toHaveBeenCalledTimes(3);
    unsubscribe();
    await inspector.inspect("next");
    expect(subscriber).toHaveBeenCalledTimes(3);
  });

  it("skips unchanged activation but reapplies a branch default over exceptions", () => {
    const validate = vi.fn(() => "invalid");
    const inspector = nspector({ spec: { group: { field: validate } } });
    const subscriber = vi.fn();
    inspector.subscribe(subscriber);
    const current = inspector.inspect({ group: { field: 1 } });
    validate.mockClear();
    subscriber.mockClear();

    expect(current("group").activatePath("field", true)).toBe(current);
    expect(validate).not.toHaveBeenCalled();
    expect(subscriber).not.toHaveBeenCalled();

    const disabled = current("group").activatePath("field", false);
    expect(disabled("group").active).toBe(true);
    const restored = disabled("group").activate(true);
    expect(restored("group.field").reason).toBe("invalid");
    expect(validate).toHaveBeenCalledTimes(1);
  });

  it("inherits branch activation while preserving individual exceptions", () => {
    const inspector = nspector({
      latent: true,
      spec: { children: [() => "first error", () => "second error"] },
    });
    const initial = inspector.inspect({ children: [1, 2] });
    const partial = initial("children").activatePath(0);
    expect(partial("children.0").reason).toBe("first error");
    expect(partial("children.1").active).toBe(false);

    const enabled = partial("children").activate();
    const overridden = enabled("children").activatePath("0", false);
    expect(overridden("children", 0).active).toBe(false);
    expect(overridden("children", 0).reason).toBeUndefined();
    expect(overridden("children", 1).reason).toBe("second error");

    const updated = inspector.inspect({ children: [1, 2, 3] });
    expect(updated("children.0").active).toBe(false);
    expect(updated("children.2").active).toBe(true);

    const disabled = updated("children").activate(false);
    expect(disabled("children.1").active).toBe(false);
    expect(disabled("children.1").reason).toBeUndefined();
  });

  it("revalidates an unchanged branch after deactivation and reactivation", () => {
    const inspector = nspector({
      latent: true,
      spec: { children: [() => "invalid"] },
    });
    const path = ["children", 0];
    inspector.inspect({ children: [{}] });

    const first = inspector.activatePath(path, true);
    expect(first(path).reason).toBe("invalid");

    const inactive = inspector.activatePath(path, false);
    expect(inactive(path).reason).toBeUndefined();

    const reactivated = inspector.activatePath(path, true);
    expect(reactivated(path).reason).toBe("invalid");
    expect(inactive(path).active).toBe(false);
  });

  it("exposes a shallow copy of the inspection alongside direct cursor fields", () => {
    const inspector = nspector({ spec: () => "invalid" });
    const cursor = inspector.inspect(1);
    const inspection = cursor.inspection;

    expect(inspection).toMatchObject({ valid: false, value: 1 });
    expect(inspection.errors).toBe(cursor.errors);
    inspection.valid = true;
    expect(cursor.valid).toBe(false);
    expect(cursor.inspection.valid).toBe(false);
  });

  it("publishes pending validity while retaining the previous errors and presence rules", async () => {
    const inspector = nspector({
      required: { field: (value) => value === true },
      spec: { field: (value) => (value ? Promise.resolve(true) : "required") },
    });
    const root = observeRoot(inspector);
    inspector.inspect({ field: false });
    const previousError = root()("field").error;

    const inspection = inspector.inspect({ field: true });
    expect(root().valid).toBeNull();
    expect(root().pending).toBe(true);
    expect(root()("field").inspection.valid).toBeNull();
    expect(root()("field").error).toEqual(previousError);
    expect(root().requiredRule).toEqual({ field: false });

    await inspection;
    expect(root().valid).toBe(true);
    expect(root()("field").error).toBeUndefined();
    expect(root()("field").requiredRule).toBe(true);
  });

  it("publishes an invalid result after an async predicate rejects", async () => {
    const error = new Error("validation unavailable");
    const inspector = nspector({
      spec: (value) => (value === 2 ? Promise.reject(error) : true),
    });
    const root = observeRoot(inspector);
    inspector.inspect(1);
    expect(root().valid).toBe(true);

    await inspector.inspect(2);
    expect(root().valid).toBe(false);
    expect(root().pending).toBeUndefined();
    expect(root().reason).toBe(error.message);

    inspector.inspect(3);
    expect(root().valid).toBe(true);
  });

  it("reports expiration in inspections at the root and at a field", async () => {
    const inspector = nspector({ spec: { field: async () => true } });

    const first = inspector.inspect({ field: 1 });
    const second = inspector.inspect({ field: 2 });
    const [expired, current] = await Promise.all([first, second]);

    expect(expired.expired).toBe(true);
    expect(expired.inspection).toMatchObject({
      expired: true,
      valid: true,
      value: { field: 1 },
    });
    expect(expired("field").inspection).toMatchObject({
      expired: true,
      value: 1,
    });
    expect(current.inspection).not.toHaveProperty("expired");
    expect(current("field").inspection).not.toHaveProperty("expired");
  });

  it("reads each cursor's own rule under an absent optional branch", () => {
    const inspector = nspector({
      required: { address: nspect.opt({ city: true }) },
    });
    const cursor = inspector.inspect({});

    expect(cursor.valid).toBe(true);
    expect(cursor("address").required).toBe(false);
    expect(cursor("address.city").required).toBe(true);
    expect(cursor("address.city.extra").required).toBe(false);
  });

  it("expands required functions once into a concrete tree per inspection", () => {
    const resolveEnabled = vi.fn((enabled) => !!enabled);
    const required = spread({ enabled: resolveEnabled }, { fixed: false });
    const inspector = nspector({ required });

    const cursor = inspector.inspect({
      first: { enabled: true },
      second: {},
    });
    expect(cursor("first.enabled").required).toBe(true);
    expect(cursor("second.enabled").required).toBe(false);
    expect(cursor("fixed").required).toBe(false);
    expect(cursor.requiredRule).toEqual({
      first: { enabled: true },
      second: { enabled: false },
      fixed: false,
    });
    expect(cursor("second").inspection.requiredRule).toEqual({
      enabled: false,
    });
    expect(cursor("second.enabled").requiredRule).toBe(false);
    expect(cursor("missing.enabled").requiredRule).toBeUndefined();
    expect(resolveEnabled).toHaveBeenCalledTimes(2);
  });

  it("re-expands required functions for each inspection", () => {
    const resolveRequired = vi.fn((value) => value > 0);
    const inspector = nspector({ required: resolveRequired });

    expect(inspector.inspect(1).required).toBe(true);
    expect(inspector.inspect(0).required).toBe(false);
    expect(resolveRequired).toHaveBeenCalledTimes(2);
  });

  it("revalidates a scalar only when its value changes", () => {
    const spec = vi.fn(() => true);
    const inspector = nspector({ spec });

    inspector.inspect(1);
    expect(spec).toHaveBeenCalledTimes(1);

    inspector.inspect(1);
    expect(spec).toHaveBeenCalledTimes(1);

    inspector.inspect(2);
    expect(spec).toHaveBeenCalledTimes(2);

    inspector.inspect(2);
    expect(spec).toHaveBeenCalledTimes(2);
  });

  it("revalidates an unchanged scalar when its flex spec changes shape", () => {
    let expectsObject = false;
    const spec = flex(() => (expectsObject ? {} : () => true));
    const inspector = nspector({ spec });

    expect(inspector.inspect("same").valid).toBe(true);

    expectsObject = true;
    expect(inspector.inspect("same").reason).toBe("must be of type object");

    expectsObject = false;
    expect(inspector.inspect("same").valid).toBe(true);
  });

  it("lets a flex spec read a sibling value before validation", () => {
    const spec = {
      field: flex((_value, getFrom) =>
        getFrom("../expectsObject") ? {} : () => true
      ),
    };
    const inspector = nspector({ spec });

    expect(
      inspector.inspect({ field: "same", expectsObject: false }).valid
    ).toBe(true);
    const result = inspector.inspect({ field: "same", expectsObject: true });
    expect(result("field").reason).toBe("must be of type object");
  });

  it.each([
    [true, undefined, false],
    [true, null, false],
    [true, "", false],
    [true, false, true],
    [true, 0, true],
    [true, "value", true],
    [ALLOW_NULL, undefined, false],
    [ALLOW_NULL, null, true],
    [ALLOW_NULL, "", false],
    [ALLOW_EMPTY, undefined, false],
    [ALLOW_EMPTY, null, false],
    [ALLOW_EMPTY, "", true],
    [DEFINED, undefined, false],
    [DEFINED, null, true],
    [DEFINED, "", true],
  ])("validates required %s with %j", (required, value, valid) => {
    const inspector = nspector({ required });
    const root = observeRoot(inspector);

    inspector.inspect(value);

    expect(root().valid).toBe(valid);
  });

  it.each([
    [ALLOW_NULL, null, true],
    [ALLOW_NULL, "", false],
    [ALLOW_EMPTY, null, false],
    [ALLOW_EMPTY, "", true],
    [DEFINED, null, true],
    [DEFINED, "", true],
  ])("supports %s as a nested required rule for %j", (rule, value, valid) => {
    const inspector = nspector({ required: { field: rule } });
    const root = observeRoot(inspector);

    inspector.inspect({ field: value });

    expect(root().valid).toBe(valid);
  });

  it.each([undefined, true, 1])(
    "treats a root selection of %j as full validation",
    (selection) => {
      const value = { field: 1 };
      const inspector = nspector({
        selection,
        spec: { field: () => "invalid" },
      });

      const root = observeRoot(inspector);
      inspector.inspect(value);
      expect(root().valid).toBe(false);
    }
  );

  it.each([null, false, 0, ""])(
    "skips validation for a root selection of %j",
    (selection) => {
      const value = { field: 1 };
      const inspector = nspector({
        selection,
        spec: { field: () => "invalid" },
      });

      const root = observeRoot(inspector);
      inspector.inspect(value);
      expect(root().valid).toBe(true);
    }
  );

  it("treats an empty root collection as an explicit empty mask", () => {
    const value = { field: 1 };
    const inspector = nspector({
      selection: {},
      spec: { field: () => "invalid" },
    });

    const root = observeRoot(inspector);
    inspector.inspect(value);
    expect(root().valid).toBe(true);
  });

  it("projects changed and submitted values through an empty root selection", () => {
    const submit = vi.fn();
    const inspector = nspector({ selection: false, submit });

    expect(inspector.changed({ field: 1 }, { field: 2 })).toBe(false);
    inspector.submit({ field: 2 });
    expect(submit).toHaveBeenCalledWith(undefined, inspector);
  });

  it.each([undefined, true, false])(
    "uses selectOnSubmit=%s only for the submitted value",
    (selectOnSubmit) => {
      const value = { field: 2, metadata: "keep me" };
      const submit = vi.fn();
      const onSubmitPrevented = vi.fn();
      const inspector = nspector({
        selection: { field: true },
        selectOnSubmit,
        spec: {
          field: (field) => field > 0 || "must be positive",
          metadata: () => "outside the selection",
        },
        submit,
        onSubmitPrevented,
      });

      inspector.submit({ ...value, field: 0 });
      expect(submit).not.toHaveBeenCalled();
      expect(onSubmitPrevented).toHaveBeenCalledOnce();

      inspector.submit(value);
      expect(submit).toHaveBeenCalledOnce();
      expect(submit.mock.calls[0][1]).toBe(inspector);
      if (selectOnSubmit === false) {
        expect(submit.mock.calls[0][0]).toBe(value);
      } else {
        expect(submit.mock.calls[0][0]).toEqual({ field: 2 });
      }
    }
  );

  it("revalidates structured or dependencies across inspections", async () => {
    const inspector = nspector({
      spec: {
        payload: or(
          {
            amount: (amount, getFrom) =>
              amount === getFrom("../../expected") || "wrong amount",
          },
          { amount: () => "fallback failed" }
        ),
      },
    });

    const validValue = { expected: 2, payload: { amount: 2 } };
    const root = observeRoot(inspector);
    await inspector.inspect(validValue);
    expect(root().valid).toBe(true);

    const invalidValue = { expected: 3, payload: { amount: 2 } };
    await inspector.inspect(invalidValue);
    const invalid = root();
    expect(invalid.valid).toBe(false);
    expect(invalid.error).toMatchObject({
      pathname: "payload.amount",
      reason: "wrong amount",
    });

    await inspector.inspect(validValue);
    expect(root().valid).toBe(true);
  });
});
