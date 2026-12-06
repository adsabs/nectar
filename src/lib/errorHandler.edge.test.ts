import { AxiosError } from 'axios';
import { afterEach, describe, expect, test, vi } from 'vitest';

import { createErrorHandler, ErrorSource, handleError, normalizeError } from './errorHandler.edge';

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
  edgeLogger: { debug: vi.fn(), info: vi.fn(), warn: vi.fn(), error: vi.fn() },
}));

const config = { timeout: 30000, url: '/v1/search/query' } as AxiosError['config'];

const timeoutError = () => new AxiosError('timeout of 30000ms exceeded', AxiosError.ECONNABORTED, config, {});

const gatewayTimeout = () =>
  new AxiosError('Request failed', '504', config, {}, {
    data: {},
    status: 504,
    statusText: '',
    headers: {},
    config,
  } as AxiosError['response']);

const tagsSetOn = () => Object.fromEntries(scope.setTag.mock.calls.map(([key, value]) => [key, value]));

afterEach(() => {
  vi.clearAllMocks();
});

describe('edge normalizeError classification (criterion 3)', () => {
  test('a timeout carries its ErrorKind on the normalized record', () => {
    expect(normalizeError(timeoutError())).toMatchObject({ kind: 'client-timeout' });
  });

  test('a gateway timeout is classified in the edge runtime too', () => {
    expect(normalizeError(gatewayTimeout())).toMatchObject({ kind: 'gateway-timeout' });
  });

  test('an unrecognized error is classified unknown rather than left absent', () => {
    expect(normalizeError(new Error('boom'))).toMatchObject({ kind: 'unknown' });
  });
});

describe('edge normalizeError reads an error-like object fully', () => {
  test('a serialized error-like object keeps its status and url, not just its message', () => {
    const standardError = normalizeError({
      name: 'MiddlewareError',
      message: 'session init failed',
      status: 503,
      url: '/v1/accounts/bootstrap',
    });

    expect(standardError).toMatchObject({
      name: 'MiddlewareError',
      message: 'session init failed',
      statusCode: 503,
      url: '/v1/accounts/bootstrap',
    });
  });
});

describe('edge Sentry tagging and grouping (criterion 3)', () => {
  test('the ErrorKind reaches Sentry as a tag', () => {
    handleError(timeoutError(), { source: ErrorSource.MIDDLEWARE });

    expect(tagsSetOn()).toMatchObject({ errorKind: 'client-timeout' });
  });

  test('a classified error is fingerprinted on bounded values only', () => {
    handleError(timeoutError(), { source: ErrorSource.MIDDLEWARE });

    expect(scope.setFingerprint).toHaveBeenCalledWith([ErrorSource.MIDDLEWARE, 'client-timeout']);
  });

  test('the fingerprint excludes the raw message and the url', () => {
    handleError(timeoutError(), { source: ErrorSource.MIDDLEWARE });
    const [[fingerprint]] = scope.setFingerprint.mock.calls;

    expect(fingerprint.join(' ')).not.toMatch(/timeout of \d+ms exceeded/);
    expect(fingerprint.join(' ')).not.toContain('/v1/search/query');
  });

  test('an unclassified error keeps Sentry default grouping', () => {
    handleError(new Error('middleware crash'), { source: ErrorSource.MIDDLEWARE });

    expect(scope.setFingerprint).not.toHaveBeenCalled();
  });

  test('the tag and the fingerprint cannot disagree about the kind', () => {
    handleError(timeoutError(), { source: ErrorSource.MIDDLEWARE, tags: { errorKind: 'something-else' } });
    const [[fingerprint]] = scope.setFingerprint.mock.calls;

    expect(tagsSetOn().errorKind).toBe('client-timeout');
    expect(tagsSetOn().errorKind).toBe(fingerprint[1]);
  });
});

describe('edge caller overrides for Sentry grouping', () => {
  test('a caller-supplied fingerprint still wins', () => {
    handleError(timeoutError(), { source: ErrorSource.MIDDLEWARE, fingerprint: ['deliberate'] });

    expect(scope.setFingerprint).toHaveBeenCalledTimes(1);
    expect(scope.setFingerprint).toHaveBeenCalledWith(['deliberate']);
  });
});

describe('edge handler agrees with the node handler (criterion 3)', () => {
  const extrasSetOn = () => Object.fromEntries(scope.setExtra.mock.calls.map(([key, value]) => [key, value]));
  const nsResult = () => ({ name: 'NS_ERROR_NOT_INITIALIZED', message: '' } as unknown as Error);

  test('createErrorHandler merges its default options with per-call options', () => {
    const handle = createErrorHandler({ source: ErrorSource.MIDDLEWARE, context: { module: 'edge' } });
    const standardError = handle(timeoutError(), { context: { route: '/search' } });

    expect(standardError.source).toBe(ErrorSource.MIDDLEWARE);
    expect(standardError.context).toMatchObject({ module: 'edge', route: '/search' });
  });

  test('a thrown non-Error carries its name into the captured message, as on the client', () => {
    handleError(nsResult(), { source: ErrorSource.MIDDLEWARE });

    expect(captureMessage).toHaveBeenCalledWith('NS_ERROR_NOT_INITIALIZED: Unknown error');
  });

  test('a thrown non-Error groups on its name, as on the client', () => {
    handleError(nsResult(), { source: ErrorSource.MIDDLEWARE });

    expect(scope.setFingerprint).toHaveBeenCalledWith([ErrorSource.MIDDLEWARE, 'NS_ERROR_NOT_INITIALIZED']);
  });

  test('a thrown non-Error carries its raw shape, as on the client', () => {
    handleError({ name: 'ObjectError', code: 'EDGE_FAIL' }, { source: ErrorSource.MIDDLEWARE });

    expect(extrasSetOn().rawError).toContain('EDGE_FAIL');
  });

  test('a rate limit is not reported from the edge either', () => {
    handleError(
      new AxiosError('Request failed', '429', config, {}, {
        data: {},
        status: 429,
        statusText: '',
        headers: {},
        config,
      } as AxiosError['response']),
      { source: ErrorSource.MIDDLEWARE },
    );

    expect(captureException).not.toHaveBeenCalled();
    expect(captureMessage).not.toHaveBeenCalled();
  });
});
