import { describe, expect, it, vi } from "vitest";

import nspect from "./nspect.js";

const {
  ALLOW_EMPTY,
  ALLOW_NULL,
  DEFINED,
  STRICT,
  and,
  check,
  configure,
  conform,
  getConfiguration,
  inspect,
  inspectSync,
  isValid,
  nilable,
  opt,
  satisfiesRequired,
  select,
  spread,
} = nspect;

describe("requiredMode", () => {
  it.each([true, 1, -2, "yes", 1n, Symbol("required")])(
    "applies the mode to the truthy rule %s",
    (required) => {
      expect(
        inspectSync({ required, requiredMode: STRICT, value: "" }).valid
      ).toBe(false);
      expect(
        inspectSync({ required, requiredMode: ALLOW_EMPTY, value: "" }).valid
      ).toBe(true);
      expect(
        satisfiesRequired({
          required: () => required,
          requiredMode: ALLOW_EMPTY,
          value: "",
        })
      ).toBe(true);
      expect(
        satisfiesRequired({ required, requiredMode: ALLOW_EMPTY, value: null })
      ).toBe(false);
      expect(
        satisfiesRequired({
          required,
          requiredMode: ALLOW_EMPTY,
          value: undefined,
        })
      ).toBe(false);
    }
  );

  it.each([false, 0, "", 0n, NaN, null, undefined])(
    "keeps the falsy rule %s optional",
    (required) => {
      expect(
        inspectSync({ required, requiredMode: ALLOW_EMPTY, value: undefined })
          .valid
      ).toBe(true);
    }
  );

  it("uses the global default, local overrides, and explicit field rules in order", () => {
    const previous = getConfiguration();
    try {
      configure({ requiredMode: ALLOW_EMPTY });

      expect(inspectSync({ required: true, value: "" })).toMatchObject({
        required: true,
        requiredRule: ALLOW_EMPTY,
        valid: true,
      });
      expect(
        inspectSync({ required: true, requiredMode: STRICT, value: "" }).valid
      ).toBe(false);
      expect(inspectSync({ required: STRICT, value: "" }).valid).toBe(false);
      expect(inspectSync({ required: ALLOW_NULL, value: "" }).valid).toBe(
        false
      );
      expect(inspectSync({ required: ALLOW_NULL, value: null }).valid).toBe(
        true
      );
      expect(inspectSync({ required: DEFINED, value: null }).valid).toBe(true);
      expect(satisfiesRequired({ required: () => true, value: "" })).toBe(true);
      expect(
        select(({ required }) => required === ALLOW_NULL, null, {
          required: true,
          requiredMode: ALLOW_NULL,
        })
      ).toBeNull();
      expect(getConfiguration()).toEqual({ requiredMode: ALLOW_EMPTY });
    } finally {
      configure(previous);
    }
  });

  it("passes the per-call mode through check, conform, and isValid", () => {
    const previous = getConfiguration();
    try {
      configure({ requiredMode: STRICT });
      const options = { required: true, requiredMode: ALLOW_EMPTY, value: "" };

      expect(check(options)).toBe(true);
      expect(conform(options)).toBe("");
      expect(isValid(options)).toBe(true);
    } finally {
      configure(previous);
    }
  });

  it("captures the mode when an inspector is created", () => {
    const previous = getConfiguration();
    try {
      configure({ requiredMode: ALLOW_EMPTY });
      const inspector = nspect.inspector({
        required: true,
        selection: ({ required }) => required === ALLOW_EMPTY,
        submit: (value) => value,
      });

      configure({ requiredMode: STRICT });

      expect(inspector.inspect("").valid).toBe(true);
      expect(inspector.changed("", "value")).toBe(true);
      expect(inspector.submit("")).toBe("");
      expect(nspect.inspector({ required: true }).inspect("").valid).toBe(
        false
      );
      expect(inspectSync({ required: true, value: "" }).valid).toBe(false);
    } finally {
      configure(previous);
    }
  });
});

