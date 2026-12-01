import { AxiosError } from 'axios';
import { afterEach, describe, expect, test, vi } from 'vitest';

import { ErrorSource, handleAPIError, handleError, normalizeError } from './errorHandler';

const { scope, captureException, captureMessage } = vi.hoisted(() => ({
  scope: {
    setUser: vi.fn(),
    setLevel: vi.fn(),
    setTag: vi.fn(),
    setExtra: vi.fn(),
    setFingerprint: vi.fn(),
  },
  captureException: vi.fn(),
  captureMessage: vi.fn(),
}));

vi.mock('@sentry/nextjs', () => ({
  withScope: (callback: (s: typeof scope) => void) => callback(scope),
  captureException,
  captureMessage,
}));

vi.mock('@/logger', () => ({
  logger: { debug: vi.fn(), info: vi.fn(), warn: vi.fn(), error: vi.fn() },
}));

const config = { timeout: 30000, url: '/v1/search/query' };

const timeoutError = () =>
  new AxiosError('timeout of 30000ms exceeded', AxiosError.ECONNABORTED, config as AxiosError['config'], {});

const tagsSetOn = () => Object.fromEntries(scope.setTag.mock.calls.map(([key, value]) => [key, value]));

afterEach(() => {
  vi.clearAllMocks();
});

describe('normalizeError classification (criterion 3)', () => {
  test('a timeout carries its ErrorKind on the normalized record', () => {
    expect(normalizeError(timeoutError())).toMatchObject({ kind: 'client-timeout' });
  });

  test('an unrecognized error is classified unknown rather than left absent', () => {
    expect(normalizeError(new Error('boom'))).toMatchObject({ kind: 'unknown' });
  });
});

describe('Sentry tagging (criterion 3)', () => {
  test('the ErrorKind reaches Sentry as a tag', () => {
    handleAPIError(timeoutError(), '/v1/search/query');

    expect(tagsSetOn()).toMatchObject({ errorKind: 'client-timeout' });
  });
});

describe('Sentry grouping (criterion 3)', () => {
  test('a classified error is fingerprinted on bounded values only', () => {
    handleAPIError(timeoutError(), '/v1/search/query');

    expect(scope.setFingerprint).toHaveBeenCalledWith([ErrorSource.API, 'client-timeout']);
  });

  test('the fingerprint excludes the raw message, so one timeout groups with another', () => {
    handleAPIError(timeoutError(), '/v1/search/query');
    const [[fingerprint]] = scope.setFingerprint.mock.calls;

    expect(fingerprint.join(' ')).not.toMatch(/timeout of \d+ms exceeded/);
    expect(fingerprint.join(' ')).not.toContain('/v1/search/query');
  });

  test('an unclassified error keeps Sentry default grouping, so crashes stay distinct', () => {
    handleError(new Error('some render crash'), { source: ErrorSource.ERROR_BOUNDARY });

    expect(scope.setFingerprint).not.toHaveBeenCalled();
  });

  test('a caller-supplied fingerprint still wins', () => {
    handleError(timeoutError(), { source: ErrorSource.API, fingerprint: ['deliberate'] });

    expect(scope.setFingerprint).toHaveBeenCalledTimes(1);
    expect(scope.setFingerprint).toHaveBeenCalledWith(['deliberate']);
  });

  test('the tag and the fingerprint cannot disagree about the kind', () => {
    handleError(timeoutError(), { source: ErrorSource.API, tags: { errorKind: 'something-else' } });
    const [[fingerprint]] = scope.setFingerprint.mock.calls;

    expect(tagsSetOn().errorKind).toBe('client-timeout');
    expect(tagsSetOn().errorKind).toBe(fingerprint[1]);
  });
});
