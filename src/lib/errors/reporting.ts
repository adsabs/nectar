import type { ErrorKind } from './types';

const NON_REPORTABLE_KINDS: ReadonlySet<ErrorKind> = new Set<ErrorKind>(['too-many-requests']);

export const isReportableKind = (kind: ErrorKind): boolean => !NON_REPORTABLE_KINDS.has(kind);

export const readProperty = (value: unknown, key: string): unknown => {
  if (typeof value !== 'object' || value === null) {
    return undefined;
  }
  try {
    return (value as Record<string, unknown>)[key];
  } catch {
    return undefined;
  }
};

const DIAGNOSTIC_KEYS = [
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
] as const;

const MAX_VALUE_LENGTH = 256;

const describeValue = (value: unknown): string => {
  if (typeof value === 'string') {
    return value.length <= MAX_VALUE_LENGTH ? value : `${value.slice(0, MAX_VALUE_LENGTH)}...[truncated]`;
  }
  if (typeof value === 'number' || typeof value === 'boolean') {
    return String(value);
  }
  return `[${typeof value}]`;
};

const describeLabel = (error: unknown): string => {
  if (error === null || typeof error !== 'object') {
    return typeof error;
  }
  try {
    return Object.prototype.toString.call(error);
  } catch {
    return 'object';
  }
};

const MAX_SUMMARISED_KEYS = 20;

const ownKeys = (error: unknown): string[] => {
  try {
    return Object.keys(error as object);
  } catch {
    return [];
  }
};

export const describeRawError = (error: unknown): string => {
  const label = describeLabel(error);
  if (typeof error !== 'object' || error === null) {
    return label;
  }

  const diagnostic = new Set<string>(DIAGNOSTIC_KEYS);
  const fields: string[] = [];

  for (const key of DIAGNOSTIC_KEYS) {
    const value = readProperty(error, key);
    if (value !== undefined) {
      fields.push(`${key}=${describeValue(value)}`);
    }
  }

  for (const key of ownKeys(error)
    .filter((key) => !diagnostic.has(key))
    .slice(0, MAX_SUMMARISED_KEYS)) {
    fields.push(`${key}=[${typeof readProperty(error, key)}]`);
  }

  return fields.length > 0 ? `${label} ${fields.join(' ')}` : label;
};

interface GroupingInput {
  source: string;
  kind: ErrorKind;
  name: string;
}

export const sentryFingerprint = (
  callerSupplied: string[] | undefined,
  { source, kind, name }: GroupingInput,
  reportableAsException: boolean,
): string[] | undefined => {
  if (callerSupplied) {
    return callerSupplied;
  }
  if (kind !== 'unknown') {
    return [source, kind];
  }
  if (!reportableAsException) {
    return [source, name];
  }
  return undefined;
};

export const sentryMessage = ({ name, message }: { name: string; message: string }): string => `${name}: ${message}`;
