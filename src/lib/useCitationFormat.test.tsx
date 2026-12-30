import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { ThemeProvider } from '@chakra-ui/react';
import { renderHook, waitFor } from '@testing-library/react';
import { rest } from 'msw';
import { ReactNode } from 'react';
import { beforeEach, describe, expect, test, vi } from 'vitest';

import { ApiTargets } from '@/api/models';
import { DEFAULT_USER_DATA } from '@/api/user/models';
import { IADSApiUserDataResponse } from '@/api/user/types';
import { DEFAULT_EXPORT_FORMATS } from '@/components/CitationExporter/models';
import { encodeCopyCitationOverride } from '@/lib/citationFormat';
import { apiHandlerRoute } from '@/mocks/mockHelpers';
import { server } from '@/mocks/server';
import { createStore, StoreProvider } from '@/store';
import { theme } from '@/theme';
import { AppMode } from '@/types';

import { useCitationFormat } from './useCitationFormat';

const mocks = vi.hoisted(() => ({
  useSession: vi.fn<() => { isAuthenticated: boolean }>(),
  toast: Object.assign(vi.fn(), { isActive: vi.fn(() => false) }),
}));

vi.mock('@/lib/useSession', () => ({ useSession: mocks.useSession }));

vi.mock('@chakra-ui/react', async () => {
  const actual = await vi.importActual<typeof import('@chakra-ui/react')>('@chakra-ui/react');
  return { ...actual, useToast: () => mocks.toast };
});

const createProdQueryClient = () =>
  new QueryClient({
    defaultOptions: {
      queries: {
        refetchOnWindowFocus: false,
        refetchOnMount: false,
        refetchOnReconnect: false,
        staleTime: Infinity,
        cacheTime: 30 * 60 * 1000,
        retry: false,
        retryOnMount: false,
      },
    },
  });

const settingsHandler = (settings: Partial<IADSApiUserDataResponse>) =>
  rest.get(apiHandlerRoute(ApiTargets.USER_DATA), (_req, res, ctx) =>
    res(ctx.status(200), ctx.json({ ...DEFAULT_USER_DATA, ...settings })),
  );

const renderCitationFormat = (mode = AppMode.ASTROPHYSICS) => {
  const store = createStore({ mode });
  const queryClient = createProdQueryClient();
  const wrapper = ({ children }: { children: ReactNode }) => (
    <ThemeProvider theme={theme}>
      <QueryClientProvider client={queryClient}>
        <StoreProvider createStore={() => store}>{children}</StoreProvider>
      </QueryClientProvider>
    </ThemeProvider>
  );

  return renderHook(() => useCitationFormat(), { wrapper });
};

beforeEach(() => {
  mocks.toast.mockClear();
  mocks.useSession.mockReset();
  mocks.useSession.mockReturnValue({ isAuthenticated: false });

  server.use(
    rest.get(apiHandlerRoute(ApiTargets.EXPORT_MANIFEST), (_req, res, ctx) =>
      res(ctx.status(200), ctx.json(DEFAULT_EXPORT_FORMATS)),
    ),
  );
});

