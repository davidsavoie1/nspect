# Changelog

## NEXT

- Publish `nspect` and `nspect/specma` as native ES modules with TypeScript declarations. The package no longer ships separate CommonJS bundles.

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
