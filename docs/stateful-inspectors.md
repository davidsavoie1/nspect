> **AI-generated documentation.** This page was initially written by an AI and may be revised manually. It is published as-is for transparency.

[← Documentation overview](https://github.com/davidsavoie1/nspect#documentation)

# Stateful inspectors

`inspector()` — also exported as `nspector()` — retains validation state between values. It is designed for forms and interactive editors: it incrementally revalidates changed fields and dependencies, publishes snapshots, controls which branches are active, and coordinates submission.

## Add validation to an existing form

Start with a working form that owns its draft state and update it through bindings or event handlers. Then, connect draft changes to `inspect()` so feedback stays current as the user edits. Pass your existing save function as the inspector's `submit` handler and route form submission through `inspector.submit(draft)`.

Use `latent: true` to start with feedback hidden and activate fields or branches as the user interacts with them. The first submission attempt activates the whole form, including untouched fields. As the user corrects the draft, subsequent inspections update the feedback.

Read each field's cursor to render its error nearby, mark it as required with `required`, or style it as invalid when `valid === false`. An explicit comparison with `false` keeps pending validation (`valid === null`) from looking like an error.

## Create and observe an inspector

```js
import { inspector } from "nspect";

const form = inspector({
  spec: {
    email: (value) => value.includes("@") || "must be an email",
  },
  required: { email: true },
});

const unsubscribe = form.subscribe((cursor) => {
  console.log(cursor.valid, cursor.errors);
});

await form.inspect({ email: "invalid" });
unsubscribe();
```

`subscribe()` immediately calls the subscriber with the current cursor and returns an unsubscribe function. `getSnapshot()` returns that published cursor. A cursor's identity remains stable until the next publication.

## Navigate cursors

A cursor is both an inspection and a function that creates a cursor at a nested path:

```js
const root = await form.inspect({ email: "invalid" });
const email = root("email");

email.valid; // false
email.reason; // "must be an email"
email.inspection; // shallow plain-object copy of the cursor inspection
```

Paths may be passed as dot-delimited strings, separate arguments, or arrays:

```js
root("profile.email");
root("profile", "email");
root(["profile", "email"]);
```

A cursor can read the value at an excluded path. If the path is missing, its value is `undefined`. Validation errors come only from fields that were inspected.

Pass numeric indices and non-string map keys as individual segments. Cursor paths split strings at dots, including strings passed inside arrays.

## Activation and latent validation

The initial cursor exposes presence rules from static `required` and `selection` branches. Rules that depend on the value are resolved when the inspector receives a value to inspect. Before then, `.required` is `false` for those branches. This applies in both activation modes.

With `latent: true`, validation starts inactive. Activate the whole tree or only the branches that should display feedback:

```js
const form = inspector({ latent: true, spec, required });
let cursor = await form.inspect(value);

cursor = await cursor("email").activate();
cursor = await cursor.activatePath(["profile", "name"], true);
cursor = await cursor("email").activate(false);
```

Branch activation is inherited by descendants while allowing per-field exceptions. `submit()` activates the complete inspector before validating.

## Submit valid values

```js
const form = inspector({
  spec,
  required,
  selection: { email: true, displayName: true },
  async submit(value, inspector) {
    return api.save(value);
  },
  onSubmitPrevented(cursor) {
    console.log(cursor.error);
  },
});

const saved = await form.submit(draft);
```

By default, `submit` receives the value projected through `selection`. Set `selectOnSubmit: false` to receive the original value. If validation fails, `submit` is not called, `onSubmitPrevented` is notified, and the result is `undefined`. Calling `submit()` without configuring a handler throws.

The root cursor exposes `submitting` during validation and while the submit handler is running. Additional calls to `submit()` during this time return `undefined` without validating or calling `onSubmitPrevented`. The flag clears when the attempt ends, including when the handler throws or rejects. Use `pending` to track asynchronous validation specifically.

On the core inspector, `submit()` uses the last value whose inspection completed, even if that inspection found errors. With no completed inspection, the fallback value is `undefined`. Pass `submit(value)` to inspect and submit a specific value.

`handleSubmit(event, value?)` calls `event.preventDefault()` and delegates to `submit`, using the same default value. It prevents the browser's default action even if a submission is already in progress.

The React, Svelte, and Vue form adapters accept `submit()` for the current draft and `submit(value)` for an explicit value. An explicit value leaves the adapter's draft unchanged. Their `handleSubmit(event, value?)` can be attached directly to a form and reads the current draft when the value is omitted.

## Svelte example: an order form with multiple line items

### Before adding validation

`OrderForm.svelte` starts as a regular Svelte form. It takes an order and a save function as props, maintains a local draft, and sends a snapshot on submit.

```svelte
<!-- OrderForm.svelte -->
<script>
  const { order, sendOrder } = $props();

  function createDraft(order) {
    return {
      ...order,
      delivery: { method: "pickup", address: "", ...order?.delivery },
      items: order?.items ?? [],
    };
  }

  let draft = $state(createDraft());

  $effect(() => {
    draft = createDraft($state.snapshot(order));
  });

  async function submitOrder(event) {
    event.preventDefault();
    await sendOrder($state.snapshot(draft));
  }
</script>

<form onsubmit={submitOrder}>
  <fieldset>
    <legend>Delivery</legend>
    <label>
      Delivery method
      <select bind:value={draft.delivery.method}>
        <option value="pickup">Pickup</option>
        <option value="shipping">Shipping</option>
      </select>
    </label>

    {#if draft.delivery.method === "shipping"}
      <label>
        Delivery address
        <input
          bind:value={draft.delivery.address}
        />
      </label>
    {/if}
  </fieldset>

  {#each draft.items as item, index}
    <fieldset>
      <legend>Item {index + 1}</legend>
      <p aria-live="polite">{item_.ownMessage}</p>

      <label>
        Product code
        <input
          bind:value={item.product}
        />
      </label>

      <label>
        Quantity
        <input
          type="number"
          bind:value={item.quantity}
        />
      </label>

    </fieldset>
  {/each}

  <button type="button" onclick={() => {
    draft.items = [...draft.items, { product: "", quantity: 1 }];
  }}>
    Add item
  </button>
  <button type="submit">Place order</button>
</form>
```

### Add an inspector

The parent supplies `spec` and `required`. These rules determine when an address is required, how individual fields are validated, and which combinations are valid for a whole line.

```svelte
<!-- OrderPage.svelte -->
<script>
  import { addReason, and, spread } from "nspect";
  import OrderForm from "./OrderForm.svelte";

  let { order, sendOrder } = $props();

  const nonEmptyString = (value) =>
    typeof value === "string" && value.trim().length > 0;
  const productCode = addReason(nonEmptyString, "is invalid");
  const deliveryAddress = addReason(nonEmptyString, "is invalid address");

  const integer = addReason(Number.isInteger, "must be a whole number");
  const positive = addReason(
    (value) => typeof value === "number" && value > 0,
    "must be greater than zero"
  );

  const notEmpty = (x) => x?.length > 0;
  const hasItems = addReason(notEmpty, "must have at least one item");

  const needsAddress = (_value, getFrom) => getFrom("../method") === "shipping";
  const addressSpec = (value, getFrom) =>
    !needsAddress(value, getFrom) || deliveryAddress(value);

  const notebookLimit = ({ product, quantity }) =>
    product !== "NOTEBOOK" ||
    !Number.isInteger(quantity) ||
    quantity <= 10 ||
    "is limited to 10 notebooks";

  const lineSpec = and(notebookLimit, {
    product: productCode,
    quantity: and(integer, positive),
  });

  const spec = {
    delivery: { address: addressSpec },
    items: and(hasItems, spread(lineSpec)),
  };

  const required = {
    delivery: { address: needsAddress },
    items: spread({ product: true, quantity: true }),
  };
</script>

<OrderForm {order} {spec} {required} {sendOrder} />
```

`addReason()` reuses the same string check for the product code and delivery address with field-specific feedback. The quantity combines two predicates so a fractional value and a non-positive integer get distinct messages.

The form inspects the draft as it changes and calls `orderForm.submit()` to validate before saving. Leaving an input activates that field, “Check this item” activates the line, and submitting activates the whole form. The cursor supplies required markers and errors for fields and collections.

```svelte
<!-- OrderForm.svelte -->
<script>
  import { useFormInspector } from "nspect/svelte";

  const { order, spec, required, sendOrder } = $props();

  function createDraft(order) {
    return {
      ...order,
      delivery: { method: "pickup", address: "", ...order?.delivery },
      items: order?.items ?? [],
    };
  }

  let draft = $state(createDraft());

  $effect(() => {
    draft = createDraft($state.snapshot(order));
  });

  const orderForm = useFormInspector(
    () => draft,
    () => ({ spec, required, latent: true, submit: sendOrder })
  );

  async function submitOrder(event) {
    event.preventDefault();
    await orderForm.submit();
  }
</script>

<form onsubmit={submitOrder} novalidate>
  <fieldset>
    <legend>Delivery</legend>
    <p aria-live="polite">{$orderForm("delivery").ownMessage}</p>
    <label>
      Delivery method
      <select bind:value={draft.delivery.method}>
        <option value="pickup">Pickup</option>
        <option value="shipping">Shipping</option>
      </select>
    </label>

    {#if draft.delivery.method === "shipping"}
      {const address_ = $derived($orderForm("delivery.address"))}
      {const { required } = address_}
      <label>
        Delivery address
        {#if required}<span aria-hidden="true">*</span>{/if}
        <input
          bind:value={draft.delivery.address}
          {required}
          aria-invalid={address_.valid === false}
          onblur={() => address_.activate()}
        />
      </label>
      <span>{address_.message}</span>
    {/if}
  </fieldset>

  {#each draft.items as item, index}
    {const item_ = $derived($orderForm("items", index))}
    <fieldset>
      <legend>Item {index + 1}</legend>
      <p aria-live="polite">{item_.ownMessage}</p>

      <label>
        Product code
        <input
          bind:value={item.product}
          onblur={() => item_("product").activate()}
        />
      </label>
      <span>{item_("product").reason}</span>

      <label>
        Quantity
        <input
          type="number"
          bind:value={item.quantity}
          onblur={() => item_("quantity").activate()}
        />
      </label>
      <span>{item_("quantity").reason}</span>

      <button type="button" onclick={() => item_.activate()}>
        Check this item
      </button>
    </fieldset>
  {/each}

  <button type="button" onclick={() => {
    draft.items = [...draft.items, { product: "", quantity: 1 }];
  }}>
    Add item
  </button>
  <p aria-live="polite">{$orderForm("items").ownMessage}</p>
  <p aria-live="polite">{$orderForm.ownMessage}</p>
  <button type="submit">Place order</button>
</form>
```

Svelte subscribes to the inspection cursor through `$orderForm`. Field cursors show individual errors, while `ownMessage` shows a failure attached to the order, a collection, or a line. For example, a notebook quantity of 11 passes the quantity field's positive-integer check and shows the notebook limit at the line level. The separate error slots let the parent add collection rules without changing how the form renders feedback.

For specs that return strings, render `reason` next to a labeled field and iterate over `messages` in an error summary. The summary includes the field paths. When there are no errors, Svelte renders the undefined `reason` as blank and the empty `messages` array yields no entries.

```svelte
<p>{$orderForm("delivery.address").reason}</p>

{#if $orderForm.messages.length}
  <ul>
    {#each $orderForm.messages as message}
      <li>{message}</li>
    {/each}
  </ul>
{/if}
```

If your predicates return structured reasons, format or translate each entry before rendering it.

## Debounced inspections

Set `debounce` to a delay in milliseconds, for example `inspector({ spec, debounce: 200 })`. The first `inspect(value)` starts immediately, as does the first call after a quiet period of that length. If more calls arrive within the delay, the inspector validates only their latest value once the calls stop for that delay. An isolated call runs a single inspection. Each call returns the currently published cursor immediately. Subscribe to receive the updated cursor. A validation already running can still publish until the scheduled inspection starts.

`submit()` validates immediately, using the explicit value if provided, then the scheduled value if there is one, then the last completed value. It clears any scheduled inspection. Activation and `reinspect()` act immediately on the last completed value and leave the timer in place. `reset()` clears the timer and resets the last completed value's inspection immediately.

## Async state and competing inspections

When an asynchronous inspection begins, subscribers receive a cursor with:

```js
cursor.valid === null;
cursor.pending === true;
```

It retains the previous errors and presence rules until the new inspection settles. If a newer inspection starts first, the older completion is returned to its caller with `expired: true` and is not published to subscribers. A rejected predicate settles as an invalid result with a reason and clears the pending state.

## Incremental validation and dependencies

Unchanged values reuse their previous validation result. A predicate that calls `getFrom(path)` records the related value as a dependency and is revalidated when that value changes. Array-based dependency paths and `getFrom(() => ...)` conservatively revalidate on every inspection because they cannot be serialized safely.

Call `reinspect()` to inspect the current value without using the previous value for change detection. The current activation and selection still apply.

## Other methods

| Method                         | Purpose                                                                                |
| ------------------------------ | -------------------------------------------------------------------------------------- |
| `inspect(value?)`              | Inspect a new value, or the current value when omitted.                                |
| `reinspect()`                  | Force inspection of the current value.                                                 |
| `reset()`                      | Restore initial activation and clear cached state before inspecting the current value. |
| `changed(initialValue, value)` | Compare values after applying `selection`.                                             |
| `activate(active?)`            | Activate or deactivate the root.                                                       |
| `activatePath(path, active?)`  | Activate or deactivate a branch.                                                       |
| `submit(value?)`               | Validate the given, scheduled, or last inspected value, then run the submit handler.    |
| `handleSubmit(event, value?)`  | Prevent the event's default action and delegate to `submit()`.                         |
| `getSnapshot()`                | Read the currently published cursor.                                                   |
| `subscribe(fn)`                | Observe published cursors.                                                             |
