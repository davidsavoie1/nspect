/* A boolean applies to the whole subtree. A branch adds keyed exceptions. */
export function isNodeActive(activation) {
  return typeof activation === "boolean"
    ? activation
    : (activation?.defaultActive ?? false);
}

export function childActivation(activation, key) {
  if (typeof activation === "boolean") return activation;
  return activation?.children.get(key) ?? isNodeActive(activation);
}

export function setActivation(activation, path, active) {
  if (path.length === 0) return active;

  const [key, ...rest] = path;
  const previousChild = childActivation(activation, key);
  const child = setActivation(previousChild, rest, active);
  if (child === previousChild) return activation;

  const defaultActive = isNodeActive(activation);
  const children = new Map(activation?.children);

  if (child === defaultActive) children.delete(key);
  else children.set(key, child);

  return children.size ? { defaultActive, children } : defaultActive;
}
