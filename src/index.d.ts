export type MaybeAsync<T> = T | PromiseLike<T>;

/** Path segments can include arbitrary Map keys. */
export type Path = readonly unknown[];

export interface GetFrom {
  <T>(read: () => T): T;
  (path: string | Path): unknown;
}

export interface PredicateContext {
  key?: unknown;
  messages?: Messages;
  path?: Path;
  rootValue?: unknown;
}

/** Return true to pass, or a failure reason such as a string or an object. */
/** Thrown errors and rejections fail validation using the first non-blank string
 * from `reason` or `message`, or the configured `failed` fallback. */
export type Predicate<T = unknown> = {
  bivariance(value: T, getFrom: GetFrom, context: PredicateContext): unknown;
}["bivariance"];

declare const flexMarker: unique symbol;
export type FlexSpec<T = unknown> = {
  bivariance(value: T, getFrom: GetFrom, context: PredicateContext): Spec<T>;
}["bivariance"] & { readonly [flexMarker]: true };

export type Spec<T = unknown> =
  | Predicate<T>
  | FlexSpec<T>
  | { readonly [key: string]: Spec }
  | readonly Spec[]
  | ReadonlyMap<unknown, Spec>
  | boolean
  | null
  | undefined;

export type Selection =
  | boolean
  | null
  | undefined
  | SelectionFn
  | { readonly [key: string]: Selection }
  | readonly Selection[]
  | ReadonlyMap<unknown, Selection>;

type StaticSelection =
  | boolean
  | null
  | undefined
  | { readonly [key: string]: StaticSelection }
  | readonly StaticSelection[]
  | ReadonlyMap<unknown, StaticSelection>;

export interface SelectionContext {
  value: unknown;
  spec: Spec;
  required: ExpandedPresenceRule;
  getFrom: GetFrom;
  key: unknown;
  path: Path;
  rootValue: unknown;
}

export type SelectionFn = (context: SelectionContext) => Selection;
export function autoSelect(context: SelectionContext): Selection;

export const ALLOW_EMPTY: unique symbol;
export const ALLOW_NULL: unique symbol;
export const DEFINED: unique symbol;
export const STRICT: unique symbol;

export type RequiredMode =
  typeof ALLOW_EMPTY | typeof ALLOW_NULL | typeof DEFINED | typeof STRICT;

export interface Configuration {
  requiredMode: RequiredMode;
}

export function configure(configuration?: Partial<Configuration>): void;
export function getConfiguration(
  overrides?: Partial<Configuration>
): Configuration;

type PresenceValue =
  boolean | string | number | bigint | symbol | null | undefined;

export type PresenceRule =
  | PresenceValue
  | ((value: unknown, getFrom: GetFrom) => PresenceRule)
  | { readonly [key: string]: PresenceRule }
  | readonly PresenceRule[]
  | ReadonlyMap<unknown, PresenceRule>;

export type ExpandedPresenceRule =
  | PresenceValue
  | { readonly [key: string]: ExpandedPresenceRule }
  | readonly ExpandedPresenceRule[]
  | ReadonlyMap<unknown, ExpandedPresenceRule>;

export interface Rules<T = unknown> {
  spec?: Spec<T>;
  required?: PresenceRule;
  requiredMode?: RequiredMode;
  selection?: Selection;
}

export interface InspectOptions<T = unknown> extends Rules<T> {
  /** Override default messages for this inspection. */
  messages?: Messages;
  value: T;
  /** Return on the first observed validation failure. Defaults to false. */
  stopEarly?: boolean;
}

export interface InspectionError {
  path?: Path;
  key?: unknown;
  keyValidation?: boolean;
  reason: unknown;
  value: unknown;
  message: unknown;
  pathname: string;
}

export interface Inspection<T = unknown> {
  active: boolean;
  valid: boolean;
  invalid: boolean;
  required: boolean;
  error: InspectionError | undefined;
  errors: InspectionError[];
  message: unknown;
  messages: unknown[];
  ownError: InspectionError | undefined;
  ownErrors: InspectionError[];
  ownMessage: unknown;
  ownMessages: unknown[];
  ownReason: unknown;
  ownReasons: unknown[];
  ownValid: boolean;
  ownInvalid: boolean;
  /** Presence rule or subtree after resolving functions and expanding spreads. */
  readonly requiredRule: ExpandedPresenceRule;
  reason: unknown;
  reasons: unknown[];
  /** Raw validation result. An excluded branch has an undefined result. */
  result: unknown;
  value: T;
  /** Projection produced when the selection contains functions. */
  projectedValue?: T | Projected<T>;
}

