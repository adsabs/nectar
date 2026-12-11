import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import axios from 'axios';

import { render, screen, waitFor } from '@/test-utils';
import Login from '@/pages/user/account/login';

vi.mock('axios');

vi.mock('@/api/api', () => ({
  default: { reset: vi.fn(), setUserData: vi.fn() },
}));

const mocks = vi.hoisted(() => ({
  push: vi.fn(),
  reload: vi.fn(),
  resetUser: vi.fn(),
  query: {} as Record<string, string>,
}));

vi.mock('next/router', () => ({
  useRouter: () => ({
    query: mocks.query,
    push: mocks.push,
    reload: mocks.reload,
    events: { on: vi.fn(), off: vi.fn() },
  }),
}));

vi.mock('@/lib/useUser', () => ({
  useUser: () => ({ user: {}, reset: mocks.resetUser }),
}));

const setNext = (next?: string) => {
  Object.keys(mocks.query).forEach((key) => delete mocks.query[key]);
  if (next !== undefined) {
    mocks.query.next = next;
  }
};

const stubLocation = () => {
  Object.defineProperty(window, 'location', {
    configurable: true,
    value: {
      ...window.location,
      href: 'http://localhost/user/account/login',
      origin: 'http://localhost',
      assign: vi.fn(),
    },
  });
};

const assignedTarget = () => {
  const [target] = vi.mocked(window.location.assign).mock.calls[0];
  return new URL(target as string, 'http://localhost');
};

const submitLogin = async () => {
  const { user } = render(<Login />);
  await user.type(screen.getByTestId('login-email'), 'user@example.com');
  await user.type(screen.getByTestId('login-password'), 'correct-horse');
  await user.click(screen.getByTestId('login-submit'));
};

describe('login redirect to next', () => {
  beforeEach(() => {
    stubLocation();
    mocks.resetUser.mockResolvedValue(undefined);
    vi.mocked(axios.post).mockResolvedValue({ data: { success: true } });
  });

  afterEach(() => {
    vi.clearAllMocks();
  });

  test('a relative next is reached by a full document load, not a client-side navigation', async () => {
    setNext('/search?q=star');

    await submitLogin();

    await waitFor(() => expect(window.location.assign).toHaveBeenCalled());
    const target = assignedTarget();
    expect(target.origin).toBe('http://localhost');
    expect(`${target.pathname}${target.search}`).toBe('/search?q=star');
    expect(mocks.push).not.toHaveBeenCalled();
    expect(mocks.reload).not.toHaveBeenCalled();
  });

  test('a relative next keeps its query but loses a stale notify param', async () => {
    setNext('/search?q=star&notify=account-login-success');

    await submitLogin();

    await waitFor(() => expect(window.location.assign).toHaveBeenCalled());
    const target = assignedTarget();
    expect(target.origin).toBe('http://localhost');
    expect(`${target.pathname}${target.search}`).toBe('/search?q=star');
    expect(mocks.push).not.toHaveBeenCalled();
  });

  test.each([
    ['a second authority after a matching host', '//localhost//evil.example.com'],
    ['a backslash authority after a matching host', '//localhost/\\evil.example.com'],
  ])('a next smuggling %s never navigates off-origin', async (_label, next) => {
    setNext(next);

    await submitLogin();

    await waitFor(() => expect(window.location.assign).toHaveBeenCalled());
    expect(assignedTarget().origin).toBe('http://localhost');
    expect(mocks.push).not.toHaveBeenCalled();
  });

  test('a protocol-relative next is refused and the login page reloads instead', async () => {
    setNext('//evil.example.com/steal');

    await submitLogin();

    await waitFor(() => expect(mocks.reload).toHaveBeenCalled());
    expect(window.location.assign).not.toHaveBeenCalled();
    expect(mocks.push).not.toHaveBeenCalled();
  });

  test('an absolute external next is refused and the login page reloads instead', async () => {
    setNext('https://evil.example.com/steal');

    await submitLogin();

    await waitFor(() => expect(mocks.reload).toHaveBeenCalled());
    expect(window.location.assign).not.toHaveBeenCalled();
    expect(mocks.push).not.toHaveBeenCalled();
  });

  test.each([
    ['a backslash host', '/\\evil.example.com'],
    ['a tab-obscured protocol-relative host', '/\t/evil.example.com'],
    ['a newline-obscured protocol-relative host', '/\n/evil.example.com'],
  ])('a next that resolves off-origin through %s is refused', async (_label, next) => {
    setNext(next);

    await submitLogin();

    await waitFor(() => expect(mocks.reload).toHaveBeenCalled());
    expect(window.location.assign).not.toHaveBeenCalled();
    expect(mocks.push).not.toHaveBeenCalled();
  });

  test('a next without a leading slash is refused, as it is today', async () => {
    setNext('search?q=star');

    await submitLogin();

    await waitFor(() => expect(mocks.reload).toHaveBeenCalled());
    expect(window.location.assign).not.toHaveBeenCalled();
    expect(mocks.push).not.toHaveBeenCalled();
  });

  test('a next that cannot be decoded is refused and the login page reloads instead', async () => {
    setNext('%E0%A4%A');

    await submitLogin();

    await waitFor(() => expect(mocks.reload).toHaveBeenCalled());
    expect(window.location.assign).not.toHaveBeenCalled();
    expect(mocks.push).not.toHaveBeenCalled();
  });

  test('no next reloads the login page', async () => {
    setNext(undefined);

    await submitLogin();

    await waitFor(() => expect(mocks.reload).toHaveBeenCalled());
    expect(window.location.assign).not.toHaveBeenCalled();
    expect(mocks.push).not.toHaveBeenCalled();
  });
});