describe("inspectSync", () => {
  it("returns the same result as inspect for synchronous validation", () => {
    const options = { spec: () => "invalid", value: 1 };

    expect(inspectSync(options)).toEqual(inspect(options));
  });

  it("throws synchronously when a nested predicate returns a promise", () => {
    expect(() =>
      inspectSync({
        spec: { field: () => Promise.reject(new Error("predicate failed")) },
        value: { field: 1 },
      })
    ).toThrow(TypeError);
  });
});

describe("inspect", () => {
  it("reports a synchronous child failure while its parent predicate is pending", () => {
    const { promise, resolve } = Promise.withResolvers();
    const spec = and(() => promise, { field: () => "child failure" });

    try {
      expect(
        inspect({ spec, value: { field: 1 }, stopEarly: true })
      ).toMatchObject({
        valid: false,
        error: { path: ["field"], reason: "child failure" },
      });
    } finally {
      resolve("parent failure");
    }
  });

  it("reports a parent failure while its child predicate is pending", async () => {
    const { promise, resolve } = Promise.withResolvers();
    const spec = and(async () => "parent failure", { field: () => promise });

    try {
      await expect(
        inspect({ spec, value: { field: 1 }, stopEarly: true })
      ).resolves.toMatchObject({
        valid: false,
        error: { path: [], reason: "parent failure" },
      });
    } finally {
      resolve("child failure");
    }
  });

  it("checks collection type before starting predicates with stopEarly", () => {
    const parent = vi.fn(async () => true);
    const child = vi.fn(() => true);
    const spec = and(parent, { field: child });

    expect(inspect({ spec, value: [], stopEarly: true })).toMatchObject({
      valid: false,
      reason: "must be of type object",
    });
    expect(parent).not.toHaveBeenCalled();
    expect(child).not.toHaveBeenCalled();
  });

  it("returns the first observed field failure with stopEarly", async () => {
    let finishSlow;
    const slow = new Promise((resolve) => {
      finishSlow = resolve;
    });
    const options = {
      spec: { slow: () => slow, nested: { fast: async () => "fast failure" } },
      value: { slow: 1, nested: { fast: 2 } },
    };

    await expect(
      inspect({ ...options, stopEarly: true })
    ).resolves.toMatchObject({
      errors: [{ path: ["nested", "fast"], reason: "fast failure" }],
    });

    const full = inspect(options);
    finishSlow("slow failure");
    await expect(full).resolves.toMatchObject({
      errors: [
        { path: ["slow"], reason: "slow failure" },
        { path: ["nested", "fast"], reason: "fast failure" },
      ],
    });
  });

  it("uses spec order for synchronous failures with stopEarly", () => {
    const second = vi.fn(() => "second");
    const result = inspect({
      spec: { a: () => "first", b: second },
      value: { b: 2, a: 1 },
      stopEarly: true,
    });
    expect(result.errors).toMatchObject([{ path: ["a"], reason: "first" }]);
    expect(second).not.toHaveBeenCalled();
  });

  it("preserves all Map entries on mixed synchronous and asynchronous success", async () => {
    const result = await inspect({
      spec: new Map([
        ["a", () => true],
        ["b", async () => true],
      ]),
      value: new Map([
        ["a", 1],
        ["b", 2],
      ]),
      stopEarly: true,
    });
    expect(result.valid).toBe(true);
    expect([...result.result.keys()]).toEqual(["a", "b"]);
  });

  it.each(["invalid result", "exception"])(
    "observes pending child rejections after a synchronous %s",
    async (outcome) => {
      const { promise, resolve } = Promise.withResolvers();
      const error = new Error("cannot read b");
      const readChild = vi
        .fn(() => {
          throw new Error("cannot read a.child");
        })
        .mockReturnValueOnce(1);
      const options = {
        spec: {
          a: { child: () => promise },
          b: () => "invalid",
        },
        value: {
          a: {
            get child() {
              return readChild();
            },
          },
          get b() {
            if (outcome === "exception") throw error;
            return 2;
          },
        },
        stopEarly: true,
      };

      try {
        if (outcome === "exception") {
          expect(() => inspect(options)).toThrow(error);
        } else {
          expect(inspect(options)).toMatchObject({
            valid: false,
            reason: "invalid",
          });
        }
      } finally {
        resolve(true);
        await new Promise((done) => setImmediate(done));
      }
      expect(readChild).toHaveBeenCalledTimes(2);
    }
  );

  it("exposes display values for descendant and own errors", () => {
    const reason = { code: "invalid" };
    const options = {
      spec: { field: () => reason },
      value: { field: 1 },
    };

    expect(inspect(options)).toMatchObject({
      reason,
      reasons: [reason],
      message: reason,
      messages: [reason],
      ownReason: undefined,
      ownReasons: [],
      ownMessage: undefined,
      ownMessages: [],
    });
    const cursor = nspect
      .inspector({ spec: options.spec })
      .inspect(options.value);
    expect({ ...cursor("field") }).toMatchObject({
      reason,
      message: reason,
      ownReason: reason,
      ownMessage: reason,
      ownReasons: [reason],
      ownMessages: [reason],
    });
    expect(inspect({ value: 1 })).toMatchObject({
      reason: undefined,
      message: undefined,
      ownReason: undefined,
      ownMessage: undefined,
      reasons: [],
      messages: [],
      ownReasons: [],
      ownMessages: [],
      error: undefined,
    });
  });

  it("stays synchronous when every predicate is synchronous", () => {
    const result = inspect({ spec: (value) => value > 0, value: 1 });

    expect(result).not.toBeInstanceOf(Promise);
    expect(result.valid).toBe(true);
    expect(result.value).toBe(1);
  });

  it("becomes asynchronous when a predicate returns a promise", async () => {
    const result = inspect({
      spec: async (value) => value > 0 || "must be positive",
      value: -1,
    });

    expect(result).toBeInstanceOf(Promise);
    await expect(result).resolves.toMatchObject({
      error: { reason: "must be positive", value: -1 },
      valid: false,
      value: -1,
    });
  });

  it("normalizes a falsy asynchronous answer like a synchronous one", async () => {
    const result = inspect({ spec: async () => false, value: 1 });

    await expect(result).resolves.toMatchObject({
      error: { reason: expect.any(String) },
      valid: false,
    });
  });

  it("reports rejected asynchronous predicates", async () => {
    const error = new Error("service unavailable");
    const result = inspect({
      spec: async () => {
        throw error;
      },
      value: 1,
    });

    await expect(result).resolves.toMatchObject({
      valid: false,
      reason: error.message,
    });
  });

  it("reports errors thrown by synchronous predicates", () => {
    const error = new Error("predicate failed");

    expect(
      inspect({
        spec: () => {
          throw error;
        },
        value: 1,
      })
    ).toMatchObject({ valid: false, reason: error.message });
  });

  it("treats a returned Error as an invalid reason", () => {
    const reason = new Error("invalid value");
    const result = inspect({ spec: () => reason, value: 1 });

    expect(result.valid).toBe(false);
    expect(result.error.reason).toBe(reason);
  });

  it.each([
    ["Object", () => ({ code: "invalid" })],
    ["Array", () => ["invalid"]],
    ["Map", () => new Map([["code", "invalid"]])],
    ["Error", () => new Error("invalid")],
  ])("accepts an %s as an invalid reason", (_, createReason) => {
    const rootReason = createReason();
    const root = inspect({ spec: () => rootReason, value: "value" });

    expect(root.valid).toBe(false);
    expect(root.error.reason).toBe(rootReason);
    expect(root.error.message).toBe(rootReason);
    expect(root.error.pathname).toBe("");

    const childReason = createReason();
    const child = inspect({
      spec: { field: () => childReason },
      value: { field: "value" },
    });

    expect(child.valid).toBe(false);
    expect(child.error.reason).toBe(childReason);
    expect(child.error.message).toBe(childReason);
    expect(child.error.pathname).toBe("field");
  });

  it("accepts a collection as the own invalid reason of a collection", () => {
    const reason = { code: "invalid collection" };
    const value = { field: "value" };
    const result = inspect({
      spec: and(() => reason, { field: () => true }),
      value,
    });

    expect(result.valid).toBe(false);
    expect(result.error).toMatchObject({ path: [], value });
    expect(result.error.reason).toBe(reason);
    expect(result.ownError).toBe(result.error);
    expect(result.ownInvalid).toBe(true);
  });
});

