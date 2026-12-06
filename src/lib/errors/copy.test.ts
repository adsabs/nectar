import { describe, expect, test } from 'vitest';

import { SOLR_ERROR } from '@/lib/useSolrError';

import { ERROR_COPY, getErrorCopy } from './copy';
import { ERROR_KINDS } from './types';

const legacyKindNames = Object.keys(SOLR_ERROR)
  .filter((key) => !/^\d+$/.test(key))
  .map((key) => key.toLowerCase().replace(/_/g, '-'));

describe('error copy table (criterion 1)', () => {
  test('every member of the taxonomy it replaces survives as a kind', () => {
    expect(legacyKindNames.length).toBe(23);
    expect([...ERROR_KINDS]).toEqual(expect.arrayContaining(legacyKindNames));
  });

  test('every ErrorKind has exactly one copy entry, and no entry is orphaned', () => {
    expect([...Object.keys(ERROR_COPY)].sort()).toEqual([...ERROR_KINDS].sort());
  });

  test.each([...ERROR_KINDS])('%s has non-empty title and body', (kind) => {
    const copy = ERROR_COPY[kind];

    expect(copy.title.length).toBeGreaterThan(0);
    expect(copy.body.length).toBeGreaterThan(0);
  });

  test('no copy entry leaks the raw axios timeout string', () => {
    const rendered = [...ERROR_KINDS].map((kind) => `${ERROR_COPY[kind].title} ${ERROR_COPY[kind].body}`).join(' ');

    expect(rendered).not.toMatch(/timeout of \d+ms exceeded/);
  });
});

describe('getErrorCopy (criterion 1)', () => {
  test('names the offending field when the classifier extracted one', () => {
    const copy = getErrorCopy({ kind: 'field-not-found', field: 'bibcod' });

    expect(copy.body).toContain('bibcod');
  });

  test('degrades to generic copy when no field was extracted', () => {
    const copy = getErrorCopy({ kind: 'field-not-found' });

    expect(copy.body.length).toBeGreaterThan(0);
    expect(copy.body).not.toContain('undefined');
  });

  test('returns the table entry unchanged for kinds carrying no payload', () => {
    expect(getErrorCopy({ kind: 'gateway-timeout' })).toEqual(ERROR_COPY['gateway-timeout']);
  });
});

describe('client timeout copy states the configured budget (criterion 1)', () => {
  test('names the timeout in seconds', () => {
    expect(getErrorCopy({ kind: 'client-timeout', timeoutMs: 30000 }).body).toContain('30 seconds');
  });

  test('reads as singular at exactly one second', () => {
    expect(getErrorCopy({ kind: 'client-timeout', timeoutMs: 1000 }).body).toContain('1 second and');
  });

  test('a sub-second budget rounds up rather than claiming zero seconds', () => {
    const { body } = getErrorCopy({ kind: 'client-timeout', timeoutMs: 400 });

    expect(body).not.toContain('0 seconds');
    expect(body).toContain('1 second and');
  });

  test.each([
    ['undefined', undefined],
    ['negative', -5],
    ['infinite', Number.POSITIVE_INFINITY],
    ['not a number', Number.NaN],
  ])('a %s budget degrades to the generic body rather than printing it', (_label, timeoutMs) => {
    expect(getErrorCopy({ kind: 'client-timeout', timeoutMs })).toEqual(ERROR_COPY['client-timeout']);
  });
});
