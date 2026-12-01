import { OWN } from "./constants.js";
import { typeOf } from "./typeOf.js";

export { typeOf } from "./typeOf.js";

export const NOOP = () => {};

const isType = (type) => (x) => typeOf(x) === type;

export const isArr = isType("array");
export const isColl = (x) => ["array", "map", "object"].includes(typeOf(x));
export const isFunc = (x) => typeof x === "function";
export const isNil = (x) => [null, undefined].includes(x);
export const isNum = isType("number");
/** @template T @param {T | PromiseLike<T>} x @returns {x is PromiseLike<T>} */
export const isPromise = (x) =>
  x && isFunc(/** @type {PromiseLike<T>} */ (x).then);
export const isSpec = (x) => isFunc(x) || isColl(x);

export function assertSync(value, message) {
  if (!isPromise(value)) return value;

  /* Observe a forbidden promise so a rejection does not surface separately
   * from the synchronous contract error. */
  Promise.resolve(value).catch(NOOP);
  throw new TypeError(message);
}
export const isString = isType("string");

/* Given a map of implementations keyed from the return values of `typeOf`
 * and a `posOfColl` argument indicating at which argument position
 * a collection is given, return a function that will pass its arguments
 * to the proposer implementation based on the collection type.
 * A string type can be given instead of a collection. */
export const polymorph =
  (implementations, posOfColl = 1) =>
  (...args) => {
    const collOrType = args[posOfColl - 1];
    const type =
      typeOf(collOrType) === "string" ? collOrType : typeOf(collOrType);

    const fn = implementations[type] || implementations["_"];
    if (!fn) throw new TypeError(`Not implemented for type '${type}'`);
    return fn(...args);
  };

export const entries = polymorph({
  /* map would preserve holes in the list of pairs. flatMap skips them
   * while keeping the original index in each pair. */
  array: (arr) => arr.flatMap((value, index) => [[index, value]]),
  map: (map) => Array.from(map.entries()),
  object: (obj) => Object.entries(obj),
  _: () => [],
});

export const fromMap = polymorph(
  {
    array: (map) => {
      const indices = Array.from(map.keys()).filter(isNum);
      const maxIndex = Math.max(...indices);
      return Array.from({ length: maxIndex + 1 }, (_, i) => map.get(i));
    },
    map: (map) => new Map(map),
    object: (map) =>
      Object.fromEntries(
        Array.from(map.entries()).filter(([key]) => key !== undefined)
      ),
  },
  2
);

export const fromEntries = (arr, coll) => {
  return fromMap(new Map(arr), coll);
};

export const newColl = polymorph(
  {
    array: () => [],
    map: () => new Map(),
    object: () => ({}),
  },
  1
);

export const collFromKey = (key) => {
  return typeof key === "string" ? {} : typeof key === "number" ? [] : null;
};

export const get = polymorph(
  {
    array: (index, arr) => arr[index],
    map: (key, map) => map.get(key),
    object: (key, obj) => obj[key],
    _: () => undefined,
  },
  2
);

export const set = polymorph(
  {
    array: (key, value, arr) => {
      const copy = Object.assign(new Array(arr.length), arr);
      return setInPlace(key, value, copy);
    },
    map: (key, value, map) => new Map(map).set(key, value),
    object: (key, value, obj) => ({ ...obj, [key]: value }),
  },
  3
);

export const setInPlace = polymorph(
  {
    map: (key, value, map) => map.set(key, value),
    _: (key, value, x) => {
      x[key] = value;
      return x;
    },
  },
  3
);

export function getPath(path = [], value) {
  return path.reduce((parent, key) => get(key, parent), value);
}

/* Set a value at specified array path on collection
 * by recursively setting the necessary children sub collections
 * and updating exising ones. */
export function setPath(path, x, coll) {
  const [key, ...restPath] = path;

  const child = get(key, coll) || collFromKey(key);

  if (restPath.length <= 0) return set(key, x, coll);

  if (!isColl(child)) return coll;

  const updatedChild = setPath(restPath, x, child);
  return set(key, updatedChild, coll);
}

export const keys = polymorph({
  array: (arr) => arr.map((v, i) => i),
  map: (map) => Array.from(map.keys()),
  object: (obj) => Object.keys(obj),
  _: () => [],
});

export const has = polymorph({
  map: (key, map) => map.has(key),
  _: (key, coll) => keys(coll).includes(key),
});

export function mergePaths(...paths) {
  const path = paths
    .reduce((acc, path) => {
      if (path === undefined) return acc;
      if (isArr(path)) return [...acc, ...path];
      return [...acc, path];
    }, [])
    .filter((key) => key !== undefined);
  return path.length > 0 ? path : undefined;
}

export function mapColl(fn, coll) {
  const targetColl = isArr(coll) ? new Array(coll.length) : newColl(coll);

  for (const [k, v] of entries(coll)) {
    setInPlace(k, fn(v, k, coll), targetColl);
  }

  for (const symbol of Object.getOwnPropertySymbols(coll)) {
    targetColl[symbol] = coll[symbol];
  }

  return targetColl;
}

export function asKey(key) {
  if (!isColl(key)) return key;
  return JSON.stringify(key);
}

/* Given a value and a current path, return the sub value
 * at a path relative to current one. */
export function getFromValue(relPath, currPath = [], value) {
  const isPathArray = isArr(relPath);
  const moves = isPathArray ? relPath : relPath.split("/");

  const newPath = moves.reduce((acc, move) => {
    if (move === "." || (!isPathArray && move === "")) return acc;

    if (move === "..") return acc.slice(0, -1);

    return [...acc, isPathArray ? move : parsePathKey(move)];
  }, currPath);
  return getPath(newPath, value);
}

function parsePathKey(segment) {
  const number = Number(segment);

  return Number.isFinite(number) && String(number) === segment
    ? number
    : segment;
}

export function getOwn(value) {
  return value && value[OWN];
}

export function getAllKeys(...colls) {
  return Array.from(new Set(colls.flatMap(keys)));
}

export function swallowPromiseErrors(maybePromise) {
  if (isPromise(maybePromise)) {
    Promise.resolve(maybePromise).catch(NOOP);
  }
}

/**
 * Apply a function to a plain value or chain it to a thenable.
 * The function is called synchronously when the value is synchronous.
 * Its second argument indicates whether the value had to be resolved.
 *
 * @template T, R
 * @param {T | PromiseLike<T>} maybePromise
 * @param {(value: T, isAsync: boolean) => R | PromiseLike<R>} fn
 * @returns {R | PromiseLike<R>}
 */
export function then(maybePromise, fn) {
  if (isPromise(maybePromise))
    return maybePromise.then((value) => fn(value, true));

  return fn(maybePromise, false);
}

/**
 * Apply a function to an array of plain values and/or thenables.
 * If at least one value is thenable, resolve them all with `Promise.all`
 * before calling the function; otherwise, call it synchronously with the
 * original array. Input order is preserved in both cases. The function's
 * second argument indicates whether any value had to be resolved.
 *
 * @template T, R
 * @param {Array<T | PromiseLike<T>>} maybePromises
 * @param {(values: T[], isAsync: boolean) => R | PromiseLike<R>} fn
 * @returns {R | PromiseLike<R>}
 */
export function thenAll(maybePromises = [], fn) {
  if (maybePromises.some(isPromise)) {
    return Promise.all(maybePromises).then((value) => fn(value, true));
  }

  return fn(/** @type {T[]} */ (maybePromises), false);
}
