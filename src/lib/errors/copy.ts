import type { AppError, ErrorAction, ErrorCopy, ErrorKind, FieldErrorKind } from './types';

const RETRY: ErrorAction = { type: 'retry' };
const CONTACT_SUPPORT: ErrorAction = { type: 'contact-support', href: '/feedback/general' };
const SEARCH_SYNTAX_HELP: ErrorAction = {
  type: 'navigate',
  href: '/help/search/search-syntax',
  label: 'View search syntax',
};
const CREATE_ACCOUNT: ErrorAction = { type: 'create-account', href: '/user/account/register' };
const SIGN_IN: ErrorAction = { type: 'navigate', href: '/user/account/login', label: 'Sign in' };

const SEARCH_SYNTAX_COPY: ErrorCopy = {
  title: 'Query could not be parsed',
  body: 'The search query uses syntax the index does not recognize. Review the query against the search syntax reference and correct it.',
  action: SEARCH_SYNTAX_HELP,
};

export const ERROR_COPY: Readonly<Record<ErrorKind, ErrorCopy>> = {
  unknown: {
    title: 'Unexpected error',
    body: 'The request failed for an unknown reason. Retry the action; if it persists, contact support.',
    action: CONTACT_SUPPORT,
  },
  'bad-request': {
    title: 'Invalid request',
    body: 'The request was malformed and the server rejected it before processing. Check the query parameters and try again.',
    action: null,
  },
  'field-not-found': {
    title: 'Unknown search field',
    body: 'A field referenced in this query is not part of the search index. Check the field name against the list of searchable fields.',
    action: SEARCH_SYNTAX_HELP,
  },
  'sort-field-not-found': {
    title: 'Unknown sort field',
    body: 'The field requested for sorting is not part of the search index. Choose a different sort field.',
    action: SEARCH_SYNTAX_HELP,
  },
  'cannot-sort-multivalued': {
    title: 'Field cannot be used to sort',
    body: 'The field requested for sorting holds multiple values per record and cannot be used to order results. Choose a single-valued field to sort on.',
    action: SEARCH_SYNTAX_HELP,
  },
  'docvalues-required-for-sort': {
    title: 'Field is not indexed for sorting',
    body: 'The field requested for sorting is not indexed for that purpose. Choose a different sort field.',
    action: SEARCH_SYNTAX_HELP,
  },
  'bad-query-syntax': SEARCH_SYNTAX_COPY,
  'bad-range-syntax': SEARCH_SYNTAX_COPY,
  'too-many-boolean-clauses': SEARCH_SYNTAX_COPY,
  'local-params-syntax': SEARCH_SYNTAX_COPY,
  'unknown-query-parser': SEARCH_SYNTAX_COPY,
  'undefined-function': SEARCH_SYNTAX_COPY,
  'invalid-date': SEARCH_SYNTAX_COPY,
  'invalid-number': SEARCH_SYNTAX_COPY,
  'invalid-boolean': SEARCH_SYNTAX_COPY,
  'param-out-of-range-or-missing': SEARCH_SYNTAX_COPY,
  'version-conflict': {
    title: 'Record changed before this update',
    body: 'The record was modified by another request before this update could complete. Reload the record and try again.',
    action: RETRY,
  },
  'not-found': {
    title: 'Not found',
    body: 'The requested record or resource does not exist or has been removed.',
    action: null,
  },
  unauthorized: {
    title: 'Sign in required',
    body: 'This action requires an authenticated session. Sign in and try again.',
    action: SIGN_IN,
  },
  forbidden: {
    title: 'Access denied',
    body: 'This account does not have permission to perform this action.',
    action: CONTACT_SUPPORT,
  },
  'server-error': {
    title: 'Server error',
    body: 'The server encountered an internal error. Retry in a moment; if it keeps failing, contact support.',
    action: RETRY,
  },
  'service-unavailable': {
    title: 'Service unavailable',
    body: 'The service is temporarily unavailable. Retry in a moment; if it keeps failing, contact support.',
    action: RETRY,
  },
  conflict: {
    title: 'Conflicting request',
    body: 'The request conflicts with the current state of the resource. Refresh and try again.',
    action: RETRY,
  },
  'too-many-requests': {
    title: 'Rate limit reached',
    body: 'Too many requests have been made in a short period. Try again later.',
    action: CREATE_ACCOUNT,
  },
  'client-timeout': {
    title: 'Request timed out',
    body: 'The request did not complete in time and was canceled. Retry; if it keeps happening, the network connection or the service may be degraded.',
    action: RETRY,
  },
  'request-timeout': {
    title: 'Request timed out',
    body: 'The server did not receive the complete request in time. Retry the action.',
    action: RETRY,
  },
  'gateway-timeout': {
    title: 'Service did not respond in time',
    body: 'The upstream service did not respond before the gateway timed out. Retry in a moment; if it persists, contact support.',
    action: RETRY,
  },
  'network-error': {
    title: 'Network error',
    body: 'The request could not reach the server. Check the network connection and retry.',
    action: RETRY,
  },
  canceled: {
    title: 'Request canceled',
    body: 'The request was canceled before it completed. No action is needed.',
    action: null,
  },
  'render-crash': {
    title: 'This page could not be displayed',
    body: 'An unexpected error prevented this page from rendering. Return to the homepage and try again.',
    action: { type: 'navigate', href: '/', label: 'Go to the homepage' },
  },
};

