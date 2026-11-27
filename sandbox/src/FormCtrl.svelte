<script module>
  import { and, spread } from "../../src";
  import Form1 from "./Form1.svelte";
  import Form2 from "./Form2.svelte";
</script>

<script>
  import { numberBetween, string, stringOrNumber } from "./preds";

  const data = {
    name: "Foo",
    age: 42,
    children: [{ _id: "a", title: "A" }],
    parent: { caption: "Oups" },
  };

  const spec = {
    name: string,
    age: numberBetween(0, 100),
    children: and(
      spread({ _id: stringOrNumber, title: string }),
      (arr) => arr.length < 3 || "number must not exceed 3"
    ),
    parent: { caption: and(string, (x) => !x?.toUpperCase().startsWith("O")) },
  };

  const required = { name: 1 };

  const ensure = undefined;

  const selection = {
    name: 1,
    children: spread({ title: 1 }),
  };
</script>

<Form1 {data} {ensure} {required} {selection} {spec} />
<Form2 {data} {ensure} {required} {selection} {spec} />
