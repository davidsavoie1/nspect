> **AI-generated documentation.** This page was initially written by an AI and may be revised manually. It is published as-is for transparency.

[← Documentation overview](https://github.com/davidsavoie1/nspect#documentation)

# Framework integrations

React, Vue, and Svelte expose the same two helpers. Use `useFormInspector` to connect a form's draft to validation, or `useInspector` to observe an existing inspector.

| Framework | `useFormInspector` cursor         | `useInspector(instance)` returns                       |
| --------- | --------------------------------- | ------------------------------------------------------ |
| React     | `form.cursor`                     | The current cursor                                     |
| Vue       | `form.cursor.value` in JavaScript | A shallow readonly cursor ref                          |
| Svelte 5  | `$form`                           | The same inspector instance, which is a readable store |

All three form helpers expose `activate`, `activatePath`, `changed`, `inspect`, `reinspect`, `reset`, `getSnapshot`, and `subscribe`. Their `submit()` method reads the current draft. A change to the inspector configuration recreates the inspector and resets activation according to `latent`.

## Svelte

In a Svelte 5 component, use `useFormInspector()` to connect an existing reactive draft to validation.

```js
import { useFormInspector } from "nspect/svelte";

const form = useFormInspector(
  () => draft,
  () => ({ spec, required, latent: true, submit: save })
);
```

Read the cursor as `$form` and call `form.submit()` to validate and submit the current draft. The helper takes snapshots for incremental inspection and submission. When the options getter is reevaluated, it creates a new inspector with the activation configured by `latent`. Keep options independent of the draft and use dynamic rules for conditions based on its values. See the [order form example](https://github.com/davidsavoie1/nspect/blob/main/docs/stateful-inspectors.md#svelte-example-an-order-form-with-multiple-line-items).

### Direct store compatibility

To observe an existing inspector, call `useInspector(instance)` from `nspect/svelte` and read it with Svelte's `$` syntax. The helper returns the same instance with all its methods. Its `subscribe(run)` invokes `run` immediately and returns an unsubscribe function.

```svelte
<script>
  import { inspector } from "nspect";
  import { useInspector } from "nspect/svelte";

  const instance = inspector({
    latent: true,
    required: { email: true },
    spec: {
      email: (value) => value?.includes("@") || "must be an email",
    },
    submit: async (value) => api.save(value),
  });
  const form = useInspector(instance);

  let value = { email: "" };

  $: form.inspect({ ...value });
</script>

<input bind:value={value.email} on:blur={() => $form("email").activate()} />

{#if $form("email").invalid}
  <p>{$form("email").message}</p>
{/if}

<button disabled={$form.pending} on:click={() => form.submit(value)}>
  Save
</button>
```

Because `form` is a stable store object, Svelte automatically unsubscribes when the component is destroyed. The same compatibility works with Svelte's `derived()` and other store utilities.

> The example uses Svelte's legacy `$:` and `on:` syntax for broad compatibility. The store contract is the same in runes-based components.

## React

Use `useFormInspector(draft, options)` when a React component owns the draft. Update the draft immutably and memoize the options so the inspector keeps its activation and validation state across renders.

```jsx
import { useMemo } from "react";
import { useFormInspector } from "nspect/react";

const options = useMemo(
  () => ({ spec, required, latent: true, submit: save }),
  [spec, required, save]
);
const { cursor, submit } = useFormInspector(draft, options);
```

Read field feedback from `cursor` and call `submit()` to submit the current draft.

Install React separately and import the hook from `nspect/react`:

```jsx
import { useMemo } from "react";
import { inspector } from "nspect";
import { useInspector } from "nspect/react";

export function Form() {
  const form = useMemo(() => inspector({ spec, required, submit: save }), []);
  const cursor = useInspector(form);

  return <p>{cursor("email").message}</p>;
}
```

`useInspector(inspector, getServerSnapshot?)` uses React's `useSyncExternalStore`. Create the inspector outside render or memoize it so re-renders do not discard its state. For server rendering, the optional snapshot function must return a hydration-compatible cursor.

The React entry point includes a `"use client"` directive and supports React 18 and 19.

## Vue

Use `useFormInspector()` in `<script setup>` to follow nested changes to a reactive draft. The options getter allows the inspector to be recreated when its configuration changes.

```js
import { useFormInspector } from "nspect/vue";

const { cursor, submit } = useFormInspector(
  () => draft.value,
  () => ({
    spec: props.spec,
    required: props.required,
    latent: true,
    submit: save,
  })
);
```

Use `cursor.value` in JavaScript or `cursor` in the template. Call `submit()` to submit the current draft.

Import the composable from `nspect/vue`:

```vue
<script setup>
import { inspector } from "nspect";
import { useInspector } from "nspect/vue";

const form = inspector({ spec, required, submit: save });
const cursor = useInspector(form);
</script>

<template>
  <p>{{ cursor("email").message }}</p>
</template>
```

The composable returns a shallow readonly ref, subscribes when the component mounts, and unsubscribes before it unmounts. Vue unwraps refs in templates; in JavaScript, use `cursor.value`.

## Keep value ownership explicit

Your framework owns the form input state. `useFormInspector` follows the draft and submits its current value. If you create the inspector yourself, call `instance.inspect(value)` on edits and `instance.submit(value)` on submit. In React and Vue, keep calling those methods on `instance` when you use `useInspector(instance)` to read the cursor.
