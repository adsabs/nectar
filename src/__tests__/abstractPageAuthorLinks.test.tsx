import { render, screen } from '@/test-utils';
import { beforeEach, describe, expect, test, vi } from 'vitest';

import { IDocsEntity } from '@/api/search/types';
import { DEFAULT_USER_DATA } from '@/api/user/models';
import { SolrSortField } from '@/api/models';
import { AbsPageProps } from '@/lib/abs/absRecordState';

import AbstractPage from '../pages/abs/[id]/abstract';

const doc = {
  bibcode: '2003NanoL...3..459S',
  title: ['A paper'],
  author: ['Kurtz, Michael J.'],
  author_count: 1,
  orcid_pub: ['0000-0002-6949-0090'],
} as IDocsEntity;

const mocks = vi.hoisted(() => ({
  useRouter: vi.fn(() => ({
    query: { id: '2003NanoL...3..459S' },
    asPath: '/abs/2003NanoL...3..459S/abstract?sort=score+asc',
    pathname: '/abs/[id]/abstract',
    push: vi.fn(),
    events: { on: vi.fn(), off: vi.fn() },
  })),
  useSession: vi.fn(),
  useSettings: vi.fn(),
}));

vi.mock('next/router', () => ({ useRouter: mocks.useRouter }));
vi.mock('@/lib/useSession', () => ({ useSession: mocks.useSession }));
vi.mock('@/lib/useSettings', () => ({ useSettings: mocks.useSettings }));
vi.mock('@/lib/abs/useAbsRecordState', () => ({
  useAbsRecordState: () => ({ doc, state: { kind: 'content', doc } }),
}));
vi.mock('@/lib/useTrackAbstractView', () => ({ useTrackAbstractView: vi.fn() }));
vi.mock('react-shepherd', () => ({ useShepherd: () => ({}) }));
vi.mock('@/components/AbstractDetails', () => ({
  AbstractDetails: (): null => null,
  AbstractMetadata: (): null => null,
}));
vi.mock('@/components/AbstractSources', () => ({ AbstractSources: (): null => null }));
vi.mock('@/components/Libraries', () => ({ AddToRemoveFromLibraryModal: (): null => null }));
vi.mock('@/components/AllAuthorsModal', () => ({ AllAuthorsModal: (): null => null }));

const pageProps = (isAuthenticated: boolean) =>
  ({ ssr: { kind: 'ok' }, queryId: 'q', initialDoc: doc, isAuthenticated } as unknown as AbsPageProps);

interface IRenderAs {
  ssrIsAuthenticated: boolean;
  storeIsAuthenticated: boolean;
  pref: SolrSortField;
}

const renderAs = ({ ssrIsAuthenticated, storeIsAuthenticated, pref }: IRenderAs) => {
  mocks.useSession.mockReturnValue({ isAuthenticated: storeIsAuthenticated });
  mocks.useSettings.mockReturnValue({
    settings: { ...DEFAULT_USER_DATA, preferredSearchSort: pref },
    getSettingsState: { isPlaceholderData: false },
  });
  render(<AbstractPage {...pageProps(ssrIsAuthenticated)} />);
};

const sortOf = (ariaLabel: string) => {
  const href = screen.getByRole('link', { name: ariaLabel }).getAttribute('href') ?? '';
  return new URLSearchParams(href.split('?')[1] ?? '').getAll('sort');
};

const AUTHOR_LINK = 'author "Kurtz, Michael J.", search by name';
const ORCID_LINK = 'author "Kurtz, Michael J.", search by orKid';

describe('abstract page author and ORCID link sort', () => {
  beforeEach(() => {
    mocks.useSession.mockReset();
    mocks.useSettings.mockReset();
  });

  test('logged-in session: links carry the saved preference even when the store user is anonymous', () => {
    renderAs({ ssrIsAuthenticated: true, storeIsAuthenticated: false, pref: 'first_author' });
    expect(sortOf(AUTHOR_LINK)).toEqual(['first_author asc', 'date desc']);
    expect(sortOf(ORCID_LINK)).toEqual(['first_author asc', 'date desc']);
  });

  test('anonymous session: per-link defaults even when the store user is logged in', () => {
    renderAs({ ssrIsAuthenticated: false, storeIsAuthenticated: true, pref: 'citation_count' });
    expect(sortOf(AUTHOR_LINK)).toEqual(['score desc', 'date desc']);
    expect(sortOf(ORCID_LINK)).toEqual(['date desc']);
  });
});
