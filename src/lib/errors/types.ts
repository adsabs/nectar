export const ERROR_KINDS = [
  'unknown',
  'bad-request',
  'field-not-found',
  'sort-field-not-found',
  'cannot-sort-multivalued',
  'docvalues-required-for-sort',
  'bad-query-syntax',
  'bad-range-syntax',
  'too-many-boolean-clauses',
  'local-params-syntax',
  'unknown-query-parser',
  'undefined-function',
  'invalid-date',
  'invalid-number',
  'invalid-boolean',
  'param-out-of-range-or-missing',
  'version-conflict',
  'not-found',
  'unauthorized',
  'forbidden',
  'server-error',
  'service-unavailable',
  'conflict',
  'too-many-requests',
  'client-timeout',
  'request-timeout',
  'gateway-timeout',
  'network-error',
  'canceled',
  'render-crash',
] as const;

export type ErrorKind = (typeof ERROR_KINDS)[number];

export type FieldErrorKind = Extract<
  ErrorKind,
  'field-not-found' | 'sort-field-not-found' | 'cannot-sort-multivalued' | 'docvalues-required-for-sort'
>;

interface AppErrorBase {
  status?: number;
  originalMessage?: string;
}

interface FieldAppError extends AppErrorBase {
  kind: FieldErrorKind;
  field?: string;
}

interface ClientTimeoutAppError extends AppErrorBase {
  kind: 'client-timeout';
  timeoutMs?: number;
}

type PlainErrorKind = Exclude<ErrorKind, FieldErrorKind | 'client-timeout'>;

interface PlainAppError extends AppErrorBase {
  kind: PlainErrorKind;
}

export type AppError = FieldAppError | ClientTimeoutAppError | PlainAppError;

export type ErrorAction =
  | { type: 'retry' }
  | { type: 'create-account'; href: string }
  | { type: 'navigate'; href: string; label: string }
  | { type: 'contact-support'; href: string };

export interface ErrorCopy {
  readonly title: string;
  readonly body: string;
  readonly action: ErrorAction | null;
}
