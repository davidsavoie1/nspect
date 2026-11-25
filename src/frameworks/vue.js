import { onBeforeUnmount, onMounted, shallowReadonly, shallowRef } from "vue";

export function useInspector(inspector) {
  const cursor = shallowRef(inspector.getSnapshot());
  let unsubscribe;

  onMounted(() => {
    unsubscribe = inspector.subscribe((snapshot) => {
      cursor.value = snapshot;
    });
  });
  onBeforeUnmount(() => unsubscribe?.());

  return shallowReadonly(cursor);
}
