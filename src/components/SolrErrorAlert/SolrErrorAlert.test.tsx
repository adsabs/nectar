import { AxiosError } from 'axios';
import { beforeEach, describe, expect, test, vi } from 'vitest';

import { render, screen } from '@/test-utils';

import { ERROR_COPY } from '@/lib/errors/copy';

import { SearchErrorAlert } from './SolrErrorAlert';

const mocks = vi.hoisted(() => ({ useSession: vi.fn() }));

vi.mock('@/lib/useSession', () => ({ useSession: mocks.useSession }));

beforeEach(() => {
  mocks.useSession.mockReturnValue({ isAuthenticated: false });
});

const RAW_TIMEOUT_TEXT = 'timeout of 30000ms exceeded';

const timeoutError = () =>
  new AxiosError(
    RAW_TIMEOUT_TEXT,
    AxiosError.ECONNABORTED,
    { timeout: 30000, url: '/v1/search/query' } as AxiosError['config'],
    {},
  );

const solrError = (msg: string, status = 400) =>
  new AxiosError('Request failed with status code 400', String(status), {} as AxiosError['config'], {}, {
    data: { error: { msg, code: status } },
    status,
    statusText: '',
    headers: {},
    config: {} as AxiosError['config'],
  } as AxiosError['response']);

describe('SearchErrorAlert timeout copy (criterion 4)', () => {
  test('the alert shows the copy-table title for a timeout', () => {
    render(<SearchErrorAlert error={timeoutError()} />);

    expect(screen.getByRole('alert')).toHaveTextContent(ERROR_COPY['client-timeout'].title);
  });

  test('the copy names the timeout rather than describing a generic failure', () => {
    render(<SearchErrorAlert error={timeoutError()} />);

    const alert = screen.getByRole('alert');

    expect(alert).toHaveTextContent(/timed out/i);
    expect(alert).not.toHaveTextContent('Search error');
    expect(alert).not.toHaveTextContent('Please try again.');
  });

  test('the raw axios text appears nowhere in the alert by default', () => {
    render(<SearchErrorAlert error={timeoutError()} />);

    expect(screen.getByRole('alert')).not.toHaveTextContent(RAW_TIMEOUT_TEXT);
  });

  test('the raw axios text is not in the document at all until the user asks for it', () => {
    render(<SearchErrorAlert error={timeoutError()} />);

    expect(screen.queryByText(RAW_TIMEOUT_TEXT)).toBeNull();
  });

  test('the details disclosure reports itself collapsed', () => {
    render(<SearchErrorAlert error={timeoutError()} />);

    expect(screen.getByRole('button', { name: /details/i })).toHaveAttribute('aria-expanded', 'false');
  });
});

describe('SearchErrorAlert still classifies Solr failures (criterion 4)', () => {
  test('an undefined field names the field in the copy', () => {
    render(<SearchErrorAlert error={solrError('undefined field bibcod')} />);

    expect(screen.getByRole('alert')).toHaveTextContent('bibcod');
  });

  test('a wrapped too-many-clauses message no longer reads as a generic search error', () => {
    render(<SearchErrorAlert error={solrError('org.apache.solr.search.SyntaxError: too many boolean clauses')} />);

    expect(screen.getByRole('alert')).toHaveTextContent(ERROR_COPY['too-many-boolean-clauses'].title);
  });
});

describe('SearchErrorAlert rate limiting keeps its auth-dependent CTA (criterion 4)', () => {
  const rateLimited = () => solrError('too many requests', 429);

  test('an anonymous user is offered the account CTA', () => {
    mocks.useSession.mockReturnValue({ isAuthenticated: false });
    render(<SearchErrorAlert error={rateLimited()} />);

    expect(screen.getByRole('link', { name: /account/i })).toBeInTheDocument();
  });

  test('an authenticated user is not offered the account CTA', () => {
    mocks.useSession.mockReturnValue({ isAuthenticated: true });
    render(<SearchErrorAlert error={rateLimited()} />);

    expect(screen.queryByRole('link', { name: /account/i })).toBeNull();
    expect(screen.getByRole('alert')).toHaveTextContent(ERROR_COPY['too-many-requests'].title);
  });
});
