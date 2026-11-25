import { getSpread } from "./spreadHelpers.js";
import { entries, fromEntries, isColl, newColl } from "./util.js";

/**
 * Project a value recursively. An omitted selection keeps the whole value,
 * false excludes a branch, and an explicit key overrides the spread rule.
 */
export function select(selection, value) {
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
        select(explicitSelectionMap.get(key) || spreadSelection, val),
      ])
      .filter(([, val]) => val !== undefined),
    value
  );
}
