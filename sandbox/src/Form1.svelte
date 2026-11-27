<script module>
  import { nspector } from "nspect-v2";
</script>

<script>
  const {
    data,
    ensure,
    required,
    selection,
    spec,
    //
    handlers = {},
  } = $props();

  const {
    onSubmit, // (values)
  } = $derived(handlers);

  let values = $state();

  $effect(() => (values = data));

  const _values = nspector();

  $effect(() => _values.reset({ value: data }));

  $effect(() => _values.set({ ensure, required, selection, spec }));

  $effect(() => _values.inspect(values));
</script>

<form
  onsubmit={(e) => {
    e.preventDefault();
    onSubmit(values);
  }}
>
  <label>
    Name
    <input bind:value={values.name} type="text" />
    {@render renderError($_values().name)}
  </label>

  {const _children = $derived($_values().children)}
  <div>
    {#each values.children as child, index (child._id)}
      {const _child = $derived(_children()[index])}

      <label>
        Title
        <input type="text" bind:value={child.title} />
        {@render renderError(_child().title)}
      </label>

      {@render renderErrors(_child)}
    {/each}

    {@render renderErrors(_children)}
  </div>

  <button type="submit">Submit</button>
</form>

{#snippet renderError(validation)}
  {const { error } = $derived(validation)}

  {#if error}
    <p>{error}</p>
  {/if}
{/snippet}

{#snippet renderErrors(validation)}
  {const { errors = [] } = $derived(validation)}

  {#if errors.length}
    <ul>
      {#each errors as error, index (index)}
        <li>{error}</li>
      {/each}
    </ul>
  {/if}
{/snippet}
