> **AI-generated documentation.** This page was initially written by an AI and may be revised manually. It is published as-is for transparency.

[← Documentation overview](https://github.com/davidsavoie1/nspect#documentation)

# Specifications and predicates

## Predicate contract

A predicate receives the current value, a `getFrom` helper, and context about its location:

```js
function predicate(value, getFrom, { key, path, rootValue }) {
  return true; // valid
  // return "failure reason"; // invalid
}
```

Only `true` means valid. Other return values signal invalidity. Falsy results receive a default reason, which can include the predicate's name. Truthy reasons can carry translation keys and parameters for the application to interpret. A returned `Error` is preserved as the reason. A thrown or rejected error is logged when possible and fails validation using the first non-blank string from `reason` or `message`, in that order, or the configured `failed` fallback. In `or`, another branch can still succeed.

Use `addReason()` to adapt an ordinary truthy/falsy predicate:

```js
import { addReason } from "nspect";
const integer = addReason(Number.isInteger, "must be an integer");
```

Use `setReason()` to replace the failure reason of an existing NSpect predicate. It preserves the strict success check, even when the original failure reason is truthy.

```js
import { addReason, setReason } from "nspect";

const integer = addReason(Number.isInteger, "must be an integer");
const quantity = setReason(integer, "must be a whole number");
```

## Structured specs

Objects, arrays, and maps describe nested values of the same collection type:

```js
const objectSpec = {
  profile: {
    name: (value) => typeof value === "string" || "must be a string",
  },
};

const arraySpec = [
  (value) => value === "first" || "must be first",
  (value) => value === "second" || "must be second",
];

const mapSpec = new Map([
  ["status", (value) => value === "active" || "must be active"],
]);
```

When a spec, presence rule, or selection establishes a collection type, the corresponding value must have that type. A mismatch produces a reason such as `"must be of type object"`.

## Collection defaults with `spread()`

`spread(rule, collection)` attaches a fallback rule to an object, array, or map. Explicit entries take precedence, and repeated calls combine fallback specs.

```js
import { inspect, spread } from "nspect";

const scores = spread((value) => value >= 0 || "must be non-negative", {});

inspect({ spec: scores, value: { math: 10, history: -1 } }).error.pathname;
// "history"
```

`spread()` mutates and returns the supplied collection. When no collection is supplied, it creates an array spec. `getSpread(collection)` returns its fallback rule.

## Validate keys with `key()`

`key(predicate)` adapts a predicate to validate the current object key, array index, or map key:

```js
import { key, spread } from "nspect";

const spec = spread(
  key((name) => /^[a-z]+$/.test(name) || "must use lowercase letters"),
  {}
);
```

Key failures set `keyValidation: true`; their error `value` is the invalid key rather than the entry value.

## Combine rules with `and()`

`and(...specs)` requires every supplied spec to pass. It combines predicates and recursively merges structured specs of the same collection type.

```js
import { and } from "nspect";

const password = and(
  (value) => value.length >= 12 || "must contain at least 12 characters",
  (value) => /\d/.test(value) || "must contain a number"
);

const userSpec = and(
  { name: (value) => value.length > 0 || "must not be empty" },
  { email: (value) => value.includes("@") || "must be an email" }
);
```

Predicates may run concurrently. The first observed invalid result can settle the combination without waiting for slower predicates. For synchronous failures, declaration order determines the reported reason.

## Define alternatives with `or()`

`or(...specs)` accepts the value as soon as any alternative passes. Alternatives may be predicates, structured specs, or flexible specs.

```js
import { or } from "nspect";

const contact = or(
  { email: (value) => value.includes("@") || "invalid email" },
  { phone: (value) => /^\+/.test(value) || "invalid phone" }
);
```

Alternatives run concurrently. A synchronous success returns immediately; an asynchronous success resolves as soon as it is known. If every alternative is invalid, the first alternative's failure is retained by declaration order, including failures caused by exceptions or rejections in predicates.

## Select a spec dynamically with `flex()`

`flex(factory)` chooses a spec from the current value and related data:

```js
import { flex } from "nspect";

const payloadSpec = flex((payload, getFrom) =>
  getFrom("../kind") === "number"
    ? (value) => typeof value === "number" || "must be a number"
    : (value) => typeof value === "string" || "must be a string"
);
```

Choose the rule right away. If the rule needs to make a network request, return an async predicate from `flex()`. If choosing the rule throws or returns a promise, validation reports an error for that value.

`nilable(spec)` is a specialized flexible spec that accepts `null` and `undefined` but validates every other value. It does not override a `required` rule.

## Read related values with `getFrom`

Predicates, flexible specs, and dynamic presence rules receive `getFrom` as their second argument. String paths are slash-separated and relative to the current node:

```js
const spec = {
  confirmation: (value, getFrom) =>
    value === getFrom("../password") || "must match password",
};
```

Use `..` to move to the parent and `.` for the current level. Canonical numeric segments such as `"0"` become numeric keys. For maps with strings that resemble numbers, symbols, objects, `null`, or `undefined` as keys, pass an array path to preserve exact key types:

```js
getFrom(["..", objectKey]);
```

Passing a function to `getFrom` executes it and tells a stateful inspector to conservatively revalidate that predicate on later inspections.
