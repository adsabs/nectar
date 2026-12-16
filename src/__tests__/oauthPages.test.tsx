import { fireEvent, render, screen, waitFor } from '@/test-utils';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import axios, { AxiosError, AxiosHeaders } from 'axios';
import OAuthConsentPage, { SCOPE_WORDS } from '@/pages/user/account/oauth-consent';
import OAuthErrorPage, { ERROR_MESSAGES } from '@/pages/user/account/oauth-error';
import LoginPage from '@/pages/user/account/login';

// MCP OAuth consent and error pages (api-gateway MCP OAuth, cards 3.4 and 3.5)

const router = {
  isReady: true,
  query: {} as Record<string, string>,
  asPath: '/',
  replace: vi.fn(),
  push: vi.fn(),
  reload: vi.fn(),
  events: { on: vi.fn(), off: vi.fn() },
};
vi.mock('next/router', () => ({ useRouter: () => router }));

// Signed in, unless a test says otherwise
const session = { isAuthenticated: true, logout: vi.fn() };
vi.mock('@/lib/useSession', () => ({ useSession: () => session }));

const DETAILS = {
  app_name: 'Claude Code',
  app_domain: 'claude.ai',
  redirect_host: 'localhost',
  redirect_uri: 'http://localhost:53122/callback',
  scopes: ['mcp:read', 'mcp:write'],
  email: 'alice@example.org',
  csrf_token: 'csrf-123',
};

// An axios error with the given HTTP status, as the gateway would give
const httpError = (status: number) =>
  new AxiosError('failed', String(status), undefined, undefined, {
    status,
    statusText: '',
    headers: {},
    config: { headers: new AxiosHeaders() },
    data: {},
  });

beforeEach(() => {
  router.query = {};
  router.asPath = '/';
  router.replace.mockReset();
  router.push.mockReset();
  router.reload.mockReset();
  session.isAuthenticated = true;
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe('OAuth consent page', () => {
  test('shows the request details and posts Allow or Deny as a form to the gateway', async () => {
    router.query = { request: 'req-1' };
    const get = vi.spyOn(axios, 'get').mockResolvedValue({ data: DETAILS });

    const { container } = render(<OAuthConsentPage />);

    expect(await screen.findByText(/Claude Code \(claude\.ai\) wants access/)).toBeInTheDocument();
    // The details come from the gateway on this host, with the session cookie
    expect(get).toHaveBeenCalledWith('/v1/oauth/consent/req-1', { withCredentials: true });
    expect(screen.getByText('alice@example.org')).toBeInTheDocument();
    expect(screen.getByText(DETAILS.redirect_uri)).toBeInTheDocument();
    expect(screen.getByText(SCOPE_WORDS['mcp:read'])).toBeInTheDocument();
    expect(screen.getByText(SCOPE_WORDS['mcp:write'])).toBeInTheDocument();
    expect(screen.getByText(/Continue only if you just clicked Connect in Claude Code/)).toBeInTheDocument();

    // A plain form post with the request's own CSRF token, no script call
    const form = container.querySelector('form');
    expect(form.getAttribute('method')).toBe('post');
    expect(form.getAttribute('action')).toBe('/v1/oauth/consent/req-1');
    const csrf = form.querySelector<HTMLInputElement>('input[name="csrf_token"]');
    expect(csrf.type).toBe('hidden');
    expect(csrf.value).toBe('csrf-123');
    const allow = screen.getByRole('button', { name: 'Allow' });
    const deny = screen.getByRole('button', { name: 'Deny' });
    expect([allow.getAttribute('name'), allow.getAttribute('value'), allow.getAttribute('type')]).toEqual([
      'decision',
      'allow',
      'submit',
    ]);
    expect([deny.getAttribute('name'), deny.getAttribute('value'), deny.getAttribute('type')]).toEqual([
      'decision',
      'deny',
      'submit',
    ]);
  });

  test('shows a scope with no words by its name', async () => {
    router.query = { request: 'req-1' };
    vi.spyOn(axios, 'get').mockResolvedValue({ data: { ...DETAILS, scopes: ['mcp:new'] } });

    render(<OAuthConsentPage />);

    expect(await screen.findByText('mcp:new')).toBeInTheDocument();
  });

  test('a refused request (404) goes to the error page as expired', async () => {
    router.query = { request: 'used' };
    vi.spyOn(axios, 'get').mockRejectedValue(httpError(404));

    render(<OAuthConsentPage />);

    await waitFor(() => expect(router.replace).toHaveBeenCalledWith('/user/account/oauth-error?error=consent_expired'));
  });

  test('a gateway failure goes to the error page as try again later', async () => {
    router.query = { request: 'req-1' };
    vi.spyOn(axios, 'get').mockRejectedValue(httpError(503));

    render(<OAuthConsentPage />);

    await waitFor(() => expect(router.replace).toHaveBeenCalledWith('/user/account/oauth-error?error=try_again_later'));
  });

  test('a second post of the form is stopped and the buttons stay enabled', async () => {
    router.query = { request: 'req-1' };
    vi.spyOn(axios, 'get').mockResolvedValue({ data: DETAILS });
    const { container } = render(<OAuthConsentPage />);
    await screen.findByText(/wants access/);
    const form = container.querySelector('form');
    // jsdom cannot navigate, so each submit event is a post the browser would send
    const submit = () => form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));

    // dispatchEvent is false when the page called preventDefault
    expect(submit()).toBe(true);
    expect(submit()).toBe(false);
    // A disabled submit button would leave decision out of the form
    expect(screen.getByRole('button', { name: 'Allow' })).toBeEnabled();
    expect(screen.getByRole('button', { name: 'Deny' })).toBeEnabled();
  });

  test('the loading spinner has screen-reader text', () => {
    router.query = { request: 'req-1' };
    vi.spyOn(axios, 'get').mockReturnValue(new Promise(() => undefined));

    render(<OAuthConsentPage />);

    expect(screen.getByText('Loading the sign-in request')).toBeInTheDocument();
  });

  test('a signed-out visitor goes to the login, which returns to this page, and calls nothing', async () => {
    router.query = { request: 'req-1' };
    router.asPath = '/user/account/oauth-consent?request=req-1';
    session.isAuthenticated = false;
    const get = vi.spyOn(axios, 'get');

    render(<OAuthConsentPage />);

    await waitFor(() =>
      expect(router.replace).toHaveBeenCalledWith(
        '/user/account/login?next=%2Fuser%2Faccount%2Foauth-consent%3Frequest%3Dreq-1',
      ),
    );
    expect(get).not.toHaveBeenCalled();
  });

  test('no request id goes to the error page and calls nothing', async () => {
    const get = vi.spyOn(axios, 'get');

    render(<OAuthConsentPage />);

    await waitFor(() => expect(router.replace).toHaveBeenCalledWith('/user/account/oauth-error?error=consent_expired'));
    expect(get).not.toHaveBeenCalled();
  });
});

