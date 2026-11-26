> **AI-generated documentation.** This page was initially written by an AI and may be revised manually. It is published as-is for transparency.

[← Documentation overview](https://github.com/davidsavoie1/nspect#documentation)

# Getting started

## Install and import

```bash
npm install nspect
```

```js
import { check, conform, inspect, inspectSync, isValid } from "nspect";
```

NSpect is an ES module. Its validation functions use one options object containing a `value` and, as needed, a `spec`, `required`, and `selection`.

## Write a specification

A predicate returns `true` for a valid value or a reason for an invalid value. Strings are convenient reasons, but reasons may be objects, arrays, maps, `Error` instances, or other values.

```js
const nonEmpty = (value) => value?.trim().length > 0 || "must not be empty";
const adult = (value) => value >= 18 || "must be at least 18";

const userSpec = { name: nonEmpty, age: adult };

const result = inspect({
  spec: userSpec,
  value: { name: "Ada", age: 17 },
});

result.valid; // false
result.error.reason; // "must be at least 18"
result.error.pathname; // "age"
```

An absent value is not validated by `spec` alone. Add a separate presence tree when fields are mandatory:

```js
const required = { name: true, age: true };
inspect({ spec: userSpec, required, value: {} }).valid; // false
```

See [presence rules and selections](https://github.com/davidsavoie1/nspect/blob/main/docs/presence-and-selection.md) for empty strings, `null`, optional branches, and partial validation.

## Pick the result you need

All convenience functions accept the same `spec`, `required`, `selection`, and `value` options.

```js
const options = { spec: adult, value: 17 };

inspect(options); // detailed Inspection object
inspectSync(options); // same, but throws if a predicate is asynchronous
isValid(options); // false
check(options); // "must be at least 18"
conform({ spec: adult, value: 21 }); // 21
```

`conform()` throws when the value is invalid. The error's `message` contains the first display message and its `details` property contains the corresponding inspection error.

## Add asynchronous validation

Predicates may return promises. NSpect remains synchronous until it actually encounters one.

```js
const usernameSpec = async (username) =>
  (await api.isUsernameAvailable(username)) || "is already taken";

const result = await inspect({ spec: usernameSpec, value: "ada" });
```

`inspect()`, `check()`, `isValid()`, and `conform()` therefore return either their direct result or a promise of it. In an `async` function, using `await` unconditionally is usually simplest.

If a predicate throws or rejects, NSpect reports a validation error and logs the original value when possible. It uses the first non-blank string from `error.reason` or `error.message`, in that order. The fallback is `"failed validation"`, which you can change with `setMessages({ failed: "…" })`. Return a reason directly for expected invalid input.

## Continue reading

- [Specifications and predicates](https://github.com/davidsavoie1/nspect/blob/main/docs/specifications-and-predicates.md) explains composition, dynamic specs, collection defaults, and cross-field access.
- [Inspection results](https://github.com/davidsavoie1/nspect/blob/main/docs/inspection-results.md) documents the complete result and error shapes.
- [Stateful inspectors](https://github.com/davidsavoie1/nspect/blob/main/docs/stateful-inspectors.md) covers long-lived form and UI workflows.
