<script module>
</script>

<script>
  import {
    DEFINED,
    ALLOW_EMPTY,
    nspect,
    ALLOW_NULL,
    satisfiesRequired,
    opt,
    spread,
  } from "../../src";

  const required = {
    name: ALLOW_EMPTY,
    // foo: (v, getFrom) => {
    //   /* Foo is required when bar is present */
    //   return !!getFrom("../bar") && ALLOW_EMPTY;
    // },
    bar: spread(ALLOW_EMPTY, []),
  };

  const value = {
    name: "Foo",
    bar: [undefined, null, ""],
    foo: null,
  };

  // const res = nspect({ required, value });

  // $inspect(res.result);

  console.log(
    satisfiesRequired({
      path: ["bar", 0],
      required,
      value,
    })
  );
</script>
