import { execFileSync } from 'node:child_process';
import path from 'node:path';

import { describe, expect, test } from 'vitest';

import { render, screen } from '@/test-utils';

import { ERROR_COPY } from '@/lib/errors/copy';

import { PageError } from './PageError';

const SRC = path.resolve(__dirname, '../..');

const ripgrep = (pattern: string, glob = '!*.test.*'): string[] => {
  try {
    return execFileSync('rg', ['--no-heading', '-l', pattern, SRC, '--glob', glob], { encoding: 'utf8' })
      .split('\n')
      .filter(Boolean)
      .map((file) => path.relative(SRC, file));
  } catch (error) {
    if ((error as { status?: number }).status === 1) {
      return [];
    }
    throw error;
  }
};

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
    const gsspPages = ripgrep('composeNextGSSP|createAbsGetServerSideProps', '!*.test.*').filter((file) =>
      file.startsWith('pages/'),
    );
    const rendersItself = ripgrep('<PageError', '!*.test.*');
    const forwardsIt = ripgrep('pageError=\\{pageError\\}', '!*.test.*');
    const derivesCopy = ripgrep('getPageErrorCopy\\(pageError\\)', '!*.test.*');
    const consumers = new Set([...rendersItself, ...forwardsIt, ...derivesCopy]);

    expect(gsspPages.length).toBeGreaterThan(20);
    expect(gsspPages.filter((page) => !consumers.has(page))).toEqual([]);
  });

  test('no producer still ships a bare parseAPIError string as pageError', () => {
    expect(ripgrep('pageError: parseAPIError')).toEqual([]);
  });

  test('no producer passes a raw error object, which Next.js refuses to serialize', () => {
    expect(ripgrep('pageError: error')).toEqual([]);
  });
});
