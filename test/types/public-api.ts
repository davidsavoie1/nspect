import {
  check,
  conform,
  inspectSync,
  inspector,
  isValid,
  type Cursor,
  type Messages,
  type Predicate,
} from "nspect";
import { useFormInspector as useReactForm } from "nspect/react";
import { useFormInspector as useSvelteForm } from "nspect/svelte";
import { useFormInspector as useVueForm } from "nspect/vue";
import { validateAsync, validatePred } from "nspect/specma";

const draft = { email: "ada@example.com" };
const messages: Messages = { isRequired: "is mandatory" };
const options = {
  messages,
  selectOnSubmit: false as const,
  submit: (value: typeof draft) => value.email,
};

const spec: Predicate<typeof draft> = (_value, _getFrom, context) =>
  context.messages?.isRequired ?? true;
const inspectionOptions = { value: draft, spec, messages };
inspectSync(inspectionOptions).value.email.toUpperCase();
check(inspectionOptions);
conform(inspectionOptions);
isValid(inspectionOptions);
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
const legacy = await validateAsync({ email: () => true }, draft, { messages });
legacy.value.email?.toUpperCase();
validatePred(spec, draft, undefined, { messages });

// @ts-expect-error Framework form submission reads its own draft.
svelte.submit(draft);
