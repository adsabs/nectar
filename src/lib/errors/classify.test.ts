import { AxiosError } from 'axios';
import { describe, expect, test } from 'vitest';

import { classifyError } from './classify';

const config = { timeout: 30000, url: '/v1/search/query' };

const transportError = (code: string, message = 'request failed') =>
  new AxiosError(message, code, config as AxiosError['config'], {});

const httpError = (status: number, data: unknown = {}, message = 'Request failed') =>
  new AxiosError(message, String(status), config as AxiosError['config'], {}, {
    data,
    status,
    statusText: '',
    headers: {},
    config: config as AxiosError['config'],
  } as AxiosError['response']);

const solrBody = (msg: string, code = 400) => ({ error: { msg, code } });

describe('classifyError transport failures (criterion 2)', () => {
  test('a client timeout, a 408 and a 504 are three distinct kinds, none of them unknown', () => {
    const kinds = [
      classifyError(transportError(AxiosError.ECONNABORTED, 'timeout of 30000ms exceeded')).kind,
      classifyError(httpError(408)).kind,
      classifyError(httpError(504)).kind,
    ];

    expect(new Set(kinds).size).toBe(3);
    expect(kinds).not.toContain('unknown');
  });

  test('ECONNABORTED with no response is a client timeout', () => {
    const error = classifyError(transportError(AxiosError.ECONNABORTED, 'timeout of 30000ms exceeded'));

    expect(error.kind).toBe('client-timeout');
  });

  test('ETIMEDOUT with no response is also a client timeout', () => {
    expect(classifyError(transportError(AxiosError.ETIMEDOUT)).kind).toBe('client-timeout');
  });

  test('408 is a request timeout, distinct from a client timeout', () => {
    expect(classifyError(httpError(408)).kind).toBe('request-timeout');
  });

  test('504 is a gateway timeout, distinct from a client timeout', () => {
    expect(classifyError(httpError(504)).kind).toBe('gateway-timeout');
  });

  test('a network failure is not reported as a timeout', () => {
    const error = classifyError(transportError(AxiosError.ERR_NETWORK, 'Network Error'));

    expect(error.kind).toBe('network-error');
  });

  test('a cancellation is classified so it is never shown as a failure', () => {
    expect(classifyError(transportError(AxiosError.ERR_CANCELED, 'canceled')).kind).toBe('canceled');
  });

  test('the client timeout carries the configured duration from the request config', () => {
    const error = classifyError(transportError(AxiosError.ECONNABORTED, 'timeout of 30000ms exceeded'));

    expect(error).toMatchObject({ kind: 'client-timeout', timeoutMs: 30000 });
  });
});

describe('classifyError precedence (criterion 2)', () => {
  test('a 504 whose body reads like a syntax error stays a gateway timeout', () => {
    const error = classifyError(httpError(504, solrBody('org.apache.solr.search.SyntaxError: Cannot parse')));

    expect(error.kind).toBe('gateway-timeout');
  });

  test('the response status outranks a conflicting Solr body code', () => {
    const error = classifyError(httpError(400, solrBody('an unrecognized backend complaint', 503)));

    expect(error.kind).toBe('bad-request');
  });

  test('a version conflict is classified from its body even though 409 maps generically', () => {
    const error = classifyError(httpError(409, solrBody('version conflict for doc X expected=1 actual=2', 409)));

    expect(error.kind).toBe('version-conflict');
  });

  test('an unrecognized body on 409 still falls back to the generic conflict kind', () => {
    expect(classifyError(httpError(409, solrBody('something else entirely', 409))).kind).toBe('conflict');
  });
});

