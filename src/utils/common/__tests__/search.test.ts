import { describe, expect, test } from 'vitest';
import { getDefaultSortForQuery, resolveNewSearchSort } from '@/utils/common/search';
import { SolrSort } from '@/api/models';

const PREF_SORT: SolrSort[] = ['date desc', 'score desc'];

describe('getDefaultSortForQuery', () => {
  describe('second-order operator queries — returns score desc', () => {
    test.each([
      ['trending(collection:astronomy)', 'trending'],
      ['reviews(author:kurtz)', 'reviews'],
      ['useful(author:kurtz)', 'useful'],
      ['similar(bibcode:2020ApJ)', 'similar'],
      ['TRENDING(collection:astronomy)', 'trending upper-case'],
      ['trending (collection:astronomy)', 'trending with space before paren'],
    ])('%s', (q) => {
      const result = getDefaultSortForQuery(q, PREF_SORT);
      expect(result[0]).toBe('score desc');
    });
  });

  describe('regular queries — returns fallback', () => {
    test.each([
      ['star formation'],
      ['author:kurtz'],
      ['trending_topic:foo'],
      [''],
      ['reviews_count > 5'],
      ['title:trending(foo)'],
      ['"trending("'],
    ])('%s', (q) => {
      expect(getDefaultSortForQuery(q, PREF_SORT)).toBe(PREF_SORT);
    });
  });
});

describe('resolveNewSearchSort', () => {
  describe('logged-in link searches use the saved preference in its default direction', () => {
    test.each([
      ['author', 'date', ['date desc']],
      ['orcid', 'date', ['date desc']],
      ['author', 'first_author', ['first_author asc', 'date desc']],
      ['orcid', 'author_count', ['author_count asc', 'date desc']],
      ['orcid', 'score', ['score desc', 'date desc']],
    ] as const)('%s link, preference %s', (origin, preferredSortField, expected) => {
      const result = resolveNewSearchSort({
        q: `${origin}:"Kurtz, M"`,
        origin,
        isAuthenticated: true,
        preferredSortField,
      });
      expect(result).toEqual(expected);
    });
  });

  describe('anonymous link searches keep the per-link defaults', () => {
    test.each([
      ['author', ['score desc', 'date desc']],
      ['orcid', ['date desc']],
    ] as const)('%s link ignores preference', (origin, expected) => {
      const result = resolveNewSearchSort({
        q: `${origin}:"Kurtz, M"`,
        origin,
        isAuthenticated: false,
        preferredSortField: 'citation_count',
      });
      expect(result).toEqual(expected);
    });
  });

  describe('query-origin searches use the preference in its default direction', () => {
    test.each([
      [true, 'first_author', ['first_author asc', 'date desc']],
      [false, 'first_author', ['first_author asc', 'date desc']],
      [true, 'author_count', ['author_count asc', 'date desc']],
      [true, 'citation_count', ['citation_count desc', 'date desc']],
      [false, 'score', ['score desc', 'date desc']],
      [false, 'date', ['date desc']],
    ] as const)('authenticated=%s, preference %s', (isAuthenticated, preferredSortField, expected) => {
      const result = resolveNewSearchSort({
        q: 'star formation',
        origin: 'query',
        isAuthenticated,
        preferredSortField,
      });
      expect(result).toEqual(expected);
    });
  });

  describe('second-order operator queries sort by score desc for everyone', () => {
    test.each([
      ['query', true],
      ['query', false],
      ['author', true],
      ['author', false],
      ['orcid', true],
      ['orcid', false],
    ] as const)('%s origin, authenticated=%s', (origin, isAuthenticated) => {
      const result = resolveNewSearchSort({
        q: 'trending(author:"Kurtz, M")',
        origin,
        isAuthenticated,
        preferredSortField: 'date',
      });
      expect(result).toEqual(['score desc', 'date desc']);
    });
  });
});
