import { MockedRequest } from 'msw';
import { AxiosError } from 'axios';
import { beforeEach, describe, expect, Mock, test, TestContext } from 'vitest';
import { QueryFunctionContext, QueryKey } from '@tanstack/react-query';
import api from '@/api/api';
import { ApiTargets } from '@/api/models';
import { createServerListenerMocks } from '@/test-utils';
import { fetchSearch, SEARCH_NAMESPACES, searchKeys, shouldRetrySearch } from '@/api/search/search';

const mockUserData = {
  username: 'anonymous@ads',
  access_token: 'foo_access_token',
  anonymous: true,
  expires_at: '99999999999999999',
};

const queryContext = (queryKey: QueryKey, meta: Record<string, unknown>): QueryFunctionContext => ({
  queryKey,
  meta,
  signal: new AbortController().signal,
});

const requestsTo = (onRequest: Mock, pathname: string): MockedRequest[] =>
  onRequest.mock.calls.map((call) => call[0] as MockedRequest).filter((request) => request.url.pathname === pathname);

beforeEach(() => {
  localStorage.clear();
  api.reset();
  api.setUserData(mockUserData);
});

test('the tag comes from the query key namespace', async ({ server }: TestContext) => {
  const { onRequest: onReq } = createServerListenerMocks(server);

  await fetchSearch(
    queryContext(searchKeys.citations({ bibcode: '2021ApJ...123..456A' }), {
      params: { q: 'citations(identifier:"2021ApJ...123..456A")', fl: ['bibcode'], rows: 10 },
    }),
  );

  const [request] = requestsTo(onReq, ApiTargets.SEARCH);
  expect(request.url.searchParams.get('ui_tag')).toEqual('search/citations');
});

test('a namespaced key emits its namespace', async ({ server }: TestContext) => {
  const { onRequest: onReq } = createServerListenerMocks(server);

  await fetchSearch(
    queryContext(searchKeys.primary({ q: 'star' }, SEARCH_NAMESPACES.settingsExportSample), {
      params: { q: 'star', fl: ['bibcode'], rows: 1 },
    }),
  );

  const [request] = requestsTo(onReq, ApiTargets.SEARCH);
  expect(request.url.searchParams.get('ui_tag')).toEqual('settings/export-sample');
});

test('a hand-built key with no string namespace emits no tag', async ({ server }: TestContext) => {
  const { onRequest: onReq } = createServerListenerMocks(server);

  await fetchSearch(queryContext([{ q: 'star' }], { params: { q: 'star', fl: ['bibcode'], rows: 10 } }));

  const [request] = requestsTo(onReq, ApiTargets.SEARCH);
  expect(request.url.searchParams.get('ui_tag')).toBeNull();
});

test('a key built outside the vocabulary emits no tag rather than leaking it', async ({ server }: TestContext) => {
  const { onRequest: onReq } = createServerListenerMocks(server);
  const bibcode = '2021ApJ...123..456A';

  await fetchSearch(queryContext([bibcode, { rows: 1 }], { params: { q: `identifier:"${bibcode}"`, rows: 1 } }));

  const [request] = requestsTo(onReq, ApiTargets.SEARCH);
  expect(request.url.searchParams.get('ui_tag')).toBeNull();
});

test('an untrusted ui_tag in the params is dropped, not forwarded to Solr', async ({ server }: TestContext) => {
  const { onRequest: onReq } = createServerListenerMocks(server);

  // Hand-built key resolves no tag, so nothing overwrites the URL's ui_tag.
  await fetchSearch(
    queryContext([{ q: 'star' }], {
      params: { q: 'star', rows: 10, ui_tag: '2021ApJ...123..456A' },
    }),
  );

  const [request] = requestsTo(onReq, ApiTargets.SEARCH);
  expect(request.url.searchParams.get('ui_tag')).toBeNull();
});

describe('shouldRetrySearch (criterion 5)', () => {
  const config = { timeout: 30000, url: '/v1/search/query' } as AxiosError['config'];

  const transport = (code: string) => new AxiosError('request failed', code, config, {});

  const withStatus = (status: number) =>
    new AxiosError('Request failed', String(status), config, {}, {
      data: {},
      status,
      statusText: '',
      headers: {},
      config,
    } as AxiosError['response']);

  test('a timed-out request is not retried, so the user waits one timeout not two', () => {
    expect(shouldRetrySearch(0, transport(AxiosError.ECONNABORTED))).toBe(false);
    expect(shouldRetrySearch(0, transport(AxiosError.ETIMEDOUT))).toBe(false);
  });

  test('a transient network failure IS retried once, since a blip may clear', () => {
    expect(shouldRetrySearch(0, transport(AxiosError.ERR_NETWORK))).toBe(true);
  });

  test('a network failure is not retried past the cap', () => {
    expect(shouldRetrySearch(1, transport(AxiosError.ERR_NETWORK))).toBe(false);
  });

  test('a cancelled request is not retried', () => {
    expect(shouldRetrySearch(0, transport(AxiosError.ERR_CANCELED))).toBe(false);
  });

  test('a genuine server error is still retried once', () => {
    expect(shouldRetrySearch(0, withStatus(500))).toBe(true);
  });

  test('it still gives up after the first retry', () => {
    expect(shouldRetrySearch(1, withStatus(500))).toBe(false);
  });

  test('a request timeout is not retried, so 408 costs one window not two', () => {
    expect(shouldRetrySearch(0, withStatus(408))).toBe(false);
  });

  test('a gateway timeout is not retried, so 504 costs one window not two', () => {
    expect(shouldRetrySearch(0, withStatus(504))).toBe(false);
  });

  test('a bad request is still not retried', () => {
    expect(shouldRetrySearch(0, withStatus(400))).toBe(false);
  });

  test('a rate limit is still not retried, so the daily quota is not burned', () => {
    expect(shouldRetrySearch(0, withStatus(429))).toBe(false);
  });

  test('a non-axios error is not retried', () => {
    expect(shouldRetrySearch(0, new Error('boom'))).toBe(false);
  });
});
