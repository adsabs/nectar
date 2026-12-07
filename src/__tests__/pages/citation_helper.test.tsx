import type { NextRouter } from 'next/router';
import { describe, expect, test, vi } from 'vitest';

import { render, screen } from '@/test-utils';

import { ERROR_COPY } from '@/lib/errors/copy';

import { CitationHelperPage } from '@/pages/search/citation_helper';

const mocks = vi.hoisted(() => ({
  useCitationHelper: vi.fn(),
  useVaultBigQuerySearch: vi.fn(),
  useSearch: vi.fn(),
}));

vi.mock('@/api/citation_helper/citation_helper', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/api/citation_helper/citation_helper')>();
  return { ...actual, useCitationHelper: mocks.useCitationHelper };
});

vi.mock('@/api/vault/vault', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/api/vault/vault')>();
  return { ...actual, useVaultBigQuerySearch: mocks.useVaultBigQuerySearch };
});

vi.mock('@/api/search/search', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/api/search/search')>();
  return { ...actual, useSearch: mocks.useSearch };
});

vi.mock('next/router', () => ({
  useRouter: () =>
    ({
      pathname: '/search/citation_helper',
      query: {},
      asPath: '/search/citation_helper',
      push: vi.fn(),
      beforePopState: vi.fn(),
      events: { on: vi.fn(), off: vi.fn(), emit: vi.fn() },
    } as unknown as NextRouter),
}));

const queryLeftDisabled = {
  data: undefined as unknown,
  isLoading: true,
  isFetching: false,
  isError: false,
  error: null as unknown,
};

const pageProps = { query: { q: 'star' }, bibcodes: [] as string[] };

describe('citation helper page after a failed server render', () => {
  test('a page error renders the classified copy', () => {
    mocks.useCitationHelper.mockReturnValue(queryLeftDisabled);
    mocks.useVaultBigQuerySearch.mockReturnValue(queryLeftDisabled);
    mocks.useSearch.mockReturnValue(queryLeftDisabled);

    render(<CitationHelperPage {...pageProps} pageError={{ kind: 'gateway-timeout', status: 504 }} />);

    expect(screen.getByText(ERROR_COPY['gateway-timeout'].body)).toBeInTheDocument();
  });

  test('a page error does not leave a loading message that can never resolve', () => {
    mocks.useCitationHelper.mockReturnValue(queryLeftDisabled);
    mocks.useVaultBigQuerySearch.mockReturnValue(queryLeftDisabled);
    mocks.useSearch.mockReturnValue(queryLeftDisabled);

    render(<CitationHelperPage {...pageProps} pageError={{ kind: 'gateway-timeout', status: 504 }} />);

    expect(screen.queryByText('Loading...')).toBeNull();
  });

  test('without a page error the loading message is still shown while fetching', () => {
    mocks.useCitationHelper.mockReturnValue(queryLeftDisabled);
    mocks.useVaultBigQuerySearch.mockReturnValue(queryLeftDisabled);
    mocks.useSearch.mockReturnValue(queryLeftDisabled);

    render(<CitationHelperPage {...pageProps} />);

    expect(screen.getByText('Loading...')).toBeInTheDocument();
  });
});