describe("inspection conveniences", () => {
  const spec = (value) => value > 0 || "must be positive";
  const asyncSpec = async (value) => spec(value);

  it("adapts check and isValid to synchronous predicates", () => {
    expect(check({ spec, value: -1 })).toBe("must be positive");
    expect(isValid({ spec, value: 1 })).toBe(true);
  });

  it("returns the valid value from conform", () => {
    expect(conform({ spec, value: 1 })).toBe(1);
  });

  it("throws an Error containing validation details from conform", () => {
    expect(() => conform({ spec, value: -1 })).toThrowError("must be positive");

    try {
      conform({ spec, value: -1 });
    } catch (error) {
      expect(error.details).toMatchObject({
        reason: "must be positive",
        value: -1,
      });
    }
  });

  it("adapts check and isValid to asynchronous predicates", async () => {
    await expect(check({ spec: asyncSpec, value: -1 })).resolves.toBe(
      "must be positive"
    );
    await expect(check({ spec: asyncSpec, value: 1 })).resolves.toBe(true);
    await expect(isValid({ spec: asyncSpec, value: -1 })).resolves.toBe(false);
    await expect(isValid({ spec: asyncSpec, value: 1 })).resolves.toBe(true);
  });

  it("resolves conform with the original valid value", async () => {
    const value = { amount: 1 };
    const objectSpec = async (candidate) =>
      candidate.amount > 0 || "must be positive";

    await expect(conform({ spec: objectSpec, value })).resolves.toBe(value);
  });

  it("rejects conform with validation details for an asynchronous invalidity", async () => {
    await expect(conform({ spec: asyncSpec, value: -1 })).rejects.toMatchObject(
      {
        details: {
          reason: "must be positive",
          value: -1,
        },
        message: "must be positive",
      }
    );
  });

  it.each([
    ["check", check],
    ["isValid", isValid],
    ["conform", conform],
  ])("reports predicate rejections through %s", async (name, fn) => {
    const error = new Error("predicate failed");

    const result = fn({
      spec: async () => {
        throw error;
      },
      value: 1,
    });
    if (name === "conform") {
      await expect(result).rejects.toThrow(error.message);
    } else {
      await expect(result).resolves.toBe(
        name === "check" ? error.message : false
      );
    }
  });
});

