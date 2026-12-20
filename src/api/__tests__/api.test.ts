import api, { ApiRequestConfig } from '@/api/api';
import { APP_STORAGE_KEY } from '@/store';
import { createServerListenerMocks } from '@/test-utils';
import { rest } from 'msw';
import { map, path, pipe } from 'ramda';
import { afterEach, beforeEach, describe, expect, Mock, test, TestContext, vi } from 'vitest';
import { IBootstrapPayload } from '@/api/user/types';
import { ApiTargets } from '@/api/models';

global.alert = vi.fn();

const API_USER = '/api/user';

const mockUserData: Pick<IBootstrapPayload, 'username' | 'access_token' | 'anonymous' | 'expires_at'> = {
  username: 'anonymous@ads',
  access_token: 'foo_access_token',
  anonymous: true,
  expires_at: '99999999999999999',
};
const invalidMockUserData: Pick<IBootstrapPayload, 'username' | 'access_token' | 'anonymous' | 'expires_at'> = {
  username: 'anonymous@ads',
  access_token: '',
  anonymous: true,
  expires_at: '',
};

const testHandlerWith200 = rest.get('*test', (_, res, ctx) => {
  return res(ctx.status(200), ctx.json({ ok: true }));
});

const testHandlerWith401 = rest.get('*test', (_, res, ctx) =>
  res(ctx.status(401), ctx.json({ message: 'User unauthorized' })),
);

const testRequest = (params?: Record<string, string>, config: Partial<ApiRequestConfig> = {}) =>
  api.request({
    method: 'GET',
    params,
    url: '/test',
    ...config,
  });

const urls = pipe<[Mock], Record<string, unknown>[], string[]>(
  path(['mock', 'calls']),
  map(path(['0', 'url', 'pathname'])),
);

const dig = (paths: string[]) =>
  pipe<[Mock], Record<string, unknown>[], string[]>(path(['mock', 'calls']), map(path(['0', ...paths])));

beforeEach(() => {
  localStorage.clear();
  api.reset();
});

test('User data is found and used if set directly on api instance', async ({ server }: TestContext) => {
  const { onRequest: onReq } = createServerListenerMocks(server);
  server.use(testHandlerWith200);

  // user data can be found if
  api.setUserData({ ...mockUserData, access_token: 'from-memory' });
  await testRequest();
  expect(onReq).toHaveBeenCalledOnce();
  expect(onReq.mock.calls[0][0].headers.get('authorization')).toEqual(`Bearer from-memory`);
});

test('User data is found and used if set in local storage', async ({ server }: TestContext) => {
  const { onRequest: onReq } = createServerListenerMocks(server);
  server.use(testHandlerWith200);

  // user data located in local storage
  localStorage.setItem(
    APP_STORAGE_KEY,
    JSON.stringify({ state: { user: { ...mockUserData, access_token: 'from-local-storage' } } }),
  );
  await testRequest();
  expect(onReq).toHaveBeenCalledOnce();
  expect(onReq.mock.calls[0][0].headers.get('authorization')).toEqual(`Bearer from-local-storage`);
});

test('Attempts to get user data from server without refresh', async ({ server }: TestContext) => {
  const { onRequest: onReq } = createServerListenerMocks(server);
  server.use(testHandlerWith200);
  server.use(
    rest.get(`*${API_USER}`, (_, res, ctx) => {
      return res(ctx.status(200), ctx.json({ user: { ...mockUserData, access_token: 'from-session' } }));
    }),
  );

  await testRequest();
  expect(dig(['url', 'pathname'])(onReq)).toEqual([
    // called to get the token from the session
    API_USER,

    // continued with the regular request
    '/test',
  ]);

  expect(onReq.mock.calls[1][0].headers.get('authorization')).toBe(`Bearer from-session`);
});

