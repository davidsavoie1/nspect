<script module>
  import { clsBtn, clsBtnError, clsBtnPrimary } from "./classes";
  import { and, nspector, opt, spread } from "../../src";
  import { gt, string } from "./preds";
  import { twMerge } from "tailwind-merge";

  const VALUES = [
    { a: 1, b: 9, children: [{ x: "foo" }] },
    { a: 2, b: "8" },
    { a: 3, b: "7", children: [{ x: 42 }] },
    { a: 14, b: "6", children: [42, { x: 42, y: new Map() }] },
    { a: 4, b: 6, children: [43, { x: "bar" }] },
    { a: 5, b: "5", children: [{ x: "bar" }] },
    { a: 6, b: "4" },
    { a: 7, b: 3 },
    { a: 8, b: "2" },
  ];
</script>

<script>
  const isTHEAnswer = (x) => x === 42 || "n'est pas la réponse";

  const spec = {
    a: gt(5),
    b: string,
    children: and(
      [isTHEAnswer],
      (arr) => arr.length >= 2 || "doit avoir plus d'éléments",
      spread({ x: isTHEAnswer })
    ),
  };

  console.log(spec);

  const inspector = nspector({
    ensure: {
      children: spread(
        opt((v) => (v && typeof v === "object" ? { y: 1 } : undefined))
      ),
    },
    required: { children: 1 },
    spec,
    value: { a: 0, children: [] },
    onSubmitPrevented: (...args) => console.warn("Oups!", ...args),
    submit: console.log,
  });

  let index = $state(0);
  const value = $derived(VALUES[index]);

  $effect(() => void inspector.inspect(value));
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
      console.log(inspector.inspect().errors);
    }}
  >
    Inspect
  </button>

  <button
    class={twMerge(clsBtnPrimary, $inspector.invalid && clsBtnError)}
    type="button"
    onclick={() => inspector.submit(value)}
  >
    Soumettre
  </button>
</div>

<div class="flex gap-x-4">
  <div class="w-[30rem]">
    <div>a: {$inspector("a").reason}</div>
    <div>b: {$inspector("b").reason}</div>

    {const children_ = $derived($inspector("children"))}
    <div>children: {children_.reason}</div>

    {#each value.children as child, index (index)}
      {const child_ = $derived(children_(index))}
      <div>child[{index}]: {child_.reason}</div>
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
