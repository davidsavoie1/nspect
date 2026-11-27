import { inspectSync, inspector, type Cursor } from "nspect";
import { useFormInspector as useReactForm } from "nspect/react";
import { useFormInspector as useSvelteForm } from "nspect/svelte";
import { useFormInspector as useVueForm } from "nspect/vue";
import { validateAsync } from "nspect/specma";

const draft = { email: "ada@example.com" };
const options = {
  selectOnSubmit: false as const,
  submit: (value: typeof draft) => value.email,
};

inspectSync({ value: draft }).value.email.toUpperCase();
const core: Cursor<typeof draft | undefined> = inspector(options).getSnapshot();
const react: typeof core = useReactForm(draft, options).cursor;
const vue: typeof core = useVueForm(
  () => draft,
  () => options
).cursor.value;
const svelte = useSvelteForm(
  () => draft,
  () => options
);
svelte.subscribe((cursor: typeof core) => cursor.value?.email.toUpperCase());

const submitted: string | undefined = await svelte.submit();
const legacy = await validateAsync({ email: () => true }, draft);
legacy.value.email?.toUpperCase();

// @ts-expect-error Framework form submission reads its own draft.
svelte.submit(draft);