test('Unauthenticated request with no previous session, will force a token refresh', async ({
  server,
}: TestContext) => {
  const { onRequest: onReq } = createServerListenerMocks(server);
  server.use(testHandlerWith200);
  server.use(
    rest.get(`*${API_USER}`, (_, res, ctx) => {
      return res.once(ctx.status(500), ctx.json({ error: 'Server Error' }));
    }),
    rest.get(`*${API_USER}`, (_, res, ctx) => {
      return res(ctx.status(200), ctx.json({ user: { ...mockUserData, access_token: 'refreshed' } }));
    }),
  );

  await testRequest();

  expect(onReq).toBeCalledTimes(3);

  expect(urls(onReq)).toStrictEqual([
    // tries to get user data from session (this will fail)
    API_USER,

    // Refreshes token via the /api/user endpoint
    API_USER,

    // sends original request
    '/test',
  ]);

  // the refresh header was added to force a new session
  expect(onReq.mock.calls[1][0].headers.get('x-refresh-token')).toEqual('1');
  expect(onReq.mock.calls[2][0].headers.get('authorization')).toEqual(`Bearer refreshed`);
});

test('Fallback to bootstrapping directly if the /api/user endpoint continuously fails', async ({
  server,
}: TestContext) => {
  const { onRequest: onReq } = createServerListenerMocks(server);
  server.use(
    testHandlerWith200,
    rest.get(`*${API_USER}`, (_, res, ctx) => res(ctx.status(500), ctx.json({ error: 'Server Error' }))),
  );

  await testRequest();

  expect(onReq).toBeCalledTimes(4);

  expect(urls(onReq)).toStrictEqual([
    // tries to get user data from session (this will fail)
    API_USER,

    // Refreshes token via the /api/user endpoint (this will fail also)
    API_USER,

    // falls back to api bootstrap call
    ApiTargets.BOOTSTRAP,

    // sends original request
    '/test',
  ]);

  // the refresh header was added to force a new session
  expect(onReq.mock.calls[1][0].headers.get('x-refresh-token')).toMatchInlineSnapshot('"1"');
  expect(onReq.mock.calls[3][0].headers.get('authorization')).toMatchInlineSnapshot('"Bearer mocked-anonymous-token"');
});

test('a crawler session does not bootstrap ordinary credentials', async ({ server }: TestContext) => {
  const { onRequest: onReq } = createServerListenerMocks(server);
  server.use(
    testHandlerWith200,
    rest.get(`*${API_USER}`, (_, res, ctx) => res(ctx.status(200), ctx.json({ isAuthenticated: false, bot: true }))),
  );

  await expect(testRequest).rejects.toThrowErrorMatchingInlineSnapshot(`[Error: Unable to obtain API access]`);

  expect(urls(onReq)).toStrictEqual([API_USER]);
});

test('a crawler session does not bootstrap after a 401 either', async ({ server }: TestContext) => {
  const { onRequest: onReq } = createServerListenerMocks(server);
  server.use(
    testHandlerWith401,
    rest.get(`*${API_USER}`, (_, res, ctx) => res(ctx.status(200), ctx.json({ isAuthenticated: false, bot: true }))),
  );

  api.setUserData(mockUserData);

  await expect(testRequest).rejects.toThrow();

  expect(urls(onReq)).toStrictEqual(['/test', API_USER]);
});

test('a crawler session does not bootstrap once /api/user stops responding', async ({ server }: TestContext) => {
  server.use(
    testHandlerWith401,
    rest.get(`*${API_USER}`, (_, res, ctx) =>
      res.once(ctx.status(200), ctx.json({ isAuthenticated: false, bot: true })),
    ),
    rest.get(`*${API_USER}`, (_, res, ctx) => res(ctx.status(500), ctx.json({ error: 'Server Error' }))),
  );

  api.setUserData(mockUserData);
  await expect(testRequest).rejects.toThrow();

  const { onRequest: onReq } = createServerListenerMocks(server);
  await expect(() => testRequest({ second: 'request' })).rejects.toThrow();

  expect(urls(onReq)).toStrictEqual([API_USER]);
});

