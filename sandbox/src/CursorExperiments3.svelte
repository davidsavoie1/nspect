<script module>
  import { clsBtn, clsBtnBase, clsBtnError, clsBtnPrimary } from "./classes";
  import { and, addReason, nspector, opt, spread } from "../../src";
  import { gt, number, string } from "./preds";
  import { twMerge } from "tailwind-merge";

  const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

  const VALUES = [
    // { numbers: [1, "2", 3] },
    // { numbers: [1, 3, "2"] },
    { a: 1, b: 9, children: [{ x: "foo" }] },
    { a: 2, b: "8" },
    { a: 3, b: "8", children: [{ x: 42 }] },
    { a: 14, b: "8", children: [42, { x: 42, y: new Map() }] },
    { a: 4, b: 6, children: [43, { x: "bar" }] },
    { a: 5, b: 6, children: [{ x: "bar" }] },
    { a: 6, b: "4" },
    { a: 7, b: 3 },
    { a: 8, b: "2" },
  ];
</script>

<script>
  const isTHEAnswer = addReason((x) => x === 42, "n'est pas la réponse!!");

  const spec = {
    a: gt(5),
    b: (v) => sleep(1000).then(string(v)),
    children: and(
      [isTHEAnswer],
      (arr) => arr.length >= 2 || "doit avoir plus d'éléments",
      spread({ x: isTHEAnswer })
    ),
    numbers: spread(number),
  };

  const inspector = nspector({
    latent: false,
    required: { children: 1 },
    spec,
    value: { a: 0, children: [] },
    onSubmitPrevented: (...args) => console.warn("Oups!", ...args),
    submit: console.log,
  });

  let index = $state(0);
  const value = $derived(VALUES[index]);

  $effect(() => void inspector.inspect(value));

  $inspect($inspector("children").required);
</script>

<div class="p-4">
  <button
    class={clsBtn}
    type="button"
    onclick={() => {
      index = (index + 1) % VALUES.length;
    }}
  >
    Index {index}. NEXT!
  </button>

  <button
    class={clsBtn}
    type="button"
    onclick={() => {
      console.log(inspector.inspect().inspection);
    }}
  >
    Log
  </button>

  <button
    class={twMerge(clsBtnPrimary, $inspector.invalid && clsBtnError)}
    type="button"
    onclick={() => inspector.submit(value)}
  >
    Soumettre
  </button>

  {#if $inspector.pending}
    <span>Inspecting...</span>
  {/if}
</div>

<div class="flex gap-x-4">
  <div class="w-[30rem]">
    <div>a: {$inspector("a").reason}</div>
    <div>b: {$inspector("b").reason}</div>

    {const children_ = $derived($inspector("children"))}
    <div>
      <button
        class={twMerge(clsBtnBase, children_.active && "text-green-700")}
        title="Activer/Désactiver"
        onclick={() => {
          children_.activate(!children_.active);
        }}>children</button
      >: {children_.reason}
    </div>

    {#each value.children as child, index (index)}
      {const child_ = $derived(children_(index))}
      <div>
        <button
          class={twMerge(clsBtnBase, child_.active && "text-green-700")}
          title="Activer/Désactiver"
          onclick={() => {
            child_.activate(!child_.active);
          }}>child[{index}]</button
        >: {child_.reason}
      </div>
      <div>child[{index}].x: {child_("x").reason}</div>
      <div>child[{index}].y: {child_("y").reason}</div>
    {/each}

    <div class="rounded border p-1 mt-4">
      <ul>
        {#each $inspector.errors as error (error)}
          <li>{error.message}</li>
        {/each}
      </ul>
    </div>
  </div>

  <pre><code>{JSON.stringify(value, null, 2)}</code></pre>
</div>
