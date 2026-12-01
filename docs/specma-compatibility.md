> **AI-generated documentation.** This page was initially written by an AI and may be revised manually. It is published as-is for transparency.

[← Documentation overview](https://github.com/davidsavoie1/nspect#documentation)

# Specma compatibility adapter

The `nspect/specma` entry point provides the legacy Specma call signatures and result shapes on top of NSpect. It is intended to make incremental migrations possible; new code should generally use the main `nspect` API.

```js
import {
  check,
  conform,
  isValid,
  validate,
  validateAsync,
} from "nspect/specma";
```

## Legacy validation signature

```js
const state = validate(spec, value, {
  required,
  selection,
  messages,
});
```

Unlike the main API's single options object, adapter functions accept `spec`, `value`, `options`, and an optional callback as positional arguments.

Set `options.messages` to override default reasons for this validation, including required-field failures and predicate fallbacks. `validatePred(predicate, value, getFrom, options)` also accepts `options.messages` and passes it to the predicate context.

A synchronous result contains `valid`, the projected `value`, and a resolved `promise`. An asynchronous validation immediately returns `{ valid: null, value, promise }`; the promise settles to the final result.

```js
const result = await validateAsync(spec, value, options);

if (!result.valid) {
  console.log(result.reason);
  console.log(result.failedPath);
  console.log(result.failedValue);
}
```

When supplied, the callback receives the immediate state and is notified again when asynchronous validation settles.

## Convenience functions

The adapter provides the following convenience functions and their `Async` counterparts:

| Maybe synchronous | Promise-returning | Result                                    |
| ----------------- | ----------------- | ----------------------------------------- |
| `validate`        | `validateAsync`   | Legacy validation state/result.           |
| `check`           | `checkAsync`      | `true` or a formatted failure string.     |
| `conform`         | `conformAsync`    | Projected value or thrown/rejected error. |
| `isValid`         | `isValidAsync`    | Boolean.                                  |

`validatePred()` returns Specma's `{ valid, reason?, promise? }` predicate state.

`validateAsync()`, `conformAsync()`, and `isValidAsync()` can still throw before returning a promise if their underlying call throws synchronously. Use `try`/`catch` around the call and its `await` to handle either case.

## Important semantic differences preserved by the adapter

The adapter intentionally keeps several Specma conventions instead of exposing the main API's behavior directly:

- scalar and empty selections pass values through;
- a truthy scalar `selection` derives a selection from `spec` and `required`;
- legacy required fields consider `null` and `undefined` missing;
- validation reports a single `failedPath` and `failedValue`;
- formatted nested failures quote their dot-delimited path.

Predicate execution and combinators use NSpect's engine. If a predicate throws or rejects, the validation fails. NSpect uses a non-blank string from `error.reason` first to preserve legacy messages, then tries `error.message` and the configurable `failed` message.

## Migrating presence flags

When migrating truthy and falsy presence flags to the main API, set `configure({ requiredMode: ALLOW_EMPTY })` to keep empty strings present while requiring a value other than `null` or `undefined` for truthy flags. Import both names from `nspect` and apply the configuration before creating inspectors. See [default presence mode](presence-and-selection.md#default-presence-mode).

## Shared helpers

The adapter re-exports `and`, `or`, `key`, `spread`, `getSpread`, `getPred`, `opt`, `isOpt`, `getMessage`, and `setMessages`. It also exposes a `util` compatibility object for older integrations. Treat `util` as migration support rather than the preferred public model for new code.

For the modern API, start with [getting started](https://github.com/davidsavoie1/nspect/blob/main/docs/getting-started.md).
