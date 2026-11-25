import type {
  GetFrom,
  MaybeAsync,
  Messages,
  Path,
  Predicate,
  PredicateContext,
  Projected,
  Selection,
  Spec,
} from "./index.js";

export {
  and,
  getMessage,
  getPred,
  getSpread,
  isOpt,
  key,
  opt,
  or,
  setMessages,
  spread,
} from "./index.js";

export type PredicateValidation =
  | { valid: true; promise: Promise<{ valid: true }> }
  | { valid: false; reason: unknown }
  | { valid: null; promise: PromiseLike<PredicateValidation> };

export function validatePred<T>(
  predicate: Predicate<T> | null | undefined,
  value: T,
  getFrom?: GetFrom,
  options?: PredicateContext
): PredicateValidation;

export type LegacyRequired =
  | boolean
  | null
  | undefined
  | { readonly [key: string]: LegacyRequired }
  | readonly LegacyRequired[]
  | ReadonlyMap<unknown, LegacyRequired>;

export interface ValidationOptions {
  messages?: Messages;
  required?: LegacyRequired;
  selection?: Selection;
}

export type ValidationResult<T> =
  | { valid: true; value: T }
  | {
      valid: false;
      value: T;
      reason: unknown;
      failedPath?: Path;
      failedValue: unknown;
    };

export type ValidationState<T> =
  | (ValidationResult<T> & { promise: Promise<ValidationResult<T>> })
  | { valid: null; value: T; promise: Promise<ValidationResult<T>> };

type ValidationArgs<T, Result> = [
  spec: Spec<T>,
  value: T,
  options?: ValidationOptions,
  callback?: (result: Result) => void,
];

export function validate<T>(
  ...args: ValidationArgs<
    T,
    ValidationResult<Projected<T>> | ValidationState<Projected<T>>
  >
): ValidationState<Projected<T>>;
export function validateAsync<T>(
  ...args: ParametersForValidate<T>
): Promise<ValidationResult<Projected<T>>>;
type ParametersForValidate<T> = ValidationArgs<
  T,
  ValidationResult<Projected<T>> | ValidationState<Projected<T>>
>;

export function check<T>(
  ...args: ValidationArgs<T, MaybeAsync<true | string>>
): MaybeAsync<true | string>;
export function checkAsync<T>(
  ...args: ValidationArgs<T, MaybeAsync<true | string>>
): Promise<true | string>;
export function conform<T>(
  ...args: ValidationArgs<T, MaybeAsync<Projected<T>>>
): MaybeAsync<Projected<T>>;
export function conformAsync<T>(
  ...args: ValidationArgs<T, MaybeAsync<Projected<T>>>
): Promise<Projected<T>>;
export function isValid<T>(
  ...args: ValidationArgs<T, MaybeAsync<boolean>>
): MaybeAsync<boolean>;
export function isValidAsync<T>(
  ...args: ValidationArgs<T, MaybeAsync<boolean>>
): Promise<boolean>;

export function select<T>(
  selection: boolean | null | undefined | Predicate,
  value: T
): T;
export function select<T>(selection: Selection, value: T): Projected<T>;
export function createSelection(
  options: Pick<ValidationOptions, "selection" | "required"> & { spec?: Spec }
): Selection | undefined;

export const util: {
  entries(collection: unknown): [unknown, unknown][];
  fromMap(map: ReadonlyMap<unknown, unknown>, collection: unknown): unknown;
  get(key: unknown, collection: unknown): unknown;
  getPath(path: Path | undefined, value: unknown): unknown;
  keys(collection: unknown): unknown[];
  mergePaths(...paths: unknown[]): unknown[] | undefined;
  set(key: unknown, value: unknown, collection: unknown): unknown;
  typeOf(value?: unknown): string;
};