test('passing token initially skips bootstrap', async ({ server }: TestContext) => {
  const { onRequest: onReq } = createServerListenerMocks(server);
  server.use(testHandlerWith200);
  api.setUserData(mockUserData);
  await testRequest();

  // only a single call since bootstrapping was unnecessary
  expect(onReq).toBeCalledTimes(1);
  expect(onReq.mock.calls[0][0].headers.get('authorization')).toEqual(`Bearer ${mockUserData.access_token}`);
  expect(onReq.mock.calls[0][0].headers.get('cookie')).toEqual('ads_session=test-session');
});

test('expired userdata causes bootstrap', async ({ server }: TestContext) => {
  const { onRequest: onReq } = createServerListenerMocks(server);
  server.use(testHandlerWith200);
  api.setUserData({ ...mockUserData, expires_at: '999' });
  await testRequest();

  expect(urls(onReq)).toStrictEqual([API_USER, '/test']);
});

test('401 response refreshes token properly', async ({ server }: TestContext) => {
  const { onRequest: onReq } = createServerListenerMocks(server);
  server.use(
    testHandlerWith200,
    rest.get('*test', (_, res, ctx) => {
      return res.once(ctx.status(401), ctx.json({ error: 'Not Authorized' }));
    }),
  );

  const { data } = await testRequest();
  expect(data).toEqual({ ok: true });
  expect(urls(onReq)).toStrictEqual([
    // initial bootstrap because we don't have any userData stored
    API_USER,
    '/test',
  ]);
});

test('401 does not cause infinite loop if refresh repeatedly fails', async ({ server }: TestContext) => {
  const { onRequest: onReq } = createServerListenerMocks(server);
  server.use(testHandlerWith200);
  server.use(
    rest.get('*test', (_, res, ctx) => {
      return res.once(ctx.status(401), ctx.json({ error: 'Not Authorized' }));
    }),
    rest.get(`*${API_USER}`, (_, res, ctx) => {
      return res.once(ctx.status(200), ctx.json({ user: mockUserData, isAuthenticated: false }));
    }),
    rest.get(`*${API_USER}`, (_, res, ctx) => {
      return res(ctx.status(401, 'Unauthenticated'));
    }),
    rest.get(`*${ApiTargets.BOOTSTRAP}`, (_, res, ctx) => {
      return res(ctx.status(401, 'Unauthenticated'));
    }),
  );

  await expect(testRequest).rejects.toThrowErrorMatchingInlineSnapshot(`[Error: Unable to obtain API access]`);

  expect(onReq).toBeCalledTimes(4);
  expect(urls(onReq)).toEqual([
    // initial bootstrap since we don't have userData
    API_USER,

    // this request will fail
    '/test',

    // refresh from server
    API_USER,

    // refresh directly by bootstrapping
    ApiTargets.BOOTSTRAP,
  ]);
  expect(onReq.mock.calls[2][0].headers.get('x-refresh-token')).toEqual('1');
});

/**
 * This tests the case that a request has a valid token, but for some
 * reason is still giving a 401 after refetching the token
 */
test('repeated 401s do not cause infinite loop', async ({ server }: TestContext) => {
  const { onRequest: onReq } = createServerListenerMocks(server);

  // everything returns a 401
  server.use(
    rest.get(`*${API_USER}`, (_, res, ctx) => res(ctx.status(401), ctx.json({ error: 'Not Authorized' }))),
    rest.get(`*${ApiTargets.BOOTSTRAP}`, (_, res, ctx) => res(ctx.status(401), ctx.json({ error: 'Not Authorized' }))),
    rest.get('*test', (_, res, ctx) => res(ctx.status(401), ctx.json({ message: 'Not Authorized' }))),
  );

  await expect(testRequest).rejects.toThrowError();

  expect(onReq).toBeCalledTimes(3);
  expect(urls(onReq)).toEqual([API_USER, API_USER, ApiTargets.BOOTSTRAP]);
});

