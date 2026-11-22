<script module>
  import * as R from "ramda";
  import { derived, writable } from "svelte/store";
  import { clsBtn } from "./classes";
  import { and, nspect, opt, spread } from "../../src";
  import { gt, string } from "./preds";
  import { isColl } from "../../src/util";
  import { OWN } from "../../src/constants";

  const VALUES = [
    { a: 1, b: 9, children: [{ x: "foo" }] },
    { a: 2, b: "8" },
    { a: 3, b: "7", children: [{ x: 42 }] },
    { a: 4, b: 6, children: [42, { x: "bar" }] },
    { a: 5, b: "5", children: [{ x: "bar" }] },
    { a: 6, b: "4" },
    { a: 7, b: 3 },
    { a: 8, b: "2" },
  ];

  function nspector({
    ensure,
    required,
    selection,
    spec,
    stopEarly,
    value: originalValue,
  } = {}) {
    const valueStore = writable(originalValue);
    const inspection = derived(valueStore, ($valueStore) =>
      nspect({
        ensure,
        required,
        selection,
        spec,
        stopEarly,
        value: $valueStore,
      })
    );

    return {
      inspect: valueStore.set,

      subscribe(sub) {
        const unsubscribe = inspection.subscribe((state) => {
          function cursorCreator(...path) {
            function cursor(...subPath) {
              return cursorCreator(...path, ...subPath);
            }

            const res = R.path(["result", ...path], state);
            cursor.error = !isColl(res) ? res : res[OWN];
            return cursor;
          }

          sub(cursorCreator);
        });

        return unsubscribe;
      },
    };
  }
</script>

<script>
  const spec = {
    a: gt(5),
    b: string,
    children: and(
      (arr) => arr.length > 2 || "doit avoir plus d'éléments",
      spread({ x: (x) => x === 42 || "n'est pas la réponse" })
    ),
  };

  const inspector = nspector({
    ensure: { children: spread(opt({ y: 1 })) },
    required: { children: 1 },
    spec,
    value: { a: 0, children: [] },
  });

  let index = $state(0);
  const value = $derived(VALUES[index]);

  $effect(() => inspector.inspect(value));
</script>

<button
  class={clsBtn}
  type="button"
  onclick={() => {
    index++;
  }}
>
  Next value
</button>

<div class="flex gap-x-4">
  <div class="w-[30rem]">
    <div>a: {$inspector("a").error}</div>
    <div>b: {$inspector("b").error}</div>

    {const children_ = $derived($inspector("children"))}
    <div>children: {children_.error}</div>
    {#each value.children as child, index (index)}
      {const child_ = $derived(children_(index))}
      <div>child[index]: {child_.error}</div>
      <div>child[index].x: {child_("x").error}</div>
      <div>child[index].y: {child_("y").error}</div>
    {/each}
  </div>

  <pre><code>{JSON.stringify(value, null, 2)}</code></pre>
</div>
