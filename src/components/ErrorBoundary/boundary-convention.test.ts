import { execFileSync } from 'node:child_process';
import path from 'node:path';

import { describe, expect, test } from 'vitest';

const SRC = path.resolve(__dirname, '../..');

const OWNER = 'components/ErrorBoundary/ErrorBoundary.tsx';

const ripgrep = (pattern: string): string[] => {
  try {
    return execFileSync('rg', ['--no-heading', '-l', pattern, SRC, '--glob', '!*.test.*'], {
      encoding: 'utf8',
    })
      .split('\n')
      .filter(Boolean)
      .map((file) => path.relative(SRC, file));
  } catch (error) {
    const status = (error as { status?: number }).status;
    if (status === 1) {
      return [];
    }
    throw error;
  }
};

describe('error boundary convention (criterion 7)', () => {
  test('only the shared boundary imports react-error-boundary', () => {
    const importers = ripgrep("from 'react-error-boundary'");

    expect(importers).toEqual([OWNER]);
  });

  test('no component mounts react-error-boundary directly', () => {
    expect(ripgrep('<ErrorBoundary')).toEqual([OWNER]);
  });

  test('the guard is looking at a real tree, not an empty match set', () => {
    expect(ripgrep('AppErrorBoundary').length).toBeGreaterThan(5);
  });
});
