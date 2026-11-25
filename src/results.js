import { ERRORS, EXPLAINED, RESULT } from "./constants.js";
import { isKeyReason, unwrapKeyReason } from "./key.js";
import { hasRequiredRule } from "./required.js";
import { get, isColl, isString } from "./util.js";

/* Mark a structured inspection result returned through a predicate. */
export function tagAsResult(result) {
  if (isColl(result)) result[RESULT] = true;
  return result;
}

export function isResult(result) {
  return isColl(result) && !!result[RESULT];
}

/* Aggregate a list of errors saved on `ERRORS` key,
 * prepending the new key to the previous path. */
export function flatMapErrors(listOfEntries, ownResult, ownValue) {
  const updatedErrors = listOfEntries.flatMap(([key, res]) => {
    const prevErrors = ((res && res[ERRORS]) || []).map(({ path, ...rest }) =>
      enhanceError({
        path: [key, ...path],
        ...rest,
      })
    );

    /* Omit error if result is undefined */
    if (res === undefined) return prevErrors;

    const value = get(key, ownValue);

    /* If `value` is a collection, the error should have been caught in previous errors. */
    if (isColl(value)) return prevErrors;

    /* Prepend entry error to previous ones */
    return [
      enhanceError({
        path: [key],
        key,
        reason: res,
        value,
      }),
      ...prevErrors,
    ];
  });

  if (ownResult === undefined) return updatedErrors;

  /* Prepend own error to updated entry ones. */
  return [
    enhanceError({
      path: [],
      key: undefined,
      reason: ownResult,
      value: ownValue,
    }),
    ...updatedErrors,
  ];
}

export function enhanceError(err) {
  /* Unwrap key validation reason thunk */
  if (isKeyReason(err.reason)) {
    const { key, reason } = err.reason();

    return enhanceError({
      ...err,
      keyValidation: true,
      reason,
      value: key,
    });
  }

  const { path, reason = "" } = err;

  const pathname = pathToPathname(path);

  const message =
    typeof reason === "string"
      ? [pathname, reason].filter((x) => x).join(" ")
      : reason;

  return {
    ...err,
    message,
    pathname,
  };
}

export function explain(
  inspectResult,
  { active = undefined, required = undefined, value = undefined } = {}
) {
  if (inspectResult?.[EXPLAINED]) return inspectResult;

  const errors = getErrors(inspectResult, value);
  const error = errors[0];

  const ownErrors = errors.filter(({ path }) => !path?.length);
  const ownError = ownErrors[0];

  const messages = errors.map(({ message }) => message ?? "");
  const reasons = errors.map(({ reason }) => reason ?? "");
  const ownMessages = ownErrors.map(({ message }) => message ?? "");
  const ownReasons = ownErrors.map(({ reason }) => reason ?? "");

  const invalid = errors.length > 0;
  const ownInvalid = ownErrors.length > 0;

  const isRequired = hasRequiredRule(required);

  return {
    [EXPLAINED]: true,
    active: !!active,
    error,
    errors,
    message: messages[0],
    messages,
    ownError,
    ownErrors,
    ownMessage: ownMessages[0],
    ownMessages,
    ownReason: ownReasons[0],
    ownReasons,
    ownInvalid,
    ownValid: !ownInvalid,
    invalid,
    isRequired,
    reason: reasons[0],
    reasons,
    required,
    result: unwrapKeyReason(inspectResult),
    valid: !invalid,
    value,
  };
}

export function isInspectionValid(inspectResult, value) {
  const errors = getErrors(inspectResult, value);
  return !errors.length;
}

export function getErrors(inspectResult, value) {
  if (!isColl(value))
    return inspectResult === undefined
      ? []
      : [enhanceError({ reason: inspectResult, value })];

  return inspectResult?.[ERRORS] || [];
}

function pathToPathname(path) {
  return (path || [])
    .map((k, index) => {
      if (isString(k)) return index === 0 ? k : `.${k}`;
      return `[${String(k)}]`;
    })
    .join("");
}
