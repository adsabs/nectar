import type { ErrorKind } from './types';

const NON_REPORTABLE_KINDS: ReadonlySet<ErrorKind> = new Set<ErrorKind>(['too-many-requests']);

export const isReportableKind = (kind: ErrorKind): boolean => !NON_REPORTABLE_KINDS.has(kind);

const CREDENTIAL_KEY_PATTERN = /token|password|secret|authorization|cookie/i;
const MAX_RAW_ERROR_LENGTH = 4096;

const DIAGNOSTIC_KEYS: ReadonlySet<string> = new Set([
  'name',
  'code',
  'type',
  'result',
  'message',
  'filename',
  'lineno',
  'colno',
  'status',
  'statusText',
]);

const getRawErrorLabel = (error: unknown): string => {
  if (error === null || typeof error !== 'object') {
    return typeof error;
  }
  return Object.prototype.toString.call(error);
};

const safeStringify = (value: unknown): string => {
  const seen = new WeakSet<object>();
  try {
    const result = JSON.stringify(value, (key, val) => {
      if (key === '') {
        return val;
      }
      if (typeof val === 'object' && val !== null) {
        if (seen.has(val)) {
          return '[Duplicate]';
        }
        seen.add(val);
        return val;
      }
      if (CREDENTIAL_KEY_PATTERN.test(key) || !DIAGNOSTIC_KEYS.has(key)) {
        return `[${typeof val}]`;
      }
      return val;
    });
    return result ?? 'undefined';
  } catch {
    try {
      return String(value);
    } catch {
      return '[unserializable]';
    }
  }
};

const truncate = (value: string): string => {
  if (value.length <= MAX_RAW_ERROR_LENGTH) {
    return value;
  }
  return `${value.slice(0, MAX_RAW_ERROR_LENGTH)}...[truncated]`;
};

export const describeRawError = (error: unknown): string =>
  `${getRawErrorLabel(error)} ${truncate(safeStringify(error))}`;