describe("selection scope", () => {
  it("ignores spec and required outside the selection", () => {
    let predicateCalled = false;
    const result = inspect({
      required: { excluded: true },
      selection: { included: true },
      spec: {
        excluded: () => {
          predicateCalled = true;
          return "invalid";
        },
      },
      value: {},
    });

    expect(result.valid).toBe(true);
    expect(predicateCalled).toBe(false);
  });

  it.each([undefined, null, ""])(
    "rejects a selected required value of %j",
    (value) => {
      const result = inspect({
        required: { field: true },
        selection: { field: true },
        value: { field: value },
      });

      expect(result.valid).toBe(false);
      expect(result.error.pathname).toBe("field");
    }
  );

  it.each([
    ["static", { included: true }],
    ["dynamic", () => ({ included: true })],
  ])("stops at an excluded branch with a %s selection", (_, selection) => {
    const buildSpec = vi.fn(() => () => "unexpected validation");
    const result = inspect({
      selection,
      spec: { excluded: { deep: nspect.flex(buildSpec) } },
      value: { included: 1, excluded: { deep: 2 } },
    });

    expect(result.result).toHaveProperty("excluded", undefined);
    expect(buildSpec).not.toHaveBeenCalled();
  });
});

describe("result shape", () => {
  it("unites rule, selection and value keys on an actual collection", () => {
    const result = inspect({
      required: { fromRequired: true },
      selection: {
        fromRequired: true,
        fromSelection: true,
        fromSpec: true,
        fromValue: true,
      },
      spec: { fromSpec: () => true },
      value: { fromValue: 1 },
    });

    expect(Object.keys(result.result)).toEqual([
      "fromSpec",
      "fromRequired",
      "fromValue",
      "fromSelection",
    ]);
  });

  it("keeps an absent expected collection terminal", () => {
    const result = inspect({
      required: { address: { street: true } },
      value: {},
    });

    expect(result.result.address).toBe("is required");
    expect(result.error.pathname).toBe("address");
  });

  it("keeps a collection type mismatch terminal", () => {
    const result = inspect({
      spec: { address: { street: () => true } },
      value: { address: "not an object" },
    });

    expect(result.result.address).toBe("must be of type object");
    expect(result.error.pathname).toBe("address");
  });
});

