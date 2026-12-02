import { effectScope, nextTick, ref } from "vue";
import { expect, it, vi } from "vitest";
import { useFormInspector } from "../src/frameworks/vue.js";

it("submits the latest draft while a draft inspection is queued", async () => {
  const scope = effectScope();
  const draft = ref({ text: "old" });
  const validation = Promise.withResolvers();
  const submit = vi.fn((value) => value);
  const event = { preventDefault: vi.fn() };
  const form = scope.run(() =>
    useFormInspector(
      () => draft.value,
      () => ({
        spec: (value) => (value.text === "new" ? validation.promise : true),
        selectOnSubmit: false,
        submit,
      })
    )
  );

  try {
    draft.value.text = "new";
    const submission = form.handleSubmit(event);
    expect(form.handleSubmit(event)).toBeUndefined();
    expect(event.preventDefault).toHaveBeenCalledTimes(2);

    await nextTick();
    validation.resolve(true);
    const submitted = await submission;
    expect(submitted).toEqual({ text: "new" });
    expect(submitted).not.toBe(draft.value);
    expect(submit).toHaveBeenCalledOnce();
  } finally {
    scope.stop();
  }
});