/** Returns immediately when the inspected rules are synchronous. */
export function inspect<T>(
  options: InspectOptions<T>
): MaybeAsync<Inspection<T>>;
export { inspect as nspect };
/** Throws if the inspection requires a thenable. */
export function inspectSync<T>(options: InspectOptions<T>): Inspection<T>;
/** Returns true or the first non-empty failure message, which may be structured. */
export function check<T>(options: InspectOptions<T>): MaybeAsync<true | {}>;
export function conform<T>(
  options: InspectOptions<T> & { selection?: StaticSelection }
): MaybeAsync<T>;
export function conform<T>(
  options: InspectOptions<T>
): MaybeAsync<T | Projected<T> | undefined>;
export function isValid<T>(options: InspectOptions<T>): MaybeAsync<boolean>;

export interface CursorInspection<T = unknown> extends Omit<
  Inspection<T>,
  "valid"
> {
  valid: boolean | null;
  pending?: true;
  /** On the root cursor, whether a submission is validating or saving. */
  submitting?: boolean;
  expired?: true;
}

export interface Cursor<T = unknown, Root = T> extends CursorInspection<T> {
  /** Navigate to a path, including missing or excluded fields. */
  (...path: unknown[]): Cursor<unknown, Root>;
  readonly inspection: CursorInspection<T>;
  activate(active?: boolean): MaybeAsync<Cursor<Root>>;
  activatePath(path: unknown, active?: boolean): MaybeAsync<Cursor<Root>>;
}

interface InspectorBaseOptions<T, R> extends Rules<T> {
  /** Delay repeated inspect() calls by this many milliseconds after the last call. */
  debounce?: number;
  /** Override default messages for this inspector. */
  messages?: Messages;
  latent?: boolean;
  onSubmitPrevented?: (
    cursor: Cursor<T | undefined>,
    inspector: Inspector<T, R>
  ) => void;
}

type SubmitHandler<T, R, Value> = (
  value: Value,
  inspector: Inspector<T, R>
) => R;

type ProjectedSubmitOptions<T, R> = InspectorBaseOptions<T, R> & {
  /** By default, submit receives the value projected through selection. */
  selectOnSubmit?: true;
  submit?: SubmitHandler<T, R, Projected<T> | undefined>;
};

type OriginalSubmitOptions<T, R> = InspectorBaseOptions<T, R> & {
  /** Pass the original value to submit. Validation still uses selection. */
  selectOnSubmit: false;
  submit?: SubmitHandler<T, R, T>;
};

type DynamicSubmitOptions<T, R> = InspectorBaseOptions<T, R> & {
  selectOnSubmit: boolean;
  submit?: SubmitHandler<T, R, T | Projected<T> | undefined>;
};

export type InspectorOptions<T = unknown, R = unknown> =
  | ProjectedSubmitOptions<T, R>
  | OriginalSubmitOptions<T, R>
  | DynamicSubmitOptions<T, R>;

export interface Inspector<T = unknown, R = unknown> {
  activate(active?: boolean): MaybeAsync<Cursor<T | undefined>>;
  activatePath(
    path: unknown,
    active?: boolean
  ): MaybeAsync<Cursor<T | undefined>>;
  changed(initialValue: T, value: T): boolean;
  /** With debounce configured, returns the published cursor. The first call after creation or reset starts immediately. */
  inspect(value?: T): MaybeAsync<Cursor<T | undefined>>;
  reinspect(): MaybeAsync<Cursor<T | undefined>>;
  reset(): MaybeAsync<Cursor<T | undefined>>;
  /** Returns the published root cursor, with stable identity until the next publication. */
  getSnapshot(): Cursor<T | undefined>;
  /** Receives the current cursor immediately and returns an unsubscribe function. */
  subscribe(subscriber: (cursor: Cursor<T | undefined>) => void): () => void;
  /** Inspect and submit the given value, the scheduled value, or the last completed value. */
  submit(value?: T): MaybeAsync<Awaited<R> | undefined>;
  /** Prevent the form's default action and delegate to submit. */
  handleSubmit(
    event: { preventDefault(): void },
    value?: T
  ): MaybeAsync<Awaited<R> | undefined>;
}

interface DebouncedInspector<T, R> extends Inspector<T, R> {
  inspect(value?: T): Cursor<T | undefined>;
}

