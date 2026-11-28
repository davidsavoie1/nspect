import { getSpread } from "./spreadHelpers.js";
import { unflex } from "./flex.js";
import { expandRequired } from "./required.js";
import {
  assertSync,
  entries,
  fromEntries,
  get,
  getFromValue,
  isColl,
  isFunc,
  keys,
  newColl,
  typeOf,
} from "./util.js";

/* Use as `selection: autoSelect` to derive a selection from the resolved
 * `required` and `spec` rules. */
export function autoSelect({ spec, required, value }) {
  if (isColl(required) && typeOf(spec) !== typeOf(required)) spec = undefined;
  const shape = [spec, required].find(isColl);
  if (!shape) return true;

  const fallback = getSpread(spec);
  const specRules = new Map(entries(spec));
  const requiredRules = new Map(entries(required));
  const candidates = new Set([...specRules.keys(), ...requiredRules.keys()]);
  if (fallback) for (const key of keys(value)) candidates.add(key);
  candidates.delete("...");

  const rules = [];
  for (const key of candidates) {
    const presence = requiredRules.get(key);
    const rule =
      presence === undefined ? (specRules.get(key) ?? fallback) : presence;
    if (rule !== undefined) rules.push([key, rule ? deriveChild : false]);
  }
  return rules.length || fallback ? fromEntries(rules, shape) : true;
}

function deriveChild(context) {
  const { required, spec } = context;
  if (!(required === undefined ? spec : required)) return false;
  /* Match Specma's merge: a scalar presence rule replaces the spec shape. */
  if (required !== undefined && !isColl(required)) return true;
  return autoSelect(context);
}

/* Check if any part of selection is dynamic */
export function hasDynamicSelection(selection) {
  if (isFunc(selection)) return true;
  if (!isColl(selection)) return false;

  if (hasDynamicSelection(getSpread(selection))) return true;

  return entries(selection).some(
    ([key, rule]) => key !== "..." && hasDynamicSelection(rule)
  );
}

/* Build a projection and retain the resolved rules for the validation pass.
 * Static subtrees can use the ordinary projection and inspection paths. */
export function resolveSelection({ required, selection, spec, value }) {
  return visit({
    nodeRequired: required,
    nodeSpec: spec,
    nodeValue: value,
    path: [],
    rule: selection,
  });

  function visit({ nodeRequired, nodeSpec, nodeValue, path, rule }) {
    if (!hasDynamicSelection(rule)) {
      return { selection: rule, value: selectStatic(rule, nodeValue) };
    }

    function getFrom(relPathOrFn) {
      if (isFunc(relPathOrFn)) return relPathOrFn();
      return getFromValue(relPathOrFn, path, value);
    }

    /* Selectors see the resolved local spec and can read the original input. */
    const resolvedSpec = unflex(nodeSpec, nodeValue, getFrom);
    const context = {
      spec: resolvedSpec,
      required: nodeRequired,
      value: nodeValue,
      getFrom,
      key: path.at(-1),
      path,
      rootValue: value,
    };

    /* A selector can return another selector. Detect cycles at this node
     * so the same selector can still be reused on descendants. */
    const seen = new Set();

    while (isFunc(rule)) {
      if (seen.has(rule)) throw new TypeError("Circular selection rule");
      seen.add(rule);

      rule = assertSync(
        rule(context),
        "A selection rule must resolve synchronously"
      );
    }

    if (rule === undefined) rule = true;

    const plan = {
      children: new Map(),
      selection: rule,
      spec: resolvedSpec,
    };

    if (!isColl(rule) || !isColl(nodeValue)) {
      return {
        ...plan,
        value: selectStatic(rule, nodeValue),
      };
    }

    const explicit = new Map(entries(rule));
    const fallback = getSpread(rule);
    const specFallback = getSpread(resolvedSpec);
    const allKeys = new Set([
      ...keys(resolvedSpec),
      ...keys(nodeRequired),
      ...explicit.keys(),
      ...keys(nodeValue),
    ]);

    allKeys.delete("...");

    for (const key of allKeys) {
      const child = visit({
        nodeRequired: get(key, nodeRequired),
        nodeSpec: get(key, resolvedSpec) ?? specFallback,
        nodeValue: get(key, nodeValue),
        path: [...path, key],
        rule: explicit.get(key) ?? fallback ?? false,
      });
      plan.children.set(key, child);
    }

    const projected = entries(nodeValue)
      .map(([key]) => [key, plan.children.get(key)?.value])
      .filter(([, childValue]) => childValue !== undefined);

    return {
      ...plan,
      value: fromEntries(projected, nodeValue),
    };
  }
}

/**
 * Project a value recursively. An omitted selection keeps the whole value,
 * false excludes a branch, and an explicit key overrides the spread rule.
 */
export function select(
  selection,
  value,
  { spec = undefined, required = undefined } = {}
) {
  if (hasDynamicSelection(selection)) {
    return resolveSelection({
      required: expandRequired(required, value),
      selection,
      spec,
      value,
    }).value;
  }
  return selectStatic(selection, value);
}

function selectStatic(selection, value) {
  if (selection === undefined || selection === true) return value;
  if (!selection) return undefined;
  if (!(isColl(selection) && isColl(value))) return value;

  const explicitSelectionMap = new Map(
    entries(selection).filter(([k]) => k !== "...")
  );
  const spreadSelection = getSpread(selection);

  if (!spreadSelection && explicitSelectionMap.size <= 0) return newColl(value);

  return fromEntries(
    entries(value)
      .filter(([key]) =>
        explicitSelectionMap.has(key)
          ? explicitSelectionMap.get(key)
          : !!spreadSelection
      )
      .map(([key, val]) => [
        key,
        selectStatic(explicitSelectionMap.get(key) || spreadSelection, val),
      ])
      .filter(([, val]) => val !== undefined),
    value
  );
}
