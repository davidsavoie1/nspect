<script module>
  import * as R from "ramda";
  import { writable } from "svelte/store";
  import { clsBtn } from "./classes";

  const INSPECTIONS = [
    { a: 1, b: 9, children: { x: "foo" } },
    { a: 2, b: 8, children: { x: "foo" } },
    { a: 3, b: 7, children: { x: "bar" } },
    { a: 4, b: 6, children: { x: "bar" } },
    { a: 5, b: 5, children: { x: "bar" } },
    { a: 6, b: 4 },
    { a: 7, b: 3 },
    { a: 8, b: 2 },
  ];

  function nspector() {
    const inspection = writable({ a: 0, b: 10 });

    return {
      inspect: inspection.set,

      subscribe(sub) {
        const unsubscribe = inspection.subscribe((state) => {
          function cursorCreator(...path) {
            function cursor(...subPath) {
              return cursorCreator(...path, ...subPath);
            }

            cursor.error = R.path(path, state);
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
  let index = $state(0);
  const inspector = nspector();
</script>

<button
  class={clsBtn}
  type="button"
  onclick={() => {
    const next = INSPECTIONS[index];
    inspector.inspect(next);
    index++;
  }}
>
  Say hello!
</button>

<div>a: {$inspector("a").error}</div>
<div>b: {$inspector("b").error}</div>
<div>children.x: {$inspector("children")("x").error}</div>
{const children_ = $derived($inspector("children"))}
<div>children: {children_.error}</div>
<div>children.x: {children_("x").error}</div>
