import { AxiosError } from 'axios';
import { describe, expect, test } from 'vitest';

import { ERROR_COPY } from './copy';
import { getPageErrorCopy, toPageError } from './pageError';

const config = { timeout: 30000, url: '/v1/search/query' } as AxiosError['config'];

const timeoutError = () => new AxiosError('timeout of 30000ms exceeded', AxiosError.ECONNABORTED, config, {});

const httpError = (status: number, data: unknown = {}) =>
  new AxiosError('Request failed', String(status), config, {}, {
    data,
    status,
    statusText: '',
    headers: {},
    config,
  } as AxiosError['response']);

describe('toPageError (criterion 8)', () => {
  test('carries the classified kind across the SSR boundary', () => {
    expect(toPageError(httpError(504))).toEqual({ kind: 'gateway-timeout', status: 504 });
  });

  test('omits absent keys rather than setting them undefined, which Next.js refuses to serialize', () => {
    const pageError = toPageError(timeoutError());

    expect(Object.values(pageError)).not.toContain(undefined);
    expect(JSON.parse(JSON.stringify(pageError))).toEqual(pageError);
  });

  test('does not ship the raw upstream message to the client', () => {
    const serialized = JSON.stringify(toPageError(timeoutError()));

    expect(serialized).not.toContain('timeout of 30000ms exceeded');
    expect(serialized).not.toContain('/v1/search/query');
  });

  test('a solr field error keeps its kind but not its raw body', () => {
    const pageError = toPageError(httpError(400, { error: { msg: 'undefined field bibcod', code: 400 } }));

    expect(pageError.kind).toBe('field-not-found');
    expect(JSON.stringify(pageError)).not.toContain('undefined field');
  });

  test('an unrecognized failure still produces a renderable kind', () => {
    expect(toPageError(new Error('boom'))).toEqual({ kind: 'unknown' });
  });
});

describe('getPageErrorCopy survives a kind it does not know', () => {
  test('a kind outside the copy table falls back to the unknown copy', () => {
    const fromANewerServer = { kind: 'quota-exhausted' } as unknown as Parameters<typeof getPageErrorCopy>[0];

    expect(getPageErrorCopy(fromANewerServer)).toEqual(ERROR_COPY.unknown);
  });

  test('a known kind still gets its own copy', () => {
    expect(getPageErrorCopy({ kind: 'gateway-timeout' })).toEqual(ERROR_COPY['gateway-timeout']);
  });
});
