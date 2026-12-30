import { renderHook } from '@testing-library/react';
import type { ReactNode } from 'react';
import Shepherd from 'shepherd.js';
import { afterEach, describe, expect, test, vi } from 'vitest';
import { ShepherdJourneyProvider, useShepherd } from './shepherd';

describe('useShepherd', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  test('returns the shepherd.js default export inside the provider', () => {
    const wrapper = ({ children }: { children: ReactNode }) => (
      <ShepherdJourneyProvider>{children}</ShepherdJourneyProvider>
    );

    const { result } = renderHook(() => useShepherd(), { wrapper });

    expect(result.current).toBe(Shepherd);
  });

  test('throws outside the provider', () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);

    expect(() => renderHook(() => useShepherd())).toThrow('useShepherd must be used within a ShepherdJourneyProvider');
  });
});
