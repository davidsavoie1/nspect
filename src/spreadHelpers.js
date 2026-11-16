import { SPREAD } from "./constants.js";
import { get, isColl } from "./util.js";

export function getSpread(coll) {
  if (!isColl(coll)) return undefined;
  return coll[SPREAD] || get("...", coll);
}

export function setSpread(spec, coll) {
  if (!spec) return coll;

  coll[SPREAD] = spec;
  return coll;
}
