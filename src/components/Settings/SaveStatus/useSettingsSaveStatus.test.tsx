import { ThemeProvider } from '@chakra-ui/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { rest } from 'msw';
import { useLayoutEffect } from 'react';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';

import { ApiTargets } from '@/api/models';
import { DEFAULT_USER_DATA } from '@/api/user/models';
import { UserDataKeys } from '@/api/user/types';
import { DEFAULT_EXPORT_FORMATS } from '@/components/CitationExporter/models';
import { useSettings } from '@/lib/useSettings';
import { apiHandlerRoute } from '@/mocks/mockHelpers';
import { server } from '@/mocks/server';
import { createStore, StoreProvider } from '@/store';
import { theme } from '@/theme';

import { SaveStatusKind, useSettingsSaveStatus } from './useSettingsSaveStatus';

const mocks = vi.hoisted(() => ({
  toast: Object.assign(vi.fn(), { isActive: vi.fn(() => false) }),
}));

vi.mock('@/lib/useSession', () => ({ useSession: () => ({ isAuthenticated: false }) }));

vi.mock('@chakra-ui/react', async () => {
  const actual = await vi.importActual<typeof import('@chakra-ui/react')>('@chakra-ui/react');
  return { ...actual, useToast: () => mocks.toast };
});

let observedKinds: SaveStatusKind[] = [];
const latestKind = () => observedKinds[observedKinds.length - 1];

const StatusReader = (): null => {
  const { kind } = useSettingsSaveStatus();
  useLayoutEffect(() => {
    observedKinds.push(kind);
  }, [kind]);
  return null;
};

const SettingsWriter = () => {
  const { updateSettings } = useSettings();
  return (
    <button type="button" onClick={() => updateSettings({ [UserDataKeys.MIN_AUTHOR_RESULT]: '7' })}>
      write setting
    </button>
  );
};

const renderStatusBesideWriter = () => {
  const queryClient = new QueryClient();
  const store = createStore({});
  return render(
    <ThemeProvider theme={theme}>
      <QueryClientProvider client={queryClient}>
        <StoreProvider createStore={() => store}>
          <StatusReader />
          <SettingsWriter />
        </StoreProvider>
      </QueryClientProvider>
    </ThemeProvider>,
  );
};

let releaseResponses: Array<() => void> = [];
let failNextSave = false;

beforeEach(() => {
  server.use(
    rest.get(apiHandlerRoute(ApiTargets.EXPORT_MANIFEST), (_req, res, ctx) =>
      res(ctx.status(200), ctx.json(DEFAULT_EXPORT_FORMATS)),
    ),
    rest.post(apiHandlerRoute(ApiTargets.USER_DATA), async (_req, res, ctx) => {
      await new Promise<void>((release) => releaseResponses.push(release));
      if (failNextSave) {
        failNextSave = false;
        return res(ctx.status(500), ctx.json({ error: 'boom' }));
      }
      return res(ctx.status(200), ctx.json({ ...DEFAULT_USER_DATA, [UserDataKeys.MIN_AUTHOR_RESULT]: '7' }));
    }),
  );
});

afterEach(() => {
  failNextSave = false;
  observedKinds = [];
  releaseResponses.forEach((release) => release());
  releaseResponses = [];
  vi.useRealTimers();
});

describe('useSettingsSaveStatus', () => {
  test('reports "saved" for 2s after a successful save, then returns to idle', async () => {
    vi.useFakeTimers();
    renderStatusBesideWriter();

    fireEvent.click(screen.getByRole('button', { name: 'write setting' }));
    await waitFor(() => expect(releaseResponses).toHaveLength(1));
    await act(async () => releaseResponses[0]());
    await waitFor(() => expect(latestKind()).toBe('saved'));
    const savedObservedAt = Date.now();

    await act(async () => vi.advanceTimersByTimeAsync(savedObservedAt + 1900 - Date.now()));
    expect(latestKind()).toBe('saved');

    await act(async () => vi.advanceTimersByTimeAsync(savedObservedAt + 2100 - Date.now()));
    expect(latestKind()).toBe('idle');
  });

  test('reports "saved" again for a second save made after the first "saved" cleared', async () => {
    vi.useFakeTimers();
    renderStatusBesideWriter();
    const saveAndRelease = async (index: number) => {
      fireEvent.click(screen.getByRole('button', { name: 'write setting' }));
      await waitFor(() => expect(releaseResponses).toHaveLength(index + 1));
      await act(async () => releaseResponses[index]());
    };

    await saveAndRelease(0);
    await waitFor(() => expect(latestKind()).toBe('saved'));
    await act(async () => vi.advanceTimersByTimeAsync(2100));
    expect(latestKind()).toBe('idle');

    await saveAndRelease(1);
    await waitFor(() => expect(latestKind()).toBe('saved'));
    const secondSavedAt = Date.now();
    await act(async () => vi.advanceTimersByTimeAsync(secondSavedAt + 1900 - Date.now()));
    expect(latestKind()).toBe('saved');
    await act(async () => vi.advanceTimersByTimeAsync(secondSavedAt + 2100 - Date.now()));
    expect(latestKind()).toBe('idle');
  });

  test('keeps reporting "error" after a failed save, well past the saved timeout', async () => {
    failNextSave = true;
    vi.useFakeTimers();
    renderStatusBesideWriter();

    fireEvent.click(screen.getByRole('button', { name: 'write setting' }));
    await waitFor(() => expect(releaseResponses).toHaveLength(1));
    await act(async () => releaseResponses[0]());
    await waitFor(() => expect(latestKind()).toBe('error'));

    await act(async () => vi.advanceTimersByTimeAsync(10_000));
    expect(latestKind()).toBe('error');
  });
});
