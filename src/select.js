import { getNonSpreadKeys, getSpread } from "./spreadHelpers.js";
import { unflex } from "./flex.js";
import { expandRequired } from "./required.js";
import { getRequiredMode } from "./configure.js";
import {
  assertSync,
  entries,
  fromEntries,
  get,
  getFromValue,
  has,
  isColl,
  isFunc,
  keys,
  newColl,
} from "./util.js";
import { SPREAD_KEY } from "./constants.js";
import { getFirstCollType } from "./inspectionHelpers.js";

/* Use as `selection: autoSelect` to derive a selection from the resolved
 * `required` and `spec` rules. */
export function autoSelect({ spec, required, value }) {
  const collType = getFirstCollType({ required, spec, value });
  if (!collType) return true;

  const fallback = getSpread(spec);
  const specRules = new Map(entries(spec));
  const requiredRules = new Map(entries(required));
  const candidateKeys = getNonSpreadKeys(
    specRules,
    requiredRules,
    fallback && value
  );

  const rules = [];

  for (const key of candidateKeys) {
    const presence = requiredRules.get(key);
    const rule =
      presence === undefined ? (specRules.get(key) ?? fallback) : presence;
    if (rule !== undefined) rules.push([key, rule ? deriveChild : false]);
  }

  return rules.length || fallback ? fromEntries(rules, collType) : true;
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
    ([key, rule]) => key !== SPREAD_KEY && hasDynamicSelection(rule)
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

    const specFallback = getSpread(resolvedSpec);
    const allKeys = getNonSpreadKeys(
      resolvedSpec,
      nodeRequired,
      rule,
      nodeValue
    );

    for (const key of allKeys) {
      const child = visit({
        nodeRequired: get(key, nodeRequired),
        nodeSpec: get(key, resolvedSpec) ?? specFallback,
        nodeValue: get(key, nodeValue),
        path: [...path, key],
        rule: getSubSelection(key, rule),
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
  {
    spec = undefined,
    required = undefined,
    requiredMode: reqModeArg = undefined,
  } = {}
) {
  if (hasDynamicSelection(selection)) {
    const requiredMode = getRequiredMode(reqModeArg);
    return resolveSelection({
      required: expandRequired(required, { requiredMode, value }),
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

  if (!keys(selection).length && !getSpread(selection)) return newColl(value);

  return fromEntries(
    entries(value).reduce((acc, [key, val]) => {
      const subSelection = getSubSelection(key, selection);

      if (!subSelection) return acc;

      const subValue = selectStatic(subSelection, val);
      if (subValue === undefined) return acc;

      return [...acc, [key, subValue]];
    }, []),
    value
  );
}

export function getSubSelection(key, selection) {
  if (!selection) return false;
  if (!isColl(selection)) return true;
  if (has(key, selection)) return get(key, selection) ?? false;
  return getSpread(selection) ?? false;
}
