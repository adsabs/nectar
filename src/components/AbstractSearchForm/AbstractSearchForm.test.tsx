import { fireEvent, render } from '@/test-utils';
import { beforeEach, describe, expect, test, vi } from 'vitest';

import { DEFAULT_USER_DATA } from '@/api/user/models';
import { SolrSortField } from '@/api/models';

import { AbstractSearchForm } from './AbstractSearchForm';

const mocks = vi.hoisted(() => ({
  push: vi.fn(() => Promise.resolve(true)),
  useRouter: vi.fn(() => ({
    query: {},
    asPath: '/abs/2003NanoL...3..459S/abstract',
    events: { on: vi.fn(), off: vi.fn() },
    back: vi.fn(),
  })),
  useSettings: vi.fn(),
  useSession: vi.fn(() => ({ isAuthenticated: true })),
}));

vi.mock('next/router', () => ({
  default: { push: mocks.push },
  useRouter: mocks.useRouter,
}));
vi.mock('@/lib/useSettings', () => ({ useSettings: mocks.useSettings }));
vi.mock('@/lib/useSession', () => ({ useSession: mocks.useSession }));

const withPreference = (preferredSearchSort: SolrSortField) =>
  mocks.useSettings.mockReturnValue({
    settings: { ...DEFAULT_USER_DATA, preferredSearchSort },
    getSettingsState: { isPlaceholderData: false },
  });

const submitQuery = (q: string) => {
  const { container, getByTestId } = render(<AbstractSearchForm />);
  fireEvent.change(getByTestId('search-input'), { target: { value: q } });
  const form = container.querySelector('form');
  if (form === null) {
    throw new Error('AbstractSearchForm rendered no form');
  }
  fireEvent.submit(form);
  expect(mocks.push).toHaveBeenCalledTimes(1);
  const [{ search }] = mocks.push.mock.calls[0] as unknown as [{ search: string }];
  return new URLSearchParams(search).getAll('sort');
};

describe('AbstractSearchForm sort on submit', () => {
  beforeEach(() => {
    mocks.push.mockClear();
  });

  test('ascending-default preference keeps its asc direction', () => {
    withPreference('first_author');
    expect(submitQuery('star formation')).toEqual(['first_author asc', 'date desc']);
  });

  test('second-order operator query sorts by score desc despite the preference', () => {
    withPreference('date');
    expect(submitQuery('trending(star formation)')).toEqual(['score desc', 'date desc']);
  });
});
