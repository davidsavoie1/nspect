> **AI-generated documentation.** This page was initially written by an AI and may be revised manually. It is published as-is for transparency.

[← Documentation overview](https://github.com/davidsavoie1/nspect#documentation)

# Inspection and error results

## `inspect()` and `inspectSync()`

`inspect(options)` returns an `Inspection`, or a promise of one if validation encounters an asynchronous predicate. `inspectSync(options)` returns the same shape but throws a `TypeError` if any nested validation requires a promise.

```js
const inspection = await inspect({
  spec,
  required,
  selection,
  value,
  stopEarly: false,
});
```

By default, `inspect()` collects all errors so you can show them together. Set `stopEarly: true` if one error is enough. For example, an invalid postal code can be reported while an address check is still running. NSpect checks that the address has the expected type before running either check. `check()` and `isValid()` already use this behavior.

Set `requiredMode` to override the global default for truthy scalar presence rules on a single call. See [default presence mode](presence-and-selection.md#default-presence-mode).

## Inspection fields

| Field                        | Meaning                                                                           |
| ---------------------------- | --------------------------------------------------------------------------------- |
| `valid` / `invalid`          | Whether the node and all descendants pass.                                        |
| `ownValid` / `ownInvalid`    | Whether the predicate attached to this node passes, excluding descendants.        |
| `error` / `errors`           | First error and all errors at this node or below.                                 |
| `ownError` / `ownErrors`     | Errors attached directly to this node.                                            |
| `reason` / `message`         | Raw reason and formatted message for the first error at or below the node.        |
| `ownReason` / `ownMessage`   | Raw reason and formatted message for the first error directly on the node.        |
| `reasons` / `messages`       | Raw reasons and formatted messages for all errors at or below the node.           |
| `ownReasons` / `ownMessages` | Raw reasons and formatted messages for all errors directly on the node.           |
| `result`                     | Raw result tree. Invalid leaves contain reasons. Excluded branches are `undefined`. |
| `value`                      | The inspected value.                                                              |
| `required`                   | Whether this node has a required presence rule.                                   |
| `requiredRule`               | Expanded presence rule or subtree for this node.                                 |
| `active`                     | Always `true` for a stateless inspection; meaningful on inspector cursors.        |

```js
const result = inspect({
  spec: {
    age: (value) => value >= 18 || "must be at least 18",
  },
  value: { age: 17 },
});

result.error;
// {
//   path: ["age"],
//   key: "age",
//   reason: "must be at least 18",
//   value: 17,
//   message: "age must be at least 18",
//   pathname: "age"
// }
```

The plural display properties always return arrays, including an empty array when no errors match. Each singular property returns the first entry of its corresponding array, or `undefined` when it is empty. A nullish entry is represented by `""`, and structured reasons and messages are preserved. The same properties are available on inspector cursors.

## Error fields

Every entry in `errors` contains:

- `path`: typed path segments from the root;
- `pathname`: a display path such as `profile.name` or `items[0]`;
- `key`: the field key or array index, when applicable;
- `reason`: the exact value returned by the predicate;
- `value`: the failing value, or the key for a key-validation failure;
- `message`: a display-oriented combination of pathname and reason;
- `keyValidation: true` when the failure came from `key()`.

Reasons are not limited to strings. When a reason is structured, `message` preserves that value instead of coercing it.

## Convenience results

```js
await isValid(options); // boolean
await check(options); // true or first display message
await conform(options); // original value or a thrown Error
```

An error thrown by `conform()` exposes the first inspection error as `error.details`.

## Validation failures versus execution failures

Return a reason when input is invalid. Throw or reject when the predicate could not perform validation:

```js
const spec = async (value) => {
  const response = await service.lookup(value); // a rejection is logged and becomes invalid
  return response.allowed || "is not allowed"; // validation failure
};
```

For a thrown or rejected value, NSpect uses the first non-blank string from `reason` or `message`, in that order, then falls back to the configurable `failed` message. It also logs the original value when `console.error` is available.

## Messages

The default message keys are `isInvalid` and `isRequired`.

```js
import { getMessage, getMessages, setMessages } from "nspect";

setMessages({
  isInvalid: "is not valid",
  isRequired: "is mandatory",
});
```

`setMessages()` updates global defaults. `getMessages()` returns a copy of the current defaults, and `getMessage(key, messages)` reads an override before falling back to the defaults.