describe('OAuth error page', () => {
  test.each(Object.entries(ERROR_MESSAGES))('code %s shows its own message', (code, message) => {
    router.query = { error: code };

    render(<OAuthErrorPage />);

    expect(screen.getByRole('heading', { name: message.title })).toBeInTheDocument();
    expect(screen.getByText(message.why)).toBeInTheDocument();
    expect(screen.getByText(message.next)).toBeInTheDocument();
  });

  test.each(['<b>free text</b>', 'toString', ''])('code %j shows the general message, never the code', (code) => {
    router.query = { error: code };

    const { container } = render(<OAuthErrorPage />);

    expect(screen.getByRole('heading', { name: 'SciX could not connect the app' })).toBeInTheDocument();
    if (code) {
      expect(container.textContent).not.toContain(code);
    }
  });
});

describe('Login return to the consent page', () => {
  // Signs in on the login page with the given ?next= and returns the window.location.assign spy
  const signIn = async (next: string) => {
    router.query = { next: encodeURIComponent(next) };
    vi.spyOn(axios, 'post').mockResolvedValue({ data: { success: true } });
    const assign = vi.fn();
    vi.spyOn(window, 'location', 'get').mockReturnValue({ ...window.location, assign });
    render(<LoginPage />);
    fireEvent.change(screen.getByPlaceholderText('email@example.com'), { target: { value: 'a@example.org' } });
    fireEvent.change(screen.getByPlaceholderText('*******'), { target: { value: 'Secret123' } });
    fireEvent.click(screen.getByTestId('login-submit'));
    await waitFor(() => expect(assign.mock.calls.length + router.push.mock.calls.length).toBe(1));
    return assign;
  };

  test('goes to the consent page by a full page load, so the page gets its own CSP', async () => {
    const assign = await signIn('/user/account/oauth-consent?request=req-1');
    expect(assign).toHaveBeenCalledWith('/user/account/oauth-consent?request=req-1');
    expect(router.push).not.toHaveBeenCalled();
  });

  test('goes to other pages by an in-app jump, as before', async () => {
    const assign = await signIn('/user/account/oauth-consent-other?request=req-1');
    expect(router.push).toHaveBeenCalledWith('/user/account/oauth-consent-other?request=req-1');
    expect(assign).not.toHaveBeenCalled();
  });
});
