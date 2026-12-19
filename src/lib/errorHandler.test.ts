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

  test('the tag and the fingerprint cannot disagree about the kind', () => {
    handleError(timeoutError(), { source: ErrorSource.API, tags: { errorKind: 'something-else' } });
    const [[fingerprint]] = scope.setFingerprint.mock.calls;

    expect(tagsSetOn().errorKind).toBe('client-timeout');
    expect(tagsSetOn().errorKind).toBe(fingerprint[1]);
  });
});

describe('caller overrides for Sentry grouping', () => {
  test('a caller-supplied fingerprint still wins', () => {
    handleError(timeoutError(), { source: ErrorSource.API, fingerprint: ['deliberate'] });

    expect(scope.setFingerprint).toHaveBeenCalledTimes(1);
    expect(scope.setFingerprint).toHaveBeenCalledWith(['deliberate']);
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

describe('a thrown non-Error stays filterable and groupable', () => {
  const nsResult = () => ({ name: 'NS_ERROR_NOT_INITIALIZED', message: '' } as unknown as Error);
  const ownScript = `${window.location.origin}/_next/static/chunks/main.js`;

  test('the captured message carries the error name, so ignoreErrors can match on it', () => {
    handleWindowError(nsResult(), ownScript);

    expect(captureMessage).toHaveBeenCalledWith('NS_ERROR_NOT_INITIALIZED: Unknown error');
  });

  test('it groups on the name, not the collapsed Unknown error message', () => {
    handleWindowError(nsResult(), ownScript);

    expect(scope.setFingerprint).toHaveBeenCalledWith([ErrorSource.WINDOW, 'NS_ERROR_NOT_INITIALIZED']);
  });

  test('two different non-Errors do not share a fingerprint', () => {
    handleWindowError(nsResult(), ownScript);
    handleWindowError({ name: 'ObjectError', message: '' } as unknown as Error, ownScript);
    const [first, second] = scope.setFingerprint.mock.calls.map(([value]) => value.join(' '));

    expect(first).not.toBe(second);
  });

  test('a real Error is still captured as an exception and keeps default grouping', () => {
    handleWindowError(new Error('render crash'), ownScript);

    expect(captureException).toHaveBeenCalledTimes(1);
    expect(captureMessage).not.toHaveBeenCalled();
    expect(scope.setFingerprint).not.toHaveBeenCalled();
  });
});

describe('third-party script errors are not reported', () => {
  test('a failure inside a third-party script never reaches Sentry', () => {
    handleWindowError(
      { name: 'NS_ERROR_NOT_INITIALIZED', message: '' } as unknown as Error,
      'https://www.gstatic.com/recaptcha/releases/abc/recaptcha__en.js',
    );

    expect(captureMessage).not.toHaveBeenCalled();
    expect(captureException).not.toHaveBeenCalled();
  });

  test('a browser extension script is third-party too', () => {
    handleWindowError(new Error('extension blew up'), 'moz-extension://abc/content.js');

    expect(captureException).not.toHaveBeenCalled();
  });

  test('our own bundle is still reported', () => {
    handleWindowError(new Error('real bug'), `${window.location.origin}/_next/static/chunks/main.js`);

    expect(captureException).toHaveBeenCalledTimes(1);
  });

  test('an unattributable error is reported rather than silently dropped', () => {
    handleWindowError(new Error('Script error.'), undefined);

    expect(captureException).toHaveBeenCalledTimes(1);
  });

  test('the normalized record is still returned to the caller when Sentry is skipped', () => {
    const standardError = handleWindowError(new Error('third party'), 'https://www.gstatic.com/x.js');

    expect(standardError.source).toBe(ErrorSource.WINDOW);
  });
});

describe('a thrown value with hostile getters cannot escape the handler', () => {
  test.each([
    [
      'message',
      {
        get message(): string {
          throw new Error('m');
        },
      },
    ],
    [
      'name',
      {
        get name(): string {
          throw new Error('n');
        },
      },
    ],
    [
      'stack on an axios-shaped value',
      {
        isAxiosError: true,
        get stack(): string {
          throw new Error('s');
        },
      },
    ],
    [
      'response on an axios-shaped value',
      {
        isAxiosError: true,
        get response(): unknown {
          throw new Error('r');
        },
      },
    ],
    [
      'config on an axios-shaped value',
      {
        isAxiosError: true,
        get config(): unknown {
          throw new Error('c');
        },
      },
    ],
  ])('a throwing %s getter still reports rather than killing the listener', (_label, hostile) => {
    expect(() => handleError(hostile, { source: ErrorSource.WINDOW })).not.toThrow();
  });

  test('the unreadable value is still reported, not silently dropped', () => {
    handleError(
      {
        get message(): string {
          throw new Error('m');
        },
      },
      { source: ErrorSource.WINDOW },
    );

    expect(captureMessage).toHaveBeenCalledTimes(1);
  });

  test('a throwing getter degrades to the object fallback rather than the unreadable one', () => {
    const standardError = normalizeError({
      get message(): string {
        throw new Error('m');
      },
    });

    expect(standardError.name).toBe('ObjectError');
    expect(standardError.kind).toBe('unknown');
  });

  test('an axios-shaped value with hostile reads still normalizes, rather than falling back', () => {
    const standardError = normalizeError({
      isAxiosError: true,
      get config(): unknown {
        throw new Error('c');
      },
    });

    expect(standardError.name).toBe('APIError');
  });

  test('a value that defeats normalization entirely is named and records why', () => {
    const standardError = normalizeError({
      get isAxiosError(): boolean {
        throw new Error('shape probe exploded');
      },
    });

    expect(standardError.name).toBe('UnreadableError');
    expect(standardError.kind).toBe('unknown');
    expect(String(standardError.context?.normalizationFailure)).toContain('shape probe exploded');
  });
});

describe('an API rate limit is not an application error', () => {
  const rateLimited = () =>
    new AxiosError('Request failed with status code 429', 'ERR_BAD_REQUEST', config as AxiosError['config'], {}, {
      status: 429,
      data: {},
      statusText: 'Too Many Requests',
      headers: {},
      config: config as AxiosError['config'],
    } as AxiosError['response']);

  test('a 429 is classified too-many-requests', () => {
    expect(normalizeError(rateLimited())).toMatchObject({ kind: 'too-many-requests' });
  });

  test('a 429 never reaches Sentry', () => {
    handleAPIError(rateLimited(), '/v1/search/query');

    expect(captureException).not.toHaveBeenCalled();
    expect(captureMessage).not.toHaveBeenCalled();
  });

  test('a 429 is still returned to the caller so the UI can render copy for it', () => {
    const standardError = handleAPIError(rateLimited(), '/v1/search/query');

    expect(standardError.kind).toBe('too-many-requests');
    expect(standardError.statusCode).toBe(429);
  });

  test('a 500 from the same endpoint is still reported', () => {
    const serverError = new AxiosError(
      'Request failed with status code 500',
      'ERR_BAD_RESPONSE',
      config as AxiosError['config'],
      {},
      {
        status: 500,
        data: {},
        statusText: 'Internal Server Error',
        headers: {},
        config: config as AxiosError['config'],
      } as AxiosError['response'],
    );

    handleAPIError(serverError, '/v1/search/query');

    expect(captureException).toHaveBeenCalledTimes(1);
  });
});

describe('a non-Error carries its raw shape for diagnosis', () => {
  const extrasSetOn = () => Object.fromEntries(scope.setExtra.mock.calls.map(([key, value]) => [key, value]));

  test('diagnostic keys keep their values, so a collapsed message stays diagnosable', () => {
    handleError({ name: 'NS_ERROR_NOT_INITIALIZED', code: 2147500879 }, { source: ErrorSource.WINDOW });

    expect(extrasSetOn().rawError).toContain('NS_ERROR_NOT_INITIALIZED');
    expect(extrasSetOn().rawError).toContain('2147500879');
  });

  test('a key outside the diagnostic set keeps its type and loses its value', () => {
    handleError({ name: 'ObjectError', email: 'someone@example.org' }, { source: ErrorSource.WINDOW });

    expect(extrasSetOn().rawError).not.toContain('someone@example.org');
    expect(extrasSetOn().rawError).toContain('[string]');
  });

  test('a credential does not reach Sentry under a top-level key', () => {
    handleError({ name: 'ObjectError', authorization: 'Bearer hunter2' }, { source: ErrorSource.WINDOW });

    expect(extrasSetOn().rawError).not.toContain('hunter2');
  });

  test('a credential inside an object under a diagnostic key does not reach Sentry', () => {
    handleError({ name: 'ObjectError', message: { authorization: 'Bearer hunter2' } }, { source: ErrorSource.WINDOW });

    expect(extrasSetOn().rawError).not.toContain('hunter2');
    expect(extrasSetOn().rawError).toContain('message=[object]');
  });

  test('a credential nested arbitrarily deep does not reach Sentry', () => {
    handleError(
      { name: 'ObjectError', result: { inner: { authorization: 'Bearer hunter2' } } },
      { source: ErrorSource.WINDOW },
    );

    expect(extrasSetOn().rawError).not.toContain('hunter2');
  });

  test('a long diagnostic value is bounded on its own, not after the whole object', () => {
    handleError({ name: 'ObjectError', message: 'x'.repeat(5000) }, { source: ErrorSource.WINDOW });

    expect(extrasSetOn().rawError).toContain('[truncated]');
    expect(String(extrasSetOn().rawError).length).toBeLessThan(1000);
  });

  test('the object type survives, so the shape stays identifiable', () => {
    handleError({ name: 'ObjectError' }, { source: ErrorSource.WINDOW });

    expect(extrasSetOn().rawError).toContain('[object Object]');
  });

  test('a cyclic value does not throw', () => {
    const cyclic: Record<string, unknown> = { name: 'ObjectError' };
    cyclic.self = cyclic;

    expect(() => handleError(cyclic, { source: ErrorSource.WINDOW })).not.toThrow();
  });

  test('a real Error gets no raw value, since it already has a stack', () => {
    handleError(new Error('boom'), { source: ErrorSource.WINDOW });

    expect(extrasSetOn()).not.toHaveProperty('rawError');
  });
});

describe('suppression is an option, not a context value', () => {
  test('skipSentry as a top-level option suppresses the report', () => {
    handleError(timeoutError(), { source: ErrorSource.API, skipSentry: true });

    expect(captureException).not.toHaveBeenCalled();
    expect(captureMessage).not.toHaveBeenCalled();
  });

  test('skipSentry buried in context does not suppress, so callers cannot smuggle it', () => {
    handleError(timeoutError(), { source: ErrorSource.API, context: { skipSentry: true } });

    expect(captureException).toHaveBeenCalledTimes(1);
  });

  test('handleAPIError puts its third argument in context, so it cannot carry suppression', () => {
    handleAPIError(timeoutError(), '/v1/search/query', { skipSentry: true });

    expect(captureException).toHaveBeenCalledTimes(1);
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
