import { render } from '@/test-utils';
import { describe, expect, test, vi } from 'vitest';

import { SolrSort, SolrSortField } from '@/api/models';
import { Sort } from './Sort';
import { solrSortOptions } from './model';

const mocks = vi.hoisted(() => ({
  useRouter: vi.fn(),
  useIsClient: vi.fn(() => false),
}));

vi.mock('next/router', () => ({ useRouter: mocks.useRouter }));
vi.mock('@/lib/useIsClient', () => ({ useIsClient: mocks.useIsClient }));

const renderServerSort = (sort: SolrSort) => {
  mocks.useRouter.mockReturnValue({
    asPath: `/search?q=accomazzi&sort=${encodeURIComponent(sort)}`,
    query: { q: 'accomazzi', sort },
    push: vi.fn(),
    events: { on: vi.fn(), off: vi.fn() },
  });

  const view = render(<Sort<SolrSort, SolrSortField> sort={sort} options={solrSortOptions} onChange={vi.fn()} />);

  return view.getByRole('group').firstElementChild.textContent.trim();
};

describe('Sort without JavaScript', () => {
  test.each<[SolrSort, string]>([
    ['bibcode desc', 'Bibcode'],
    ['bibcode asc', 'Bibcode'],
    ['classic_factor desc', 'Classic Factor'],
    ['id desc', 'Identifier'],
  ])('labels %o as %o when the dropdown does not offer it', (sort, label) => {
    expect(renderServerSort(sort)).toBe(label);
  });

  test.each<[SolrSort, string]>([
    ['date desc', 'Date'],
    ['score desc', 'Relevance'],
    ['first_author asc', 'First Author'],
  ])('labels %o as %o from the offered options', (sort, label) => {
    expect(renderServerSort(sort)).toBe(label);
  });
});
