import { describe, expect, test } from 'vitest';

import { filesMatching } from '@/test-support/scanSource';

const OWNER = 'components/ErrorBoundary/ErrorBoundary.tsx';

describe('error boundary convention (criterion 7)', () => {
  test('only the shared boundary imports react-error-boundary', () => {
    const importers = filesMatching("from 'react-error-boundary'");

    expect(importers).toEqual([OWNER]);
  });

  test('no component mounts react-error-boundary directly', () => {
    expect(filesMatching('<ErrorBoundary')).toEqual([OWNER]);
  });

  test('the guard is looking at a real tree, not an empty match set', () => {
    expect(filesMatching('AppErrorBoundary').length).toBeGreaterThan(5);
  });
});
