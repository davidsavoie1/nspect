> **AI-generated documentation.** This page was initially written by an AI and may be revised manually. It is published as-is for transparency.

[← Documentation overview](https://github.com/davidsavoie1/nspect#documentation)

# Presence rules and selections

NSpect separates three concerns: `spec` validates values, `required` determines presence, and `selection` chooses the active subset.

## Presence rules

A normal truthy presence rule rejects `undefined`, `null`, and the empty string. It accepts other falsy values such as `false` and `0`.

| Rule          | `undefined` | `null` | `""`   |
| ------------- | ----------- | ------ | ------ |
| `true`        | reject      | reject | reject |
| `ALLOW_NULL`  | reject      | accept | reject |
| `ALLOW_EMPTY` | reject      | reject | accept |
| `DEFINED`     | reject      | accept | accept |

```js
import { ALLOW_EMPTY, ALLOW_NULL, DEFINED } from "nspect";

const required = {
  nickname: ALLOW_EMPTY,
  middleName: ALLOW_NULL,
  notes: DEFINED,
};
```

False, nullish, and optional rules do not require a value.

## Optional branches with `opt()`

`opt(collection)` marks a structured presence rule as optional. If the branch is absent, its descendants are not required. If the branch exists, its child rules apply normally.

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

`satisfiesRequired({ required, value, path })` checks presence directly, including structured, dynamic, spread, and optional rules.

## Selection masks

A selection limits both validation and projection. Rules outside it are ignored.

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
fields. Pass `{ spec, required }` as the third argument to standalone `select()`
when the selection depends on those rules.

## Selection during validation and submission

When passed to `inspect()`, selection prevents both spec and presence validation outside its scope. Stateful inspectors also use selection when detecting changes and, by default, before calling their submit handler. Set `selectOnSubmit: false` to submit the original value while validation remains selected.

## `nilable()` is not a presence rule

`nilable(spec)` changes which present values the spec accepts. It does not make a required field optional:

```js
inspect({ spec: nilable(stringSpec), value: null }).valid; // true
inspect({ required: true, spec: nilable(stringSpec), value: null }).valid; // false
```