test('request fails without a response body are rejected', async ({ server }: TestContext) => {
  server.use(rest.get('*test', (_, res, ctx) => res(ctx.delay('infinite'), ctx.status(400, 'error'))));

  // simulates a timeout, by aborting the request after a timeout
  const control = new AbortController();
  setTimeout(() => control.abort(), 500);
  await expect(testRequest({}, { signal: control.signal })).rejects.toThrowErrorMatchingInlineSnapshot(
    `[CanceledError: canceled]`,
  );
});

test('request rejects if the refreshed user data is not valid', async ({ server }: TestContext) => {
  server.use(
    testHandlerWith401,
    rest.get(`*${API_USER}`, (_, res, ctx) => {
      return res.once(ctx.status(200), ctx.json({ user: invalidMockUserData, isAuthenticated: false }));
    }),
    rest.get(`*${ApiTargets.BOOTSTRAP}`, (_, res, ctx) => {
      return res.once(ctx.status(200), ctx.json(invalidMockUserData));
    }),
  );
  global.localStorage.setItem(
    APP_STORAGE_KEY,
    JSON.stringify({ state: { user: { ...mockUserData, access_token: 'from-local-storage' } } }),
  );
  const { onRequest: onReq } = createServerListenerMocks(server);

  api.setUserData(mockUserData);

  await expect(testRequest).rejects.toThrowErrorMatchingInlineSnapshot(`[Error: Unable to obtain API access]`);

  // after the 401 from `test` we try to bootstrap, it's invalid so we reject
  expect(onReq).toBeCalledTimes(3);
  expect(urls(onReq)).toStrictEqual(['/test', API_USER, ApiTargets.BOOTSTRAP]);
  expect(onReq.mock.calls[1][0].headers.get('x-refresh-token')).toEqual('1');
});

test('duplicate requests are provided the same promise', async ({ server }: TestContext) => {
  const { onRequest: onReq } = createServerListenerMocks(server);
  server.use(rest.get('*test', (_, res, ctx) => res(ctx.status(200), ctx.delay(100), ctx.json({ ok: true }))));

  // fire off 100 test requests
  const prom = Promise.race(Array.from({ length: 100 }, () => testRequest()));

  // should have a single promise
  expect(Array.from(api.getPendingRequests())).toHaveLength(1);
  await prom;

  // should have been cleaned up
  expect(Array.from(api.getPendingRequests())).toHaveLength(0);

  // all the requests shared the promise, so only a single flow actually went through
  expect(urls(onReq)).toStrictEqual([API_USER, '/test']);
});

