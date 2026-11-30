import { expect, it, vi } from "vitest";
import {
  addReason,
  check,
  conform,
  flex,
  getMessages,
  inspect,
  inspectSync,
  inspector,
  isValid,
  or,
  setMessages,
  setReason,
  unflex,
} from "nspect";
import { validate, validatePred } from "nspect/specma";

it("uses local required messages for an individual check", () => {
  const options = { required: { email: true }, value: {} };
  expect(check({ ...options, messages: { isRequired: "is mandatory" } })).toBe(
    "email is mandatory"
  );
  expect(check(options)).toBe("email is required");
});

it("uses a local invalid message in an asynchronous structured alternative", async () => {
  const messages = { isInvalid: "is unavailable" };
  const [reject] = [async () => false];
  const spec = or({ email: reject });
  const value = { email: "taken" };

  expect((await inspect({ messages, spec, value })).error?.reason).toBe(
    "is unavailable"
  );
  await expect(conform({ messages, spec, value })).rejects.toThrow(
    "email is unavailable"
  );
});

it("passes local messages to predicates in isValid and the incremental inspector", async () => {
  const messages = { custom: "must be available" };
  const spec = {
    email: (value, _getFrom, context) =>
      value === "available" || context.messages?.custom,
  };
  const contextSpec = (_value, _getFrom, context) =>
    context.messages === messages;
  expect(isValid({ messages, spec: contextSpec, value: "taken" })).toBe(true);

  const form = inspector({ messages, spec });
  expect((await form.inspect({ email: "taken" })).error?.reason).toBe(
    "must be available"
  );
  expect((await form.inspect({ email: "available" })).valid).toBe(true);
});

it("resolves a flex failure with inspection messages or the standalone default", () => {
  const log = vi.spyOn(console, "error").mockImplementation(() => {});
  try {
    const error = "resolver failed";
    const spec = flex(() => {
      throw error;
    });
    const value = 1;
    expect(
      check({ messages: { failed: "could not validate" }, spec, value })
    ).toBe("could not validate");
    expect(unflex(spec, value)(value)).toBe(getMessages().failed);
    expect(log).toHaveBeenCalledWith(error);
  } finally {
    log.mockRestore();
  }
});

it("uses local messages in Specma required checks and predicate validation", () => {
  const messages = { isRequired: "is mandatory", isInvalid: "is unavailable" };
  const [reject] = [() => false];
  const spec = { email: reject };

  expect(
    validate(spec, {}, { messages, required: { email: true } }).reason
  ).toBe("is mandatory");
  expect(validate(spec, { email: "taken" }, { messages }).reason).toBe(
    "is unavailable"
  );
});

it("uses the local invalid fallback in Specma after an empty failure reason", async () => {
  const { failed } = getMessages();
  const log = vi.spyOn(console, "error").mockImplementation(() => {});
  try {
    setMessages({ failed: "" });
    const result = validatePred(
      async () => {
        throw "rejected";
      },
      1,
      undefined,
      {
        messages: { isInvalid: "is unavailable" },
      }
    );
    expect(await result.promise).toEqual({
      valid: false,
      reason: "is unavailable",
    });
  } finally {
    setMessages({ failed });
    log.mockRestore();
  }
});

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