describe("dynamic presence rules", () => {
  it("preserves getFrom through nested required functions", () => {
    const dynamicRule = () => (_value, getFrom) =>
      getFrom("../mode") === "active";

    const result = inspect({
      required: { field: dynamicRule },
      value: { mode: "active" },
    });

    expect(result.valid).toBe(false);
    expect(result.error.pathname).toBe("field");
  });

  it("rejects an asynchronous required resolver", () => {
    expect(() =>
      inspect({
        required: async () => true,
        value: 1,
      })
    ).toThrowError("A presence rule must resolve synchronously");
  });
});

describe("optional presence rules", () => {
  it("allows an absent optional required branch", () => {
    const result = inspect({
      required: {
        address: opt({ street: true }),
      },
      value: {},
    });

    expect(result.valid).toBe(true);
  });

  it("validates the children of a present optional required branch", () => {
    const result = inspect({
      required: {
        address: opt({ street: true }),
      },
      value: { address: {} },
    });

    expect(result.valid).toBe(false);
    expect(result.error.pathname).toBe("address.street");
  });
});

describe("required values", () => {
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
    expect(inspect({ required, value }).valid).toBe(valid);
  });

  it.each([
    [ALLOW_NULL, null, true],
    [ALLOW_NULL, "", false],
    [ALLOW_EMPTY, null, false],
    [ALLOW_EMPTY, "", true],
    [DEFINED, null, true],
    [DEFINED, "", true],
  ])("supports %s as a nested required rule for %j", (rule, value, valid) => {
    expect(
      inspect({ required: { field: rule }, value: { field: value } }).valid
    ).toBe(valid);
  });

  it.each([
    [true, undefined, false],
    [true, null, false],
    [true, "", false],
    [true, 0, true],
    [ALLOW_NULL, null, true],
    [ALLOW_EMPTY, "", true],
    [DEFINED, undefined, false],
    [DEFINED, null, true],
    [false, undefined, true],
  ])("checks required %s with %j directly", (required, value, valid) => {
    expect(satisfiesRequired({ required, value })).toBe(valid);
  });

  it("descends through nested required and value structures", () => {
    expect(
      satisfiesRequired({
        path: ["address", "street"],
        required: { address: { street: true } },
        value: { address: {} },
      })
    ).toBe(false);
  });

  it("preserves key types while descending", () => {
    const key = { id: 1 };
    const required = new Map([[key, new Map([[0, true]])]]);
    const value = new Map([[key, new Map()]]);

    expect(satisfiesRequired({ path: [key, 0], required, value })).toBe(false);
  });

  it("expands dynamic required rules at each level with relative getFrom", () => {
    const required = (_value, getFrom) => ({
      field: (_field, fieldGetFrom) =>
        getFrom("./enabled") && fieldGetFrom("../mode") === "active",
    });
    const value = { enabled: true, mode: "active" };

    expect(satisfiesRequired({ path: ["field"], required, value })).toBe(false);
  });

  it("uses spread required rules while descending", () => {
    expect(
      satisfiesRequired({
        path: ["field"],
        required: spread(true, {}),
        value: {},
      })
    ).toBe(false);
  });

  it("materializes a spread for an undefined Map key", () => {
    expect(
      satisfiesRequired({
        path: [undefined],
        required: spread(true, new Map()),
        value: new Map(),
      })
    ).toBe(false);
  });

  it("allows descendants of an absent optional required branch", () => {
    const required = { address: opt({ street: true }) };

    expect(
      satisfiesRequired({
        path: ["address", "street"],
        required,
        value: {},
      })
    ).toBe(true);
    expect(
      satisfiesRequired({
        path: ["address", "street"],
        required,
        value: { address: {} },
      })
    ).toBe(false);
  });
});

