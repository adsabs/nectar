import { ThemeProvider } from '@chakra-ui/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, renderHook, waitFor } from '@testing-library/react';
import { rest } from 'msw';
import { ReactNode } from 'react';
import { beforeEach, describe, expect, test, vi } from 'vitest';

import { ApiTargets } from '@/api/models';
import { DEFAULT_USER_DATA } from '@/api/user/models';
import { UserDataKeys } from '@/api/user/types';
import { DEFAULT_EXPORT_FORMATS } from '@/components/CitationExporter/models';
import { apiHandlerRoute } from '@/mocks/mockHelpers';
import { server } from '@/mocks/server';
import { createStore, StoreProvider } from '@/store';
import { theme } from '@/theme';

import { useSettings } from '../useSettings';

const mocks = vi.hoisted(() => ({
  toast: Object.assign(vi.fn(), { isActive: vi.fn(() => false) }),
}));

vi.mock('@/lib/useSession', () => ({ useSession: () => ({ isAuthenticated: false }) }));

vi.mock('@chakra-ui/react', async () => {
  const actual = await vi.importActual<typeof import('@chakra-ui/react')>('@chakra-ui/react');
  return { ...actual, useToast: () => mocks.toast };
});

const renderUseSettings = () => {
  const queryClient = new QueryClient();
  const store = createStore({});
  const wrapper = ({ children }: { children: ReactNode }) => (
    <ThemeProvider theme={theme}>
      <QueryClientProvider client={queryClient}>
        <StoreProvider createStore={() => store}>{children}</StoreProvider>
      </QueryClientProvider>
    </ThemeProvider>
  );
  return renderHook(() => useSettings(), { wrapper });
};

const respondToSettingsPost = (status: number) => {
  const posts: unknown[] = [];
  server.use(
    rest.post(apiHandlerRoute(ApiTargets.USER_DATA), async (req, res, ctx) => {
      posts.push(await req.json());
      return status === 200
        ? res(ctx.status(200), ctx.json({ ...DEFAULT_USER_DATA, [UserDataKeys.MIN_AUTHOR_RESULT]: '7' }))
        : res(ctx.status(status), ctx.json({ error: 'boom' }));
    }),
  );
  return posts;
};

beforeEach(() => {
  mocks.toast.mockClear();
  server.use(
    rest.get(apiHandlerRoute(ApiTargets.EXPORT_MANIFEST), (_req, res, ctx) =>
      res(ctx.status(200), ctx.json(DEFAULT_EXPORT_FORMATS)),
    ),
  );
});

describe('useSettings save feedback', () => {
  test('a successful save raises no toast', async () => {
    const posts = respondToSettingsPost(200);
    const { result } = renderUseSettings();

    act(() => result.current.updateSettings({ [UserDataKeys.MIN_AUTHOR_RESULT]: '7' }));

    await waitFor(() => expect(result.current.updateSettingsState.isSuccess).toBe(true));
    expect(posts).toHaveLength(1);
    expect(mocks.toast).not.toHaveBeenCalled();
  });

  test('a failed save still raises the error toast', async () => {
    const posts = respondToSettingsPost(500);
    const { result } = renderUseSettings();

    act(() => result.current.updateSettings({ [UserDataKeys.MIN_AUTHOR_RESULT]: '7' }));

    await waitFor(() => expect(result.current.updateSettingsState.isError).toBe(true));
    expect(posts).toHaveLength(1);
    expect(mocks.toast).toHaveBeenCalledWith(
      expect.objectContaining({ title: 'Something went wrong.', status: 'error' }),
    );
  });
});
