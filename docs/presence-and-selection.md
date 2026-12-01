> **AI-generated documentation.** This page was initially written by an AI and may be revised manually. It is published as-is for transparency.

[← Documentation overview](https://github.com/davidsavoie1/nspect#documentation)

# Presence rules and selections

NSpect separates three concerns: `spec` validates values, `required` determines presence, and `selection` chooses the active subset.

## Presence rules

A truthy scalar rule such as `true`, `1`, or `"yes"` uses the effective `requiredMode`, which defaults to `STRICT`. An explicit presence symbol uses its own mode. All four modes accept field values such as `false` and `0`.

| Rule          | `undefined` | `null` | `""`   |
| ------------- | ----------- | ------ | ------ |
| `STRICT`      | reject      | reject | reject |
| `ALLOW_NULL`  | reject      | accept | reject |
| `ALLOW_EMPTY` | reject      | reject | accept |
| `DEFINED`     | reject      | accept | accept |

```js
import { ALLOW_EMPTY, ALLOW_NULL, DEFINED, STRICT } from "nspect";

const required = {
  email: STRICT,
  nickname: ALLOW_EMPTY,
  middleName: ALLOW_NULL,
  notes: DEFINED,
};
```

Falsy scalar rules such as `false`, `0`, `""`, `null`, and `undefined` leave the field optional.

## Default presence mode

Use `configure({ requiredMode })` to change the global default for truthy scalar rules. An explicit presence symbol on a field takes precedence over the call's `requiredMode`, which takes precedence over the global default.

```js
import { ALLOW_EMPTY, STRICT, configure, inspectSync } from "nspect";

configure({ requiredMode: ALLOW_EMPTY });

inspectSync({ required: 1, value: "" }).valid; // true
inspectSync({ required: true, requiredMode: STRICT, value: "" }).valid; // false
inspectSync({ required: STRICT, value: "" }).valid; // false
```

Direct inspections use the global default in effect at the time of the call. An `inspector()` resolves its mode when created and keeps it for its lifetime, including during change detection and submission. Later calls to `configure()` apply to new inspectors.

## Optional branches with `opt()`

`opt(collection)` marks a structured presence rule as optional. A branch that is `null` or `undefined` satisfies this presence rule. A present collection must satisfy its child rules. A separate `spec` can still reject `null`.

```js
import { opt } from "nspect";

const required = {
  address: opt({ street: true, city: true }),
};
```

`opt()` mutates and returns the supplied object, array, or map. `isOpt()` reports whether a rule is optional. With no argument, `opt()` creates an optional object.

## Dynamic presence

A presence rule can be a synchronous function of the current value and related values:

```js
const required = {
  companyName: (_value, getFrom) => getFrom("../accountType") === "business",
};
```

Dynamic rules may return another dynamic rule and are expanded once per inspection. They must remain synchronous. Use `spread()` to apply the same presence rule to all entries.

`satisfiesRequired({ required, value, path, requiredMode })` checks presence directly, including structured, dynamic, spread, and optional rules. A dynamic rule that returns a truthy scalar uses the effective mode unless it returns an explicit presence symbol.

## Selection masks

A selection chooses which fields to inspect or project. Use a `spec` to require a particular collection type.

```js
import { select } from "nspect";

const selection = { profile: { name: true } };
const value = {
  profile: { name: "Ada", email: "private@example.com" },
  internal: true,
};

select(selection, value);
// { profile: { name: "Ada" } }
```

At the root, an omitted selection or `true` selects the complete value. Other falsy values select nothing. An empty object, array, or map is an explicit empty mask and preserves that collection type. Within a tree, a truthy leaf selects the complete subtree and a nested collection applies a deeper mask.

## Selection defaults with `spread()`

```js
const publicFields = spread(true, {
  passwordHash: false,
  privateNotes: false,
});

select(publicFields, user);
```

Explicit keys override the spread default.

## Automatic selection with `autoSelect`

Use `autoSelect` when the spec and presence rules already describe the fields
you want to keep. It derives the selection recursively from the rules resolved
for the current input, including `flex()` specs and conditional presence rules.
You can use it for the whole input or for a single branch.

```js
import { autoSelect, select } from "nspect";

const value = { id: 1, profile: { name: "Ada", privateNote: "Draft" } };
const spec = { profile: { name: (value) => typeof value === "string" } };
const selection = { id: true, profile: autoSelect };

select(selection, value, { spec }); // { id: 1, profile: { name: "Ada" } }
```

A collection with no rules describing its children is kept as a whole. For an
explicit field list, combine `autoSelect` with a selection tree as above.

## Custom selection functions

A selection function runs synchronously at the node where it is placed. It
receives `{ spec, required, value, getFrom, key, path, rootValue }` and returns a
selection rule. The spec is resolved for that node, and the presence rules are
already expanded. `getFrom()` can read the original input, including excluded
fields. Pass `{ spec, required, requiredMode }` as the third argument to standalone `select()`
when the selection depends on those rules.

## Selection during validation and submission

When passed to `inspect()`, selection prevents both spec and presence validation outside its scope. Stateful inspectors also use selection when detecting changes and, by default, before calling their submit handler. Set `selectOnSubmit: false` to submit the original value while validation remains selected.

## `nilable()` is not a presence rule

`nilable(spec)` changes which present values the spec accepts. It does not make a required field optional:

```js
inspect({ spec: nilable(stringSpec), value: null }).valid; // true
inspect({ required: STRICT, spec: nilable(stringSpec), value: null }).valid; // false
```
