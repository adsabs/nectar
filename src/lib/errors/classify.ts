import type { AppError, FieldErrorKind } from './types';

interface AxiosLikeError {
  isAxiosError?: unknown;
  name?: unknown;
  code?: unknown;
  message?: unknown;
  config?: unknown;
  response?: unknown;
  status?: unknown;
}

interface SolrErrorBody {
  msg: string;
  code: number;
  metadata?: unknown;
}

const SOLR_SYNTAX_ERROR_METADATA = /org\.apache\.solr\.search\.SyntaxError|\bSyntaxError\b/i;

type SolrPatternKind =
  | FieldErrorKind
  | 'bad-range-syntax'
  | 'too-many-boolean-clauses'
  | 'local-params-syntax'
  | 'unknown-query-parser'
  | 'undefined-function'
  | 'invalid-date'
  | 'invalid-number'
  | 'invalid-boolean'
  | 'param-out-of-range-or-missing'
  | 'version-conflict'
  | 'bad-query-syntax';

const SOLR_PATTERNS: ReadonlyArray<{ re: RegExp; kind: SolrPatternKind }> = [
  { re: /\bundefined field\b/i, kind: 'field-not-found' },
  { re: /sort param field can'?t be found/i, kind: 'sort-field-not-found' },
  { re: /can(?: ?not|'?t) sort on (?:a )?multi(?:-|\s*)valued field/i, kind: 'cannot-sort-multivalued' },
  {
    re: /can(?: ?not|'?t) sort on a field w\/?o docvalues|no docvalues for field/i,
    kind: 'docvalues-required-for-sort',
  },
  { re: /expected\s*'TO'|range.*expected/i, kind: 'bad-range-syntax' },
  { re: /too\s*many\s*(boolean )?clauses/i, kind: 'too-many-boolean-clauses' },
  { re: /local params.*end with\s*}/i, kind: 'local-params-syntax' },
  { re: /unknown query parser/i, kind: 'unknown-query-parser' },
  { re: /(unknown|undefined) function/i, kind: 'undefined-function' },
  { re: /invalid date( string)?|date math/i, kind: 'invalid-date' },
  { re: /invalid number|can'?t parse (?:long|int|float|double)/i, kind: 'invalid-number' },
  { re: /invalid boolean/i, kind: 'invalid-boolean' },
  {
    re: /(missing (?:param|parameter)|must be non-?negative|sort order.*(asc|desc)|rows must be|start must be)/i,
    kind: 'param-out-of-range-or-missing',
  },
  { re: /version conflict/i, kind: 'version-conflict' },
  {
    re: /(syntax\s*error[,:\s]*cannot parse|^cannot parse\b|\bSyntaxError\b|LEADING_WILDCARD_NOT_ALLOWED|leading wildcard is not allowed)/i,
    kind: 'bad-query-syntax',
  },
];

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

function isAxiosLikeError(error: unknown): error is AxiosLikeError {
  return isRecord(error) && (error.isAxiosError === true || error.name === 'AxiosError');
}

function readMessageSafely(error: unknown): string | undefined {
  if (!isRecord(error)) {
    return undefined;
  }
  try {
    return readString(error.message);
  } catch {
    return undefined;
  }
}

function readString(value: unknown): string | undefined {
  return typeof value === 'string' ? value : undefined;
}

function readNumber(value: unknown): number | undefined {
  return typeof value === 'number' ? value : undefined;
}

function readPositiveFiniteNumber(value: unknown): number | undefined {
  const num = readNumber(value);
  return num !== undefined && Number.isFinite(num) && num > 0 ? num : undefined;
}

function getConfigTimeout(error: AxiosLikeError): number | undefined {
  return isRecord(error.config) ? readPositiveFiniteNumber(error.config.timeout) : undefined;
}

function getResponse(error: AxiosLikeError): Record<string, unknown> | undefined {
  return isRecord(error.response) ? error.response : undefined;
}

function pickField(msg: string): string | undefined {
  const match =
    msg.match(/undefined field\s+([^\s,;]+)/i) ||
    msg.match(/sort param field can'?t be found:?\s*([^\s,;]+)/i) ||
    msg.match(/can't find sort field:\s*([^\s,;]+)/i);
  return match?.[1]?.replace(/["']/g, '');
}

function isFieldErrorKind(kind: SolrPatternKind): kind is FieldErrorKind {
  return (
    kind === 'field-not-found' ||
    kind === 'sort-field-not-found' ||
    kind === 'cannot-sort-multivalued' ||
    kind === 'docvalues-required-for-sort'
  );
}

function buildSolrAppError(kind: SolrPatternKind, msg: string, status: number | undefined): AppError {
  if (isFieldErrorKind(kind)) {
    return { kind, field: pickField(msg), status, originalMessage: msg };
  }
  return { kind, status, originalMessage: msg };
}

function getSolrErrorBody(response: Record<string, unknown>): SolrErrorBody | undefined {
  if (!isRecord(response.data)) {
    return undefined;
  }
  const errorField = response.data.error;
  if (!isRecord(errorField)) {
    return undefined;
  }
  const msg = readString(errorField.msg);
  const code = readNumber(errorField.code);
  if (msg === undefined || code === undefined) {
    return undefined;
  }
  return { msg, code, metadata: errorField.metadata };
}

function hasSyntaxErrorMetadata(metadata: unknown): boolean {
  if (!Array.isArray(metadata)) {
    return false;
  }
  return metadata.some((entry) => typeof entry === 'string' && SOLR_SYNTAX_ERROR_METADATA.test(entry));
}

function classifySolrBody(response: Record<string, unknown>, status: number | undefined): AppError | undefined {
  const body = getSolrErrorBody(response);
  if (!body) {
    return undefined;
  }
  const pattern = SOLR_PATTERNS.find(({ re }) => re.test(body.msg));
  if (pattern) {
    return buildSolrAppError(pattern.kind, body.msg, status);
  }
  if (hasSyntaxErrorMetadata(body.metadata)) {
    return buildSolrAppError('bad-query-syntax', body.msg, status);
  }
  return undefined;
}

type AuthoritativeHttpKind = 'request-timeout' | 'gateway-timeout' | 'too-many-requests';

type GenericHttpKind =
  | 'bad-request'
  | 'unauthorized'
  | 'forbidden'
  | 'not-found'
  | 'conflict'
  | 'server-error'
  | 'service-unavailable';

function mapAuthoritativeStatus(status: number): AuthoritativeHttpKind | undefined {
  switch (status) {
    case 408:
      return 'request-timeout';
    case 504:
      return 'gateway-timeout';
    case 429:
      return 'too-many-requests';
    default:
      return undefined;
  }
}

function mapHttpStatus(status: number): GenericHttpKind | undefined {
  switch (status) {
    case 400:
      return 'bad-request';
    case 401:
      return 'unauthorized';
    case 403:
      return 'forbidden';
    case 404:
      return 'not-found';
    case 409:
      return 'conflict';
    case 500:
      return 'server-error';
    case 503:
      return 'service-unavailable';
    default:
      return undefined;
  }
}

function classifyStatusOnly(error: AxiosLikeError, status: number): AppError {
  const originalMessage = readString(error.message);
  const kind = mapAuthoritativeStatus(status) ?? mapHttpStatus(status) ?? 'unknown';
  return { kind, status, originalMessage };
}

function classifyTransport(error: AxiosLikeError): AppError {
  const originalMessage = readString(error.message);
  const code = readString(error.code);
  if (code === 'ECONNABORTED' || code === 'ETIMEDOUT') {
    return { kind: 'client-timeout', timeoutMs: getConfigTimeout(error), originalMessage };
  }
  return { kind: 'network-error', originalMessage };
}

function classifyResponse(error: AxiosLikeError, response: Record<string, unknown>): AppError {
  const status = readNumber(response.status);
  const originalMessage = readString(error.message);
  const authoritativeKind = status !== undefined ? mapAuthoritativeStatus(status) : undefined;
  if (authoritativeKind) {
    return { kind: authoritativeKind, status, originalMessage };
  }
  const solrError = classifySolrBody(response, status);
  if (solrError) {
    return solrError;
  }
  const genericKind = status !== undefined ? mapHttpStatus(status) : undefined;
  return { kind: genericKind ?? 'unknown', status, originalMessage };
}

export function classifyError(error: unknown): AppError {
  try {
    return classifyUnguarded(error);
  } catch {
    return { kind: 'unknown' };
  }
}

function classifyUnguarded(error: unknown): AppError {
  if (!isAxiosLikeError(error)) {
    return { kind: 'unknown', originalMessage: readMessageSafely(error) };
  }
  if (readString(error.code) === 'ERR_CANCELED') {
    return { kind: 'canceled', originalMessage: readString(error.message) };
  }
  const response = getResponse(error);
  if (response) {
    return classifyResponse(error, response);
  }
  const serializedStatus = readNumber(error.status);
  if (serializedStatus !== undefined) {
    return classifyStatusOnly(error, serializedStatus);
  }
  return classifyTransport(error);
}