describe('production client', () => {
  const SEARCH_QUERY = '/search/query';
  const searchRequest = (q = 'star') => api.request({ method: 'GET', url: SEARCH_QUERY, params: { q } });
  const searchHits = (onReq: Mock) => urls(onReq).filter((url) => url.endsWith(SEARCH_QUERY));

  beforeEach(() => {
    vi.stubEnv('NODE_ENV', 'production');
    api.reset();
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  test('a search repeated after an identity change hits the network', async ({ server }: TestContext) => {
    const { onRequest: onReq } = createServerListenerMocks(server);
    server.use(rest.get(`*${SEARCH_QUERY}`, (_, res, ctx) => res(ctx.status(200), ctx.json({ response: {} }))));

    api.setUserData({ ...mockUserData, access_token: 'anonymous-token' });
    await searchRequest();

    api.reset();
    api.setUserData({ ...mockUserData, anonymous: false, username: 'user@ads', access_token: 'user-token' });
    await searchRequest();

    expect(searchHits(onReq)).toHaveLength(2);
    expect(onReq.mock.calls.at(-1)[0].headers.get('authorization')).toBe('Bearer user-token');
  });

  test('a search that gets a 401 then a 200 on retry resolves', async ({ server }: TestContext) => {
    const { onRequest: onReq } = createServerListenerMocks(server);
    server.use(
      rest.get(`*${SEARCH_QUERY}`, (_, res, ctx) => res.once(ctx.status(401), ctx.json({ error: 'Not Authorized' }))),
      rest.get(`*${SEARCH_QUERY}`, (_, res, ctx) => res(ctx.status(200), ctx.json({ response: { ok: true } }))),
      rest.get(`*${API_USER}`, (_, res, ctx) =>
        res(ctx.status(200), ctx.json({ user: { ...mockUserData, access_token: 'refreshed' } })),
      ),
    );

    api.setUserData(mockUserData);
    const { data } = await searchRequest('galaxy');

    expect(data).toEqual({ response: { ok: true } });
    expect(urls(onReq)).toStrictEqual([SEARCH_QUERY, API_USER, SEARCH_QUERY]);
  }, 5000);
});

describe('legacy keyval-store purge', () => {
  const spyOnLoggerDebug = async () => {
    const debug = vi.fn();
    const { logger } = await import('@/logger');
    const child = logger.child.bind(logger);
    vi.spyOn(logger, 'child').mockImplementation((...args) => Object.assign(child(...args), { debug }));
    return debug;
  };

  afterEach(() => {
    vi.unstubAllGlobals();
    Reflect.deleteProperty(globalThis, 'indexedDB');
    vi.restoreAllMocks();
    vi.resetModules();
  });

  test('deletes keyval-store once when the api module loads in the browser', async () => {
    const deleteDatabase = vi.fn(() => ({}));
    vi.stubGlobal('indexedDB', { deleteDatabase });
    vi.resetModules();

    const { default: freshApi } = await import('@/api/api');
    freshApi.reset();
    freshApi.reset();

    expect(deleteDatabase).toHaveBeenCalledOnce();
    expect(deleteDatabase).toHaveBeenCalledWith('keyval-store');
  });

  test('a failing keyval-store purge does not break the api module', async () => {
    const deleteDatabase = vi.fn(() => {
      throw new Error('SecurityError');
    });
    vi.stubGlobal('indexedDB', { deleteDatabase });
    vi.resetModules();
    const debug = await spyOnLoggerDebug();

    const { default: freshApi } = await import('@/api/api');

    expect(deleteDatabase).toHaveBeenCalledOnce();
    expect(freshApi.request).toBeTypeOf('function');
    expect(debug).toHaveBeenCalledWith(expect.anything(), expect.stringContaining('keyval-store'));
  });

  test('an indexedDB getter that throws does not break the api module', async () => {
    Object.defineProperty(globalThis, 'indexedDB', {
      configurable: true,
      get() {
        throw new DOMException('Access denied', 'SecurityError');
      },
    });
    vi.resetModules();
    const debug = await spyOnLoggerDebug();

    const { default: freshApi } = await import('@/api/api');

    expect(freshApi.request).toBeTypeOf('function');
    expect(debug).toHaveBeenCalledWith(expect.anything(), expect.stringContaining('keyval-store'));
  });

  test('logs keyval-store delete errors and blocks at debug', async () => {
    const request: { onerror?: () => void; onblocked?: () => void } = {};
    vi.stubGlobal('indexedDB', { deleteDatabase: vi.fn(() => request) });
    vi.resetModules();
    const debug = await spyOnLoggerDebug();
    await import('@/api/api');

    expect(() => {
      request.onerror?.();
      request.onblocked?.();
    }).not.toThrow();
    expect(debug).toHaveBeenCalledTimes(2);
    expect(debug.mock.calls.every(([msg]) => typeof msg === 'string' && msg.includes('keyval-store'))).toBe(true);
  });

  test('does not purge when window is undefined', async () => {
    const deleteDatabase = vi.fn(() => ({}));
    vi.stubGlobal('indexedDB', { deleteDatabase });
    vi.stubGlobal('window', undefined);
    vi.resetModules();

    await import('@/api/api');

    expect(deleteDatabase).not.toHaveBeenCalled();
  });
});
