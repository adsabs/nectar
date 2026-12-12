import { ThemeProvider } from '@chakra-ui/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { rest } from 'msw';
import { ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';

import { SettingsLayout } from '@/components/Layout/SettingsLayout';
import { ApiTargets } from '@/api/models';
import { DEFAULT_USER_DATA } from '@/api/user/models';
import { IADSApiUserDataParams, IADSApiUserDataResponse, UserDataKeys } from '@/api/user/types';
import { userKeys } from '@/api/user/user';
import { DEFAULT_EXPORT_FORMATS } from '@/components/CitationExporter/models';
import { useSettings } from '@/lib/useSettings';
import { apiHandlerRoute } from '@/mocks/mockHelpers';
import { server } from '@/mocks/server';
import { createStore, StoreProvider } from '@/store';
import { theme } from '@/theme';

const mocks = vi.hoisted(() => ({
  toast: Object.assign(vi.fn(), { isActive: vi.fn(() => false) }),
}));

vi.mock('@/lib/useSession', () => ({ useSession: () => ({ isAuthenticated: false }) }));

vi.mock('next/router', () => ({
  useRouter: () => ({
    pathname: '/user/settings/application',
    asPath: '/user/settings/application',
    query: {},
    isReady: true,
    push: vi.fn(),
    replace: vi.fn(),
    events: { on: vi.fn(), off: vi.fn() },
  }),
}));

vi.mock('@chakra-ui/react', async () => {
  const actual = await vi.importActual<typeof import('@chakra-ui/react')>('@chakra-ui/react');
  return { ...actual, useToast: () => mocks.toast };
});

const SAVED_PARAMS: Partial<IADSApiUserDataParams> = { [UserDataKeys.MIN_AUTHOR_RESULT]: '7' };

const createDeferred = () => {
  let resolve: () => void = () => undefined;
  const promise = new Promise<void>((r) => {
    resolve = r;
  });
  return { promise, resolve };
};

type Gate = ReturnType<typeof createDeferred>;

let openGates: Gate[] = [];

const gateSettingsPost = (statusForRequest: (index: number) => number) => {
  const gates: Gate[] = [];
  const bodies: unknown[] = [];
  server.use(
    rest.post(apiHandlerRoute(ApiTargets.USER_DATA), async (req, res, ctx) => {
      const status = statusForRequest(bodies.length);
      bodies.push(await req.json());
      const gate = createDeferred();
      gates.push(gate);
      openGates.push(gate);
      await gate.promise;
      return status === 200
        ? res(ctx.status(200), ctx.json({ ...DEFAULT_USER_DATA, ...SAVED_PARAMS }))
        : res(ctx.status(status), ctx.json({ error: 'boom' }));
    }),
  );
  return { gates, bodies };
};

const OTHER_PARAMS: Partial<IADSApiUserDataParams> = { [UserDataKeys.MIN_AUTHOR_RESULT]: '8' };

const SettingsWriter = () => {
  const { updateSettings } = useSettings();
  return (
    <>
      <button type="button" onClick={() => updateSettings(SAVED_PARAMS)}>
        write setting
      </button>
      <button type="button" onClick={() => updateSettings(OTHER_PARAMS)}>
        write other setting
      </button>
    </>
  );
};

const providersFor = (queryClient: QueryClient) => {
  const store = createStore({});
  const Providers = ({ children }: { children: ReactNode }) => (
    <ThemeProvider theme={theme}>
      <QueryClientProvider client={queryClient}>
        <StoreProvider createStore={() => store}>{children}</StoreProvider>
      </QueryClientProvider>
    </ThemeProvider>
  );
  return Providers;
};

const renderSettingsPage = (queryClient = new QueryClient()) =>
  render(
    <SettingsLayout title="Search Settings">
      <SettingsWriter />
    </SettingsLayout>,
    { wrapper: providersFor(queryClient) },
  );

const renderWriterWithoutHeader = (queryClient: QueryClient) =>
  render(<SettingsWriter />, { wrapper: providersFor(queryClient) });

const writeSetting = () => fireEvent.click(screen.getByRole('button', { name: 'write setting' }));
const writeOtherSetting = () => fireEvent.click(screen.getByRole('button', { name: 'write other setting' }));

beforeEach(() => {
  mocks.toast.mockClear();
  server.use(
    rest.get(apiHandlerRoute(ApiTargets.EXPORT_MANIFEST), (_req, res, ctx) =>
      res(ctx.status(200), ctx.json(DEFAULT_EXPORT_FORMATS)),
    ),
  );
});

afterEach(() => {
  openGates.forEach((gate) => gate.resolve());
  openGates = [];
  vi.useRealTimers();
});

describe('SettingsSaveStatus in the settings header', () => {
  test('announces "Saving…" through a polite live region while the save is in flight', async () => {
    const { gates } = gateSettingsPost(() => 200);
    renderSettingsPage();

    const status = screen.getByRole('status');
    expect(status).toHaveAttribute('aria-live', 'polite');
    expect(status).not.toHaveTextContent(/saving/i);

    writeSetting();

    await waitFor(() => expect(within(status).getByText('Saving…')).toBeInTheDocument());
    expect(status.querySelector('.chakra-spinner')).not.toBeNull();
    expect(gates).toHaveLength(1);

    await act(async () => gates[0].resolve());
  });

  test('keeps "Saving…" while an earlier save is still in flight after a later one succeeds', async () => {
    const { gates } = gateSettingsPost(() => 200);
    const queryClient = new QueryClient();
    renderSettingsPage(queryClient);
    const status = screen.getByRole('status');
    const mutationStatuses = () =>
      queryClient
        .getMutationCache()
        .getAll()
        .map((m) => m.state.status);

    writeSetting();
    await waitFor(() => expect(gates).toHaveLength(1));
    writeOtherSetting();
    await waitFor(() => expect(gates).toHaveLength(2));

    await act(async () => gates[1].resolve());
    await waitFor(() => expect(mutationStatuses()).toEqual(['loading', 'success']));

    expect(within(status).getByText('Saving…')).toBeInTheDocument();
    expect(status).not.toHaveTextContent(/saved/i);

    await act(async () => gates[0].resolve());
    await waitFor(() => expect(within(status).getByText('Saved')).toBeInTheDocument());
    expect(status).not.toHaveTextContent(/saving/i);
  });

  test('does not flash "Saved" for a save that finished before the header mounted', async () => {
    const { gates } = gateSettingsPost(() => 200);
    const queryClient = new QueryClient();
    const mutationStatuses = () =>
      queryClient
        .getMutationCache()
        .getAll()
        .map((m) => m.state.status);

    const previousPage = renderWriterWithoutHeader(queryClient);
    writeSetting();
    await waitFor(() => expect(gates).toHaveLength(1));
    await act(async () => gates[0].resolve());
    await waitFor(() => expect(mutationStatuses()).toEqual(['success']));
    previousPage.unmount();

    renderSettingsPage(queryClient);
    const status = screen.getByRole('status');
    expect(status).toBeEmptyDOMElement();

    writeOtherSetting();
    await waitFor(() => expect(within(status).getByText('Saving…')).toBeInTheDocument());
    await act(async () => gates[1].resolve());
    await waitFor(() => expect(within(status).getByText('Saved')).toBeInTheDocument());
  });

  test('shows "Couldn\'t save" with a Retry that resends the same values', async () => {
    const { gates, bodies } = gateSettingsPost((index) => (index === 0 ? 500 : 200));
    const queryClient = new QueryClient();
    renderSettingsPage(queryClient);
    const cachedMinAuthors = () =>
      queryClient.getQueryData<IADSApiUserDataResponse>(userKeys.getUserSettings())?.[UserDataKeys.MIN_AUTHOR_RESULT];
    const status = screen.getByRole('status');

    writeSetting();
    await waitFor(() => expect(gates).toHaveLength(1));
    await act(async () => gates[0].resolve());

    await waitFor(() => expect(within(status).getByText("Couldn't save")).toBeInTheDocument());

    expect(within(status).queryByRole('button')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Retry' }));
    await waitFor(() => expect(gates).toHaveLength(2));
    expect(bodies[1]).toEqual(bodies[0]);
    expect(within(status).getByText('Saving…')).toBeInTheDocument();
    expect(status).not.toHaveTextContent("Couldn't save");

    await act(async () => gates[1].resolve());
    await waitFor(() => expect(within(status).getByText('Saved')).toBeInTheDocument());
    expect(status).not.toHaveTextContent("Couldn't save");
    expect(cachedMinAuthors()).toBe('7');
  });

  test('clears "Couldn\'t save" when a later ordinary save succeeds', async () => {
    const { gates } = gateSettingsPost((index) => (index === 0 ? 500 : 200));
    renderSettingsPage();
    const status = screen.getByRole('status');

    writeSetting();
    await waitFor(() => expect(gates).toHaveLength(1));
    await act(async () => gates[0].resolve());
    await waitFor(() => expect(within(status).getByText("Couldn't save")).toBeInTheDocument());

    writeOtherSetting();
    await waitFor(() => expect(gates).toHaveLength(2));
    await act(async () => gates[1].resolve());
    await waitFor(() => expect(within(status).getByText('Saved')).toBeInTheDocument());
    expect(status).not.toHaveTextContent("Couldn't save");
    expect(screen.queryByRole('button', { name: 'Retry' })).toBeNull();
  });

  test('replaces "Saved" with "Saving…" at once when another save starts', async () => {
    const { gates } = gateSettingsPost(() => 200);
    renderSettingsPage();
    const status = screen.getByRole('status');

    writeSetting();
    await waitFor(() => expect(gates).toHaveLength(1));
    await act(async () => gates[0].resolve());
    await waitFor(() => expect(within(status).getByText('Saved')).toBeInTheDocument());

    writeOtherSetting();
    await waitFor(() => expect(within(status).getByText('Saving…')).toBeInTheDocument());
    expect(status).not.toHaveTextContent(/saved/i);
  });

  test('shows "Saved" after a successful save, then removes it from the live region', async () => {
    vi.useFakeTimers();
    const { gates } = gateSettingsPost(() => 200);
    renderSettingsPage();
    const status = screen.getByRole('status');

    writeSetting();
    await waitFor(() => expect(gates).toHaveLength(1));
    await act(async () => gates[0].resolve());

    await waitFor(() => expect(within(status).getByText('Saved')).toBeInTheDocument());
    expect(status).not.toHaveTextContent(/saving/i);

    await act(async () => vi.advanceTimersByTimeAsync(2500));
    await waitFor(() => expect(status).not.toHaveTextContent(/saved/i));
    expect(status).toBeEmptyDOMElement();
  });
});