describe('useCitationFormat through the real settings query', () => {
  test('is ready immediately for an anonymous reader', () => {
    const { result } = renderCitationFormat(AppMode.PLANET_SCIENCE);

    expect(result.current.isReady).toBe(true);
    expect(result.current.format.id).toBe('icarus');
  });

  describe('on the first render, before an authenticated reader’s settings arrive', () => {
    beforeEach(() => {
      mocks.useSession.mockReturnValue({ isAuthenticated: true });
      server.use(settingsHandler({ defaultExportFormat: 'APS Journals' }));
    });

    test('renders rather than suspending', () => {
      const { result } = renderCitationFormat();

      expect(result.current.format).toBeDefined();
    });

    test('reports not ready', () => {
      const { result } = renderCitationFormat();

      expect(result.current.isReady).toBe(false);
    });

    test('resolves the placeholder format, which is the whole reason isReady exists', () => {
      const { result } = renderCitationFormat();

      expect(result.current.format.id).toBe('bibtex');
      expect(result.current.format.name).toBe('BibTeX');
    });

    test('settles on the saved format afterwards, so the window is real but transient', async () => {
      const { result } = renderCitationFormat();

      expect(result.current.format.id).toBe('bibtex');

      await waitFor(() => expect(result.current.isReady).toBe(true));
      expect(result.current.format.id).toBe('apsj');
    });
  });

  test('switches to the saved format once settings arrive', async () => {
    mocks.useSession.mockReturnValue({ isAuthenticated: true });
    server.use(settingsHandler({ defaultExportFormat: 'APS Journals' }));

    const { result } = renderCitationFormat();

    await waitFor(() => expect(result.current.isReady).toBe(true));
    expect(result.current.format.id).toBe('apsj');
    expect(result.current.format.name).toBe('APS Journals');
  });

  test('honours a saved format that the quick-copy modal cannot show', async () => {
    mocks.useSession.mockReturnValue({ isAuthenticated: true });
    server.use(settingsHandler({ defaultExportFormat: 'APS Journals' }));

    const { result } = renderCitationFormat();

    await waitFor(() => expect(result.current.isReady).toBe(true));
    expect(result.current.format.isInModal).toBe(false);
    expect(result.current.format.asHtml).toBe(true);
  });

  test('resolves a saved custom format with the name the reader gave it', async () => {
    mocks.useSession.mockReturnValue({ isAuthenticated: true });
    server.use(
      settingsHandler({
        defaultExportFormat: 'custom',
        customFormats: [{ id: 'format-abc', name: 'My Format', code: '%1H:%Y:%q' }],
      }),
    );

    const { result } = renderCitationFormat();

    await waitFor(() => expect(result.current.isReady).toBe(true));
    expect(result.current.format.id).toBe('custom');
    expect(result.current.format.name).toBe('My Format');
    expect(result.current.format.customFormat).toBe('%1H:%Y:%q');
    expect(result.current.format.customFormatId).toBe('format-abc');
  });

  test('falls back to the discipline default when a custom default has no saved formats', async () => {
    mocks.useSession.mockReturnValue({ isAuthenticated: true });
    server.use(settingsHandler({ defaultExportFormat: 'custom', customFormats: [] }));

    const { result } = renderCitationFormat(AppMode.PLANET_SCIENCE);

    await waitFor(() => expect(result.current.isReady).toBe(true));
    expect(result.current.format.id).toBe('icarus');
  });

  test('resolves from the settings passed to resolveWithSettings, not from hook state', async () => {
    mocks.useSession.mockReturnValue({ isAuthenticated: true });
    server.use(settingsHandler({ defaultExportFormat: 'BibTeX' }));

    const { result } = renderCitationFormat();

    await waitFor(() => expect(result.current.isReady).toBe(true));
    expect(result.current.format.id).toBe('bibtex');

    const resolved = result.current.resolveWithSettings({ ...DEFAULT_USER_DATA, defaultExportFormat: 'AGU' });

    expect(resolved.id).toBe('agu');
    expect(resolved.asHtml).toBe(true);
  });
});

describe('the copy override reaches copying without reaching export (copy-override criterion 7)', () => {
  const signedInWithOverride = (settings: Partial<IADSApiUserDataResponse>) => {
    mocks.useSession.mockReturnValue({ isAuthenticated: true });
    server.use(settingsHandler(settings));
    return renderCitationFormat();
  };

  test('format stays on the export preference while copyFormat follows the override', async () => {
    const { result } = signedInWithOverride({
      defaultExportFormat: 'BibTeX',
      defaultCitationFormat: encodeCopyCitationOverride('ris'),
    });

    await waitFor(() => expect(result.current.isReady).toBe(true));

    expect(result.current.format.id).toBe('bibtex');
    expect(result.current.copyFormat.id).toBe('ris');
  });

  test('the two agree when no override is stored', async () => {
    const { result } = signedInWithOverride({ defaultExportFormat: 'RIS', defaultCitationFormat: '' });

    await waitFor(() => expect(result.current.isReady).toBe(true));

    expect(result.current.format.id).toBe('ris');
    expect(result.current.copyFormat.id).toBe('ris');
  });

  test('a legacy bare value moves neither of them', async () => {
    const { result } = signedInWithOverride({ defaultExportFormat: 'BibTeX', defaultCitationFormat: 'agu' });

    await waitFor(() => expect(result.current.isReady).toBe(true));

    expect(result.current.format.id).toBe('bibtex');
    expect(result.current.copyFormat.id).toBe('bibtex');
  });

  test('resolveWithSettings resolves the copy format, since only copy surfaces call it', async () => {
    const { result } = signedInWithOverride({ defaultExportFormat: 'BibTeX' });

    await waitFor(() => expect(result.current.isReady).toBe(true));

    const resolved = result.current.resolveWithSettings({
      ...DEFAULT_USER_DATA,
      defaultExportFormat: 'BibTeX',
      defaultCitationFormat: encodeCopyCitationOverride('ris'),
    });

    expect(resolved.id).toBe('ris');
  });

  test('an override naming a format outside the copy list moves neither of them', async () => {
    const { result } = signedInWithOverride({
      defaultExportFormat: 'BibTeX',
      defaultCitationFormat: encodeCopyCitationOverride('apsj'),
    });

    await waitFor(() => expect(result.current.isReady).toBe(true));

    expect(result.current.format.id).toBe('bibtex');
    expect(result.current.copyFormat.id).toBe('bibtex');
  });

  test('an override of a custom format moves neither of them', async () => {
    const { result } = signedInWithOverride({
      defaultExportFormat: 'BibTeX',
      defaultCitationFormat: encodeCopyCitationOverride('custom'),
      customFormats: [{ id: 'format-abc', name: 'My Format', code: '%1H:%Y:%q' }],
    });

    await waitFor(() => expect(result.current.isReady).toBe(true));

    expect(result.current.format.id).toBe('bibtex');
    expect(result.current.copyFormat.id).toBe('bibtex');
  });
});