describe("nilable specs", () => {
  const spec = nilable((value) =>
    typeof value === "string" ? true : "must be a string"
  );

  it.each([undefined, null, "value"])("accepts %j", (value) => {
    expect(inspect({ spec, value }).valid).toBe(true);
  });

  it("still validates a defined non-null value", () => {
    const result = inspect({ spec, value: 123 });

    expect(result.valid).toBe(false);
    expect(result.error.reason).toBe("must be a string");
  });

  it.each([undefined, null])("does not override required for %j", (value) => {
    expect(inspect({ required: true, spec, value }).valid).toBe(false);
  });

  it("keeps undefined invalid but accepts null when only defined is required", () => {
    expect(inspect({ required: DEFINED, spec, value: undefined }).valid).toBe(
      false
    );
    expect(inspect({ required: DEFINED, spec, value: null }).valid).toBe(true);
  });
});

describe("getFrom paths", () => {
  it("converts only complete canonical numeric segments", () => {
    const value = new Map([
      [1, "number"],
      ["1", "string"],
      [1.5, "decimal"],
      ["01", "leading zero"],
      ["1abc", "partial number"],
      ["9007199254740993", "unsafe integer"],
      ["target", 0],
    ]);
    const spec = new Map([
      [
        "target",
        (_value, getFrom) =>
          (getFrom("../1") === "number" &&
            getFrom("../1.5") === "decimal" &&
            getFrom("../01") === "leading zero" &&
            getFrom("../1abc") === "partial number" &&
            getFrom("../9007199254740993") === "unsafe integer") ||
          "incorrect path parsing",
      ],
    ]);

    expect(inspect({ spec, value }).valid).toBe(true);
  });

  it("treats only an exact '..' segment as a parent move", () => {
    const value = new Map([
      ["..config", "configuration"],
      ["target", 0],
    ]);
    const spec = new Map([
      [
        "target",
        (_value, getFrom) =>
          getFrom("../..config") === "configuration" ||
          "incorrect parent parsing",
      ],
    ]);

    expect(inspect({ spec, value }).valid).toBe(true);
  });

  it("preserves exact key types in array paths", () => {
    const objectKey = { id: 1 };
    const symbolKey = Symbol("key");
    const value = new Map([
      [1, "number"],
      ["1", "string"],
      [undefined, "undefined"],
      [null, "null"],
      [objectKey, "object"],
      [symbolKey, "symbol"],
      ["target", 0],
    ]);
    const spec = new Map([
      [
        "target",
        (_value, getFrom) =>
          (getFrom(["..", 1]) === "number" &&
            getFrom(["..", "1"]) === "string" &&
            getFrom(["..", undefined]) === "undefined" &&
            getFrom(["..", null]) === "null" &&
            getFrom(["..", objectKey]) === "object" &&
            getFrom(["..", symbolKey]) === "symbol") ||
          "typed path lost a key type",
      ],
    ]);

    expect(inspect({ spec, value }).valid).toBe(true);
  });
});
