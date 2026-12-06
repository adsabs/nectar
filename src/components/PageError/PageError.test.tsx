import { describe, expect, test } from 'vitest';

import { render, screen } from '@/test-utils';

import { ERROR_COPY } from '@/lib/errors/copy';
import { filesMatching } from '@/test-support/scanSource';

import { PageError } from './PageError';

describe('PageError (criterion 8)', () => {
  test('renders the copy-table title and body for the classified kind', () => {
    render(<PageError error={{ kind: 'gateway-timeout', status: 504 }} />);

    const alert = screen.getByRole('alert');

    expect(alert).toHaveTextContent(ERROR_COPY['gateway-timeout'].title);
    expect(alert).toHaveTextContent(ERROR_COPY['gateway-timeout'].body);
  });

  test('renders nothing when there is no error, so pages can mount it unconditionally', () => {
    render(<PageError error={undefined} />);

    expect(screen.queryByRole('alert')).toBeNull();
  });

  test('a field-bearing kind names the field', () => {
    render(<PageError error={{ kind: 'field-not-found', field: 'bibcod' }} />);

    expect(screen.getByRole('alert')).toHaveTextContent('bibcod');
  });
});

describe('pageError has no orphan producers (criterion 8)', () => {
  test('every page that composes SSR props either renders or forwards its page error', () => {
    const gsspPages = filesMatching('composeNextGSSP|createAbsGetServerSideProps').filter((file) =>
      file.startsWith('pages/'),
    );
    const rendersItself = filesMatching('<PageError');
    const forwardsIt = filesMatching('pageError=\\{pageError\\}');
    const derivesCopy = filesMatching('getPageErrorCopy\\(pageError\\)');
    const consumers = new Set([...rendersItself, ...forwardsIt, ...derivesCopy]);

    expect(gsspPages.length).toBeGreaterThan(20);
    expect(gsspPages.filter((page) => !consumers.has(page))).toEqual([]);
  });

  test('no producer still ships a bare parseAPIError string as pageError', () => {
    expect(filesMatching('pageError: parseAPIError')).toEqual([]);
  });

  test('no producer passes a raw error object, which Next.js refuses to serialize', () => {
    expect(filesMatching('pageError: error')).toEqual([]);
  });
});
