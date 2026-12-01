import { SPREAD, SPREAD_KEY } from "./constants.js";
import { get, getAllKeys, isColl } from "./util.js";

export function getSpread(coll) {
  if (!isColl(coll)) return undefined;
  return coll[SPREAD] || get(SPREAD_KEY, coll);
}

export function setSpread(spec, coll) {
  if (!spec) return coll;

  coll[SPREAD] = spec;
  return coll;
}

export function getNonSpreadKeys(...colls) {
  return getAllKeys(...colls).filter((key) => key !== SPREAD_KEY);
}
