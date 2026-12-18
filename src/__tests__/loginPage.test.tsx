import { act, screen, waitFor } from '@testing-library/react';
import { rest } from 'msw';
import { afterEach, beforeEach, describe, expect, test, TestContext, vi } from 'vitest';
import { render } from '@/test-utils';
import type { ILoginResponse } from '@/pages/api/auth/login';
import Login from '@/pages/user/account/login';

const mockPush = vi.fn<(url: string) => Promise<boolean>>();
const mockReload = vi.fn<() => void>();
const mockQuery: Record<string, string> = {};

vi.mock('next/router', () => ({
  useRouter: () => ({
    query: mockQuery,
    push: mockPush,
    reload: mockReload,
    events: { on: vi.fn(), off: vi.fn() },
  }),
}));

const respondWith = (server: TestContext['server'], body: ILoginResponse, status = 200) => {
  server.use(rest.post('*/api/auth/login', (_req, res, ctx) => res(ctx.status(status), ctx.json(body))));
};

const submitCredentials = async () => {
  const { user } = render(<Login />);
  await user.type(screen.getByTestId('login-email'), 'test@example.com');
  await user.type(screen.getByTestId('login-password'), 'hunter22');
  await user.click(screen.getByTestId('login-submit'));
};

const originalLocation = window.location;

const stubLocation = () => {
  Object.defineProperty(window, 'location', {
    configurable: true,
    value: { ...originalLocation, origin: 'http://localhost', assign: vi.fn() },
  });
};

const flushMutation = () =>
  act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 0));
  });

describe('Login page', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockPush.mockResolvedValue(true);
    delete mockQuery.next;
  });

  afterEach(() => {
    Object.defineProperty(window, 'location', { configurable: true, value: originalLocation });
  });

  test('keeps the submit button loading and hides Register while the reload is pending', async ({
    server,
  }: TestContext) => {
    respondWith(server, { success: true });
    await submitCredentials();

    await waitFor(() => expect(mockReload).toHaveBeenCalledOnce());
    await flushMutation();

    expect(screen.getByTestId('login-submit')).toHaveAttribute('data-loading');
    expect(screen.queryByRole('link', { name: 'Register' })).not.toBeInTheDocument();
  });

  test('keeps the submit button loading and hides Register while the next redirect is pending', async ({
    server,
  }: TestContext) => {
    stubLocation();
    mockQuery.next = encodeURIComponent('/user/libraries');
    respondWith(server, { success: true });
    await submitCredentials();

    await waitFor(() => expect(window.location.assign).toHaveBeenCalledWith('http://localhost/user/libraries'));
    await flushMutation();

    expect(mockReload).not.toHaveBeenCalled();
    expect(screen.getByTestId('login-submit')).toHaveAttribute('data-loading');
    expect(screen.queryByRole('link', { name: 'Register' })).not.toBeInTheDocument();
  });

  test('restores the submit button and Register after invalid credentials', async ({ server }: TestContext) => {
    respondWith(server, { success: false, error: 'invalid-credentials' }, 401);
    await submitCredentials();

    expect(await screen.findByText('Invalid credentials')).toBeInTheDocument();
    expect(screen.getByTestId('login-submit')).not.toHaveAttribute('data-loading');
    expect(screen.getByRole('link', { name: 'Register' })).toBeInTheDocument();
    expect(mockReload).not.toHaveBeenCalled();
  });
});