const FIELD_BODY_WITH_FIELD: Record<FieldErrorKind, (field: string) => string> = {
  'field-not-found': (field) =>
    `The field "${field}" is not part of the search index. Check the field name against the list of searchable fields.`,
  'sort-field-not-found': (field) =>
    `The field "${field}" is not part of the search index and cannot be used to sort. Choose a different sort field.`,
  'cannot-sort-multivalued': (field) =>
    `The field "${field}" holds multiple values per record and cannot be used to order results. Choose a single-valued field to sort on.`,
  'docvalues-required-for-sort': (field) =>
    `The field "${field}" is not indexed for sorting. Choose a different sort field.`,
};

function getFieldCopy(kind: FieldErrorKind, field: string | undefined): ErrorCopy {
  const base = ERROR_COPY[kind];
  if (!field) {
    return base;
  }
  return { ...base, body: FIELD_BODY_WITH_FIELD[kind](field) };
}

function getClientTimeoutCopy(timeoutMs: number | undefined): ErrorCopy {
  const base = ERROR_COPY['client-timeout'];
  if (timeoutMs === undefined || !Number.isFinite(timeoutMs) || timeoutMs <= 0) {
    return base;
  }
  const seconds = Math.max(1, Math.round(timeoutMs / 1000));
  const unit = seconds === 1 ? 'second' : 'seconds';
  return {
    ...base,
    body: `The request did not complete within ${seconds} ${unit} and was canceled. Retry; if it keeps happening, the network connection or the service may be degraded.`,
  };
}

function assertNeverErrorKind(kind: never): never {
  throw new Error(`Unhandled error kind: ${String(kind)}`);
}

export function getErrorCopy(error: AppError): ErrorCopy {
  switch (error.kind) {
    case 'field-not-found':
    case 'sort-field-not-found':
    case 'cannot-sort-multivalued':
    case 'docvalues-required-for-sort':
      return getFieldCopy(error.kind, error.field);
    case 'client-timeout':
      return getClientTimeoutCopy(error.timeoutMs);
    case 'unknown':
    case 'bad-request':
    case 'bad-query-syntax':
    case 'bad-range-syntax':
    case 'too-many-boolean-clauses':
    case 'local-params-syntax':
    case 'unknown-query-parser':
    case 'undefined-function':
    case 'invalid-date':
    case 'invalid-number':
    case 'invalid-boolean':
    case 'param-out-of-range-or-missing':
    case 'version-conflict':
    case 'not-found':
    case 'unauthorized':
    case 'forbidden':
    case 'server-error':
    case 'service-unavailable':
    case 'conflict':
    case 'too-many-requests':
    case 'request-timeout':
    case 'gateway-timeout':
    case 'network-error':
    case 'canceled':
    case 'render-crash':
      return ERROR_COPY[error.kind];
    default:
      return assertNeverErrorKind(error);
  }
}
