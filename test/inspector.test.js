import { describe, expect, it } from "vitest";

import nspect from "./nspect.js";

const { explain, nspector, or } = nspect;

describe("nspector", () => {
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
    expect(explain(await inspector.inspect(validValue), validValue).valid).toBe(
      true
    );

    const invalidValue = { expected: 3, payload: { amount: 2 } };
    const invalid = explain(
      await inspector.inspect(invalidValue),
      invalidValue
    );
    expect(invalid).toMatchObject({
      error: { pathname: "payload.amount", reason: "wrong amount" },
      valid: false,
    });

    expect(explain(await inspector.inspect(validValue), validValue).valid).toBe(
      true
    );
  });
});
