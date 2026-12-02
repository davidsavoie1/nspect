import {
  ALLOW_EMPTY,
  STRICT,
  check,
  configure,
  conform,
  getConfiguration,
  inspectSync,
  inspector,
  isValid,
  satisfiesRequired,
  type Cursor,
  type ExpandedPresenceRule,
  type InspectOptions,
  type InspectorOptions,
  type Messages,
  type Predicate,
  type RequiredMode,
} from "nspect";
import { useFormInspector as useReactForm } from "nspect/react";
import { useFormInspector as useSvelteForm } from "nspect/svelte";
import { useFormInspector as useVueForm } from "nspect/vue";
import { validateAsync, validatePred } from "nspect/specma";

const draft = { email: "ada@example.com" };
const requiredMode: RequiredMode = getConfiguration({
  requiredMode: ALLOW_EMPTY,
}).requiredMode;
configure({ requiredMode: STRICT });
const messages: Messages = { isRequired: "is mandatory" };
const options = {
  messages,
  requiredMode,
  selectOnSubmit: false,
  submit: (value: typeof draft) => value.email,
} satisfies InspectorOptions<typeof draft, string>;

const spec: Predicate<typeof draft> = (_value, _getFrom, context) =>
  context.messages?.isRequired ?? true;
const inspectionOptions = {
  value: draft,
  spec,
  messages,
  required: { email: 1 },
  requiredMode,
} satisfies InspectOptions<typeof draft>;
const inspection = inspectSync(inspectionOptions);
inspection.value.email.toUpperCase();
const required: boolean = inspection.required;
const requiredRule: ExpandedPresenceRule = inspection.requiredRule;
check(inspectionOptions);
conform(inspectionOptions);
isValid(inspectionOptions);
satisfiesRequired({ ...inspectionOptions, selection: { email: true } });
const core: Cursor<typeof draft | undefined> = inspector(options).getSnapshot();
const fieldRequired: boolean = core("email").required;
const fieldRequiredRule: ExpandedPresenceRule = core("email").requiredRule;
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

const handleSubmit: (event: SubmitEvent) => unknown = svelte.handleSubmit;
handleSubmit(new SubmitEvent("submit"));
const coreHandled: string | undefined = await inspector(options).handleSubmit(
  new SubmitEvent("submit"),
  draft
);
const coreDefaultSubmit: string | undefined = await inspector(options).submit();
const coreDefaultHandled: string | undefined = await inspector(
  options
).handleSubmit(new SubmitEvent("submit"));
// @ts-expect-error The explicit value must match the inspector's value type.
inspector(options).handleSubmit(new SubmitEvent("submit"), { email: 42 });
const explicit: string | undefined = await svelte.submit(draft);
const handled: string | undefined = await svelte.handleSubmit(
  new SubmitEvent("submit"),
  draft
);
// @ts-expect-error The submitted value must match the draft type.
svelte.submit({ email: 42 });
