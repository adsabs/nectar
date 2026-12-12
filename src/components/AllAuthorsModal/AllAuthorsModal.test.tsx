import { render, screen } from '@/test-utils';
import { beforeEach, describe, expect, test, vi } from 'vitest';

import { IDocsEntity } from '@/api/search/types';
import { DEFAULT_USER_DATA } from '@/api/user/models';
import { SolrSortField } from '@/api/models';

import { AllAuthorsModal } from './AllAuthorsModal';

const doc = {
  bibcode: '2003NanoL...3..459S',
  title: ['A paper'],
  author: ['Kurtz, Michael J.'],
  aff: ['Center for Astrophysics'],
  author_count: 1,
  orcid_pub: ['0000-0002-6949-0090'],
} as IDocsEntity;

const mocks = vi.hoisted(() => ({
  useRouter: vi.fn(() => ({
    query: { q: 'star', sort: 'score asc' },
    asPath: '/search?q=star&sort=score+asc',
    pathname: '/search',
    push: vi.fn(),
    events: { on: vi.fn(), off: vi.fn() },
  })),
  useSession: vi.fn(),
  useSettings: vi.fn(),
}));

vi.mock('next/router', () => ({ useRouter: mocks.useRouter }));
vi.mock('@/lib/useSession', () => ({ useSession: mocks.useSession }));
vi.mock('@/lib/useSettings', () => ({ useSettings: mocks.useSettings }));
vi.mock('@/api/search/search', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/api/search/search')>();
  return {
    ...actual,
    useGetAffiliations: () => ({ data: { docs: [doc] }, isSuccess: true, isFetching: false }),
  };
});

const AUTHOR_LINK = 'author "Kurtz, Michael J.", search by name';
const ORCID_LINK = 'author "Kurtz, Michael J.", search by orKid';

const openModalAs = async ({ isAuthenticated, pref }: { isAuthenticated: boolean; pref: SolrSortField }) => {
  mocks.useSession.mockReturnValue({ isAuthenticated });
  mocks.useSettings.mockReturnValue({
    settings: { ...DEFAULT_USER_DATA, preferredSearchSort: pref },
    getSettingsState: { isPlaceholderData: false },
  });
  const { user } = render(<AllAuthorsModal bibcode={doc.bibcode} label="show details" />);
  await user.click(screen.getByRole('button', { name: 'show details' }));
  await screen.findByRole('link', { name: AUTHOR_LINK });
};

const sortOf = (ariaLabel: string) => {
  const href = screen.getByRole('link', { name: ariaLabel }).getAttribute('href') ?? '';
  return new URLSearchParams(href.split('?')[1] ?? '').getAll('sort');
};

describe('AllAuthorsModal link sort, opened from a URL carrying sort=score asc', () => {
  beforeEach(() => {
    mocks.useSession.mockReset();
    mocks.useSettings.mockReset();
  });

  test('logged-in user: author and ORCID links carry the saved preference', async () => {
    await openModalAs({ isAuthenticated: true, pref: 'first_author' });
    expect(sortOf(AUTHOR_LINK)).toEqual(['first_author asc', 'date desc']);
    expect(sortOf(ORCID_LINK)).toEqual(['first_author asc', 'date desc']);
  });

  test('anonymous user: links use per-link defaults, not the URL sort', async () => {
    await openModalAs({ isAuthenticated: false, pref: 'citation_count' });
    expect(sortOf(AUTHOR_LINK)).toEqual(['score desc', 'date desc']);
    expect(sortOf(ORCID_LINK)).toEqual(['date desc']);
  });
});