export function inspector<T = unknown, R = unknown>(
  options: OriginalSubmitOptions<T, R> & { debounce: number }
): DebouncedInspector<T, R>;
export function inspector<T = unknown, R = unknown>(
  options: ProjectedSubmitOptions<T, R> & { debounce: number }
): DebouncedInspector<T, R>;
export function inspector<T = unknown, R = unknown>(
  options: DynamicSubmitOptions<T, R> & { debounce: number }
): DebouncedInspector<T, R>;
export function inspector<T = unknown, R = unknown>(
  options: InspectorOptions<T, R> & { debounce: number }
): DebouncedInspector<T, R>;
export function inspector<T = unknown, R = unknown>(
  options: OriginalSubmitOptions<T, R>
): Inspector<T, R>;
export function inspector<T = unknown, R = unknown>(
  options: ProjectedSubmitOptions<T, R>
): Inspector<T, R>;
export function inspector<T = unknown, R = unknown>(
  options: DynamicSubmitOptions<T, R>
): Inspector<T, R>;
export function inspector<T = unknown, R = unknown>(
  options: InspectorOptions<T, R>
): Inspector<T, R>;
export { inspector as nspector };

/** A selection can remove entries at any depth. */
export type Projected<T> =
  T extends ReadonlyMap<infer K, infer V>
    ? Map<K, Projected<V>>
    : T extends readonly (infer V)[]
      ? (Projected<V> | undefined)[]
      : T extends (...args: never[]) => unknown
        ? T
        : T extends object
          ? { [K in keyof T]?: Projected<T[K]> }
          : T;

export type SelectionRules<T = unknown> = Pick<
  Rules<T>,
  "spec" | "required" | "requiredMode"
>;
export function select<T>(
  selection: true | undefined,
  value: T,
  rules?: SelectionRules<T>
): T;
export function select<T>(
  selection: false | null,
  value: T,
  rules?: SelectionRules<T>
): undefined;
export function select<T>(
  selection: Selection,
  value: T,
  rules?: SelectionRules<T>
): T | Projected<T> | undefined;
export function satisfiesRequired(options: {
  path?: Path;
  required?: PresenceRule;
  requiredMode?: RequiredMode;
  selection?: StaticSelection;
  value: unknown;
}): boolean;
export function and<T = unknown>(...specs: Spec<T>[]): Spec<T>;
export function or<T = unknown>(...specs: Spec<T>[]): Predicate<T>;
export function key<K>(predicate: Predicate<K>): Predicate;
/** Select a spec synchronously. A thrown error uses the predicate error message
 * rules. Returning a thenable also makes validation fail. */
export function flex<T>(
  factory: (value: T, getFrom: GetFrom) => Spec<T>
): FlexSpec<T>;
export function isFlex(spec: unknown): spec is FlexSpec;
export function unflex<T>(
  spec: Spec<T>,
  value: T,
  getFrom: GetFrom
): Exclude<Spec<T>, FlexSpec<T>>;
export function opt<T extends object = Record<string, never>>(rule?: T): T;
export function isOpt(rule: unknown): boolean;
export function nilable<T>(spec: Spec<T>): FlexSpec<T | null | undefined>;
export function spread(spec: Spec | Selection | PresenceRule): Spec[];
export function spread<T extends object>(
  spec: Spec | Selection | PresenceRule,
  collection: T
): T;
export function getSpread(collection: unknown): unknown;
export function getPred<T extends Predicate>(spec: T): T;
export function getPred(spec: unknown): Predicate | false | null | undefined;
export type Messages = Record<string, string>;
/** Adapts a unary predicate into a spec that returns true or a failure reason. */
export function addReason<T, Answer, Reason>(
  predicate: (value: T) => Answer,
  reason: Reason
): (
  value: T
) => Answer extends PromiseLike<unknown>
  ? PromiseLike<true | Reason>
  : unknown extends Answer
    ? MaybeAsync<true | Reason>
    : true | Reason;
/** Replace every predicate result other than true with reason. */
export function setReason<Args extends unknown[], Answer, Reason>(
  predicate: (...args: Args) => Answer,
  reason: Reason
): (
  ...args: Args
) => Answer extends PromiseLike<unknown>
  ? PromiseLike<true | Reason>
  : unknown extends Answer
    ? MaybeAsync<true | Reason>
    : true | Reason;
export function getMessage(
  key: string,
  messages?: Messages
): string | undefined;
export function getMessages(): Messages;
export function setMessages(messages?: Messages): void;
