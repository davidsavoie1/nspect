> **AI-generated documentation.** This page was initially written by an AI and may be revised manually. It is published as-is for transparency.

[← Documentation overview](https://github.com/davidsavoie1/nspect#documentation)

# API reference

This page is a compact index. The thematic guides explain behavior and trade-offs in more detail.

## Inspection

### `inspect(options)` / `nspect(options)`

Inspect `options.value` with optional `spec`, `required`, `selection`, `messages`, and `stopEarly`. Returns an `Inspection` directly or as a promise when an asynchronous predicate is encountered.

### `inspectSync(options)`

Inspect synchronously. Throws if validation produces a thenable.

### `check(options)`

Return `true` when valid or the first failure message. May return a promise.

### `isValid(options)`

Return a boolean validity result. May return a promise.

### `conform(options)`

Return the original valid value. Throw or reject with an `Error` whose `details` property contains the first inspection error when invalid.

## Stateful inspection

### `inspector(options)` / `nspector(options)`

Create an incremental, subscribable inspector. Options include `spec`, `required`, `selection`, `messages`, `latent`, `selectOnSubmit`, `submit`, and `onSubmitPrevented`.

Its methods are `inspect`, `reinspect`, `reset`, `changed`, `activate`, `activatePath`, `submit`, `getSnapshot`, and `subscribe`. See [stateful inspectors](https://github.com/davidsavoie1/nspect/blob/main/docs/stateful-inspectors.md).

## Spec composition

### `and(...specs)`

Combine specs so every one must pass. Structured specs of the same collection type are recursively merged.

### `or(...specs)`

Combine predicates or structured specs so any one may pass.

### `flex(factory)`

Create a spec resolved synchronously from `(value, getFrom)`. Related helpers: `isFlex(spec)` and `unflex(spec, value, getFrom)`.

### `nilable(spec)`

Accept `null` and `undefined`; otherwise apply `spec`.

### `key(predicate)`

Validate a collection entry's key or index instead of its value.

### `getPred(spec)`

Return the predicate attached to a predicate or structured spec, or a falsy value when absent.

## Collection defaults

### `spread(rule, collection?)`

Mutate and return an object, array, or map with a fallback rule for entries without an explicit rule. Defaults to a new array when `collection` is omitted. Multiple calls combine fallback specs with `and()`.

### `getSpread(collection)`

Return a collection's fallback rule.

## Presence and selection

### `opt(rule?)`

Mutate and return a structured rule marked optional. Defaults to a new object.

### `isOpt(rule)`

Return whether the rule is optional. Falsy rules are optional.

### `ALLOW_EMPTY`, `ALLOW_NULL`, `DEFINED`

Presence symbols that respectively allow the empty string, allow `null`, or allow both while still rejecting `undefined`.

### `satisfiesRequired(options)`

Check a presence rule directly. Options are `required`, `value`, and an optional typed `path`.

### `autoSelect(context)`

Derive a selection from the resolved spec and presence rules in the node's
context. Pass the function as `selection: autoSelect` or place it
inside a selection tree. See [automatic selection](presence-and-selection.md#automatic-selection-with-autoselect).

### `select(selection, value, { spec, required }?)`

Project an object, array, or map through a selection tree. `undefined` and `true` select everything; other falsy roots select nothing.
Supply the optional rules when using `autoSelect` or a custom selection
function that depends on `spec` or `required`.

## Reasons and messages

Pass a `messages` map to `inspect`, `inspectSync`, `check`, `conform`, or `isValid` to override defaults for one call. Pass it to `inspector` to use the same overrides for that instance. Predicates can read the map through `context.messages`.

```js
check({
  value: {},
  required: { email: true },
  messages: { isRequired: "must be filled in" },
}); // "email must be filled in"
```

| Key          | When it supplies the reason                                                            |
| ------------ | -------------------------------------------------------------------------------------- |
| `isRequired` | A required value is missing.                                                           |
| `isInvalid`  | An anonymous predicate returns a falsy result or a generic invalid fallback is needed. |
| `failed`     | A predicate or flex resolver fails without a non-blank `reason` or `message`.          |

Explicit failure reasons and named predicates' default reasons retain priority. Missing or empty local entries fall back to the global messages.

### `addReason(predicate, reason)`

Adapt a unary truthy/falsy predicate, including an asynchronous one, into an NSpect predicate returning `true` or `reason`.

### `setReason(predicate, reason)`

Replace an NSpect predicate's failure reason. Only a result of exactly `true` passes through. The wrapper forwards all arguments, supports asynchronous predicates, and propagates thrown errors and rejections.

Both `addReason()` and `setReason()` throw a `TypeError` immediately if the predicate is not a function.

### `setMessages(messages?)`

Merge global overrides for `isInvalid`, `isRequired`, and `failed` into the default messages.

### `getMessages()`

Return a copy of the current global messages.

### `getMessage(key, messages?)`

Read a message from the supplied map, falling back to the global defaults.

## Framework entry points

### `nspect/react`

Exports `useInspector(inspector, getServerSnapshot?)`, backed by `useSyncExternalStore`.

`useFormInspector(draft, options)` manages an inspector for a React form and returns its methods, the current `cursor`, and a no-argument `submit()`.

### `nspect/vue`

Exports `useInspector(inspector)`, which returns a shallow readonly ref.

`useFormInspector(readDraft, readOptions)` manages an inspector for a Vue form and returns its methods, a shallow readonly `cursor` ref, and a no-argument `submit()`.

### `nspect/svelte`

`nspect/svelte` exports `useInspector(inspector)` to observe an existing instance as a readable cursor store. For Svelte 5 forms, `useFormInspector(readDraft, readOptions)` exposes the inspector methods and acts as a readable cursor store. Its `submit()` method takes no argument and reads the current draft. See [framework integrations](https://github.com/davidsavoie1/nspect/blob/main/docs/framework-integrations.md).

## Compatibility entry point

### `nspect/specma`

Exports the positional, legacy-compatible `validate`, `check`, `conform`, and `isValid` families, shared spec helpers, and compatibility utilities. See [Specma compatibility](https://github.com/davidsavoie1/nspect/blob/main/docs/specma-compatibility.md).

## TypeScript

The package ships declarations for every entry point. Important exported types include `Spec`, `Predicate`, `FlexSpec`, `PresenceRule`, `Selection`, `Inspection`, `InspectionError`, `Inspector`, `Cursor`, `GetFrom`, `Path`, `Projected`, and `MaybeAsync`.
