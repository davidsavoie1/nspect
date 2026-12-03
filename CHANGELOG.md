# Changelog

## [NEXT]

- Fix | Removing a key on a collection doesn't trigger inspection
- Allow passing value to `inspector.submit` method
- Add `inspector.submitting` state
- Add `inspector.handleSubmit` form method
- Add `inspector.debounce` option
- Use static `required` and `selection` to create initial `inspector` state
- Update documentation

### Breaking changes and migration

- On inspection results and inspector cursors, read `.required` for the boolean previously exposed as `.isRequired`. Read `.requiredRule` for the expanded presence rule previously exposed as `.required`. Continue passing rules through the `required` option and configuring missing-value messages through the `isRequired` message key.

---

## [0.3.0] - 2026-11-30

- Add dynamic selection capabilities.
- Selection no longer requires the value to have the same collection type.
- Inspections stop at excluded branches and return `undefined` for their results.
- Expose `autoSelect` function to resolve selection from `required` and `spec`.
- Support local validation message overrides per call or inspector.
- Add `STRICT` and configurable presence modes for truthy scalar rules, with a global default and local overrides.
- Invalidate inspector validation when `required` changed.

---

## [0.2.0] - 2026-11-27

This release reworks the validation engine, result model, and stateful inspector. It also adds first-party form integrations and TypeScript declarations across all public entry points.

### Breaking changes and migration

- The package now ships native ES modules. Migrate CommonJS consumers to ESM imports or dynamic `import()`.
- Presence rules now live in `required`. Migrate rules previously passed as `ensure` to the new presence model, whose symbols let you explicitly allow `null` or the empty string.
- `inspect()` now returns an inspection with validity and error details directly. Replace calls to `explain()` with reads from the inspection or cursor. For stateful inspectors, replace `state`, `result`, and the `to` callback with `getSnapshot()` and `subscribe()`.
- `reason` and `reasons` now include descendant failures. Use `ownReason` and `ownReasons` for failures attached directly to a node. The same distinction applies to `message` and `messages` versus `ownMessage` and `ownMessages`. Empty plural fields return arrays, and singular fields return `undefined` when no error matches.
- The legacy `validatePred()` export moves to `nspect/specma`, which also provides the positional Specma validation API.

### Validation and composition

- Add `inspectSync()` for callers that require synchronous validation. During inspection, thrown or rejected predicates become validation failures. NSpect uses a non-blank `reason` or `message` from the error, then falls back to the configured `failed` message.
- Extend `and()` and `or()` to compose collection specs and settle early when the outcome is known. With `stopEarly`, collection and descendant validation can run concurrently.
- Apply selection consistently to validation and projection. Support segment-array paths in cross-field reads, including arbitrary Map keys. Fix collection defaults, key validation, and traversal of sparse arrays.
- Add `satisfiesRequired()` for standalone presence checks, `addReason()` for adapting truthy/falsy predicates, and `setReason()` for replacing the failure reason of an existing NSpect predicate.

### Stateful inspectors and forms

- Add subscribable cursors with field and branch activation, expanded presence rules, and `isRequired`. Asynchronous inspections expose `pending` and mark superseded completions as `expired`.
- Submit the value projected through `selection` by default. Set `selectOnSubmit: false` to give the submit handler the original value.
- Add `useInspector()` and `useFormInspector()` for React, Vue, and Svelte 5. Observe an existing inspector or connect a form draft and submit its current value with `submit()`.

### Types and documentation

- Ship TypeScript declarations for all five entry points and check them with strict consumer examples.
- Expand the documentation with guides to composing specs, presence and selection, inspection results, stateful forms, framework integrations, and Specma migration.

## [0.0.5] - 2024-03-29

### Break

- Do not build a UMD package anymore. Should be used in a modular project;

---

## [0.0.4] - 2024-03-28

### Grow

- Attach `explain` and `changed` to `inspector`;

### Fix

- Validate collection's own predicate only when active;
- Limit fields in inspector to thos specified in `selection`;

---

## [0.0.3] - 2024-03-26

### Grow

- Ensure main index exports all functions necessary for usage with `svelte-specma` library. This will ensure a smoother transition in projects where this library is widely used.;

---

## [0.0.2] - 2024-03-18

### Grow

- Add `key` predicate factory to ensure backward compatibility with Specma;

---

## [0.0.1] - 2024-03-18

First release of Nspect, successor to Specma!
