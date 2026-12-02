import { AxiosError } from 'axios';
import { afterEach, describe, expect, test, vi } from 'vitest';

import {
  createErrorHandler,
  ErrorSource,
  wasErrorReported,
  handleAPIError,
  handleBoundaryError,
  handleError,
  handlePromiseRejection,
  handleQueryError,
  handleWindowError,
  initializeGlobalErrorHandlers,
  normalizeError,
} from './errorHandler';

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

describe('every exported entry point is covered (criterion 11)', () => {
  test('handleQueryError attributes the failure to react-query', () => {
    const standardError = handleQueryError(timeoutError(), { queryKey: 'search' });

    expect(standardError.source).toBe(ErrorSource.REACT_QUERY);
    expect(standardError.kind).toBe('client-timeout');
  });

  test('handleBoundaryError attributes the failure to a boundary and keeps the component stack', () => {
    const standardError = handleBoundaryError(new Error('render crash'), { componentStack: 'at Thing' });

    expect(standardError.source).toBe(ErrorSource.ERROR_BOUNDARY);
    expect(standardError.context).toMatchObject({ componentStack: 'at Thing' });
  });

  test('handleWindowError attributes the failure to the window and keeps the location', () => {
    const standardError = handleWindowError(new Error('global'), 'app.js', 12, 7);

    expect(standardError.source).toBe(ErrorSource.WINDOW);
    expect(standardError.context).toMatchObject({ source: 'app.js', lineno: 12, colno: 7 });
  });

  test('handlePromiseRejection attributes the failure to an unhandled rejection', () => {
    const standardError = handlePromiseRejection(timeoutError());

    expect(standardError.source).toBe(ErrorSource.PROMISE);
    expect(standardError.kind).toBe('client-timeout');
  });

  test('createErrorHandler merges its default options with per-call options', () => {
    const handle = createErrorHandler({ source: ErrorSource.SERVER, context: { module: 'ssr' } });
    const standardError = handle(timeoutError(), { context: { route: '/search' } });

    expect(standardError.source).toBe(ErrorSource.SERVER);
    expect(standardError.context).toMatchObject({ module: 'ssr', route: '/search' });
  });

  test('initializeGlobalErrorHandlers registers listeners and its cleanup removes them', () => {
    const add = vi.spyOn(window, 'addEventListener');
    const remove = vi.spyOn(window, 'removeEventListener');

    const cleanup = initializeGlobalErrorHandlers();

    expect(add.mock.calls.map(([event]) => event)).toEqual(expect.arrayContaining(['error', 'unhandledrejection']));

    cleanup();

    expect(remove.mock.calls.map(([event]) => event)).toEqual(expect.arrayContaining(['error', 'unhandledrejection']));

    add.mockRestore();
    remove.mockRestore();
  });
});

describe('the query layer marks what it reported (criterion 3)', () => {
  test('handleQueryError stamps the error so a boundary will not report it again', () => {
    const error = timeoutError();

    expect(wasErrorReported(error)).toBe(false);
    handleQueryError(error, { queryKey: 'search' });

    expect(wasErrorReported(error)).toBe(true);
  });

  test('a plain Error from a queryFn is stamped too, not just axios failures', () => {
    const error = new Error('queryFn blew up parsing json');

    handleQueryError(error);

    expect(wasErrorReported(error)).toBe(true);
  });

  test('handleBoundaryError does not stamp, so it never suppresses a later reporter', () => {
    const error = new Error('render crash');

    handleBoundaryError(error);

    expect(wasErrorReported(error)).toBe(false);
  });

  test('stamping a non-object error does not throw', () => {
    expect(() => handleQueryError('a string rejection')).not.toThrow();
    expect(wasErrorReported('a string rejection')).toBe(false);
  });
});