describe('classifyError across a serialization boundary (criterion 2)', () => {
  test('an axios error that has been through JSON still classifies', () => {
    const serialized: unknown = JSON.parse(JSON.stringify(httpError(504)));

    expect(classifyError(serialized).kind).toBe('gateway-timeout');
  });

  test('a serialized client timeout is not downgraded to unknown', () => {
    const serialized: unknown = JSON.parse(
      JSON.stringify(transportError(AxiosError.ECONNABORTED, 'timeout of 30000ms exceeded')),
    );

    expect(classifyError(serialized).kind).toBe('client-timeout');
  });

  test('a serialized plain Error is not mistaken for an axios error', () => {
    const serialized: unknown = JSON.parse(JSON.stringify({ name: 'Error', message: 'boom', status: 504 }));

    expect(classifyError(serialized).kind).toBe('unknown');
  });

  test('a specific range-syntax message is not swallowed by the generic syntax pattern', () => {
    const error = classifyError(httpError(400, solrBody("SyntaxError: expected 'TO' in range query")));

    expect(error.kind).toBe('bad-range-syntax');
  });

  test.each([
    ["org.apache.solr.search.SyntaxError: Cannot parse 'a OR b': too many boolean clauses", 'too-many-boolean-clauses'],
    ['org.apache.solr.search.SyntaxError: Local params must end with }', 'local-params-syntax'],
    ["org.apache.solr.search.SyntaxError: Unknown query parser 'xyz'", 'unknown-query-parser'],
    ['org.apache.solr.search.SyntaxError: Unknown function foo in FunctionQuery', 'undefined-function'],
    ['org.apache.solr.search.SyntaxError: Invalid date string: 2020-13-45', 'invalid-date'],
    ['org.apache.solr.search.SyntaxError: Invalid number: abc', 'invalid-number'],
  ])('Solr wraps %s, and the specific kind still wins', (msg, expected) => {
    expect(classifyError(httpError(400, solrBody(msg))).kind).toBe(expected);
  });
});

describe('classifyError Solr bodies (criterion 2)', () => {
  test('an undefined field is classified and the field name extracted', () => {
    const error = classifyError(httpError(400, solrBody('undefined field bibcod')));

    expect(error).toMatchObject({ kind: 'field-not-found', field: 'bibcod' });
  });

  test('a malformed Solr body does not throw and does not claim a false kind', () => {
    const error = classifyError(httpError(400, { error: { msg: 42, code: 'nonsense' } }));

    expect(error.kind).toBe('bad-request');
  });

  test('a bad sort field is classified and the field name extracted', () => {
    const error = classifyError(httpError(400, solrBody("sort param field can't be found: citation_count")));

    expect(error).toMatchObject({ kind: 'sort-field-not-found', field: 'citation_count' });
  });

  test('an object whose getters throw still classifies rather than escaping the handler', () => {
    const hostile = {
      isAxiosError: true,
      get message(): string {
        throw new Error('getter blew up');
      },
    };

    expect(() => classifyError(hostile)).not.toThrow();
    expect(classifyError(hostile).kind).toBe('unknown');
  });

  test('a rate limit keeps its own kind rather than a generic client error', () => {
    expect(classifyError(httpError(429)).kind).toBe('too-many-requests');
  });
});

describe('classifyError non-axios input (criterion 2)', () => {
  test('a plain Error is unknown rather than a fabricated kind', () => {
    expect(classifyError(new Error('boom')).kind).toBe('unknown');
  });

  test('null and undefined classify without throwing', () => {
    expect(classifyError(null).kind).toBe('unknown');
    expect(classifyError(undefined).kind).toBe('unknown');
  });

  test('the original message is preserved for diagnostics', () => {
    const error = classifyError(transportError(AxiosError.ECONNABORTED, 'timeout of 30000ms exceeded'));

    expect(error.originalMessage).toBe('timeout of 30000ms exceeded');
  });
});

describe('classifyError keeps the solr complaint for diagnostics (criterion 2)', () => {
  test('a body matching no pattern still carries its message, not the axios summary', () => {
    const error = classifyError(
      httpError(400, solrBody('novel backend complaint'), 'Request failed with status code 400'),
    );

    expect(error.kind).toBe('bad-request');
    expect(error.originalMessage).toBe('novel backend complaint');
  });

  test('an authoritative status does not discard the body message', () => {
    const error = classifyError(
      httpError(429, solrBody('rate limit exceeded for this token', 429), 'Request failed with status code 429'),
    );

    expect(error.kind).toBe('too-many-requests');
    expect(error.originalMessage).toBe('rate limit exceeded for this token');
  });

  test('without a solr body the axios message is still used', () => {
    const error = classifyError(httpError(500, {}, 'Request failed with status code 500'));

    expect(error.kind).toBe('server-error');
    expect(error.originalMessage).toBe('Request failed with status code 500');
  });
});
