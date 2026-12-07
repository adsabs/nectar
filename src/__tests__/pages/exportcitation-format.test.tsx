import { AxiosError } from 'axios';
import type { NextRouter } from 'next/router';
import { describe, expect, test, vi } from 'vitest';

import { render, screen } from '@/test-utils';

import { ERROR_COPY } from '@/lib/errors/copy';

import ExportCitationPage from '@/pages/search/exportcitation/[format]';

const mocks = vi.hoisted(() => ({ useSearchInfinite: vi.fn() }));

vi.mock('@/api/search/search', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/api/search/search')>();
  return { ...actual, useSearchInfinite: mocks.useSearchInfinite };
});

vi.mock('next/router', () => ({
  useRouter: () =>
    ({
      pathname: '/search/exportcitation/[format]',
      query: { format: 'bibtex' },
      asPath: '/search/exportcitation/bibtex',
      push: vi.fn(),
      beforePopState: vi.fn(),
      events: { on: vi.fn(), off: vi.fn(), emit: vi.fn() },
    } as unknown as NextRouter),
}));

const gatewayTimeout = () =>
  new AxiosError('Request failed', '504', {} as AxiosError['config'], {}, {
    data: {},
    status: 504,
    statusText: '',
    headers: {},
    config: {} as AxiosError['config'],
  } as AxiosError['response']);

const pageProps = { format: 'bibtex', query: { q: 'star' } };

describe('export citation page does not blank on a failed search (criterion 10)', () => {
  test('a failed search renders the classified copy instead of nothing', () => {
    mocks.useSearchInfinite.mockReturnValue({ data: undefined, error: gatewayTimeout(), isError: true });

    const { container } = render(<ExportCitationPage {...pageProps} />);

    expect(container.textContent?.trim().length ?? 0).toBeGreaterThan(0);
    expect(screen.getByText(ERROR_COPY['gateway-timeout'].body)).toBeInTheDocument();
  });

  test('a successful search still renders the exporter, not an error', () => {
    mocks.useSearchInfinite.mockReturnValue({
      data: { pages: [{ response: { docs: [{ bibcode: '2024ApJ...976..209Z' }], numFound: 1 } }] },
      error: null,
      isError: false,
      fetchNextPage: vi.fn(),
      hasNextPage: false,
    });

    render(<ExportCitationPage {...pageProps} />);

    expect(screen.queryByText(ERROR_COPY['gateway-timeout'].body)).toBeNull();
  });
});
