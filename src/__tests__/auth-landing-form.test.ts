import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import axios from 'axios';
import { NextApiResponse } from 'next';
import { IronSession } from 'iron-session';

import { handleAuthentication } from '../pages/api/auth/login';
import logoutRoute from '../pages/api/auth/logout';

vi.mock('iron-session/next', () => ({
  withIronSessionApiRoute: (handler: unknown) => handler,
  withIronSessionSsr: (handler: unknown) => handler,
}));

vi.mock('@/auth-utils', async (orig) => {
  const actual = await orig<typeof import('@/auth-utils')>();
  return {
    ...actual,
    configWithCSRF: vi.fn(async (config: unknown) => config),
    fetchUserData: vi.fn(async () => ({
      data: { access_token: 'tok', username: 'u@example.com', anonymous: false, expires_at: '9999999999' },
    })),
    hash: vi.fn(async () => 'hashed'),
  };
});

const getMockSession = (data: Partial<IronSession>) => {
  const session = {
    ...data,
    destroy: vi.fn(() => {
      const bag = session as unknown as Record<string, unknown>;
      for (const key of Object.keys(bag)) {
        if (!['destroy', 'save'].includes(key)) {
          delete bag[key];
        }
      }
    }),
    save: vi.fn().mockResolvedValue(undefined),
  } as unknown as IronSession & { destroy: ReturnType<typeof vi.fn>; save: ReturnType<typeof vi.fn> };
  return session;
};

const getMockRes = () =>
  ({
    setHeader: vi.fn(),
    status: vi.fn().mockReturnThis(),
    json: vi.fn().mockReturnThis(),
  } as unknown as NextApiResponse);

describe('login preserves the landing form preference', () => {
  beforeEach(() => {
    vi.spyOn(axios, 'request').mockResolvedValue({
      status: 200,
      data: { message: 'success' },
      headers: { 'set-cookie': ['session=abc; Path=/'] },
    });
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  test('keeps a stored preference across the session reset', async () => {
    const session = getMockSession({ landingForm: 'classic' });

    await handleAuthentication({ email: 'u@example.com', password: 'pw' }, getMockRes(), session);

    expect(session.destroy).toHaveBeenCalled();
    expect(session.save).toHaveBeenCalled();
    expect(session.landingForm).toBe('classic');
  });

  test('does not invent a preference when none was stored', async () => {
    const session = getMockSession({});

    await handleAuthentication({ email: 'u@example.com', password: 'pw' }, getMockRes(), session);

    expect(session.save).toHaveBeenCalled();
    expect(session.landingForm).toBeUndefined();
  });

  test('still marks the session authenticated', async () => {
    const session = getMockSession({ landingForm: 'paper' });

    await handleAuthentication({ email: 'u@example.com', password: 'pw' }, getMockRes(), session);

    expect(session.isAuthenticated).toBe(true);
    expect(session.landingForm).toBe('paper');
  });
});

describe('logout preserves the landing form preference', () => {
  const runLogout = (session: ReturnType<typeof getMockSession>) => {
    const req = { method: 'POST', session } as unknown as Parameters<typeof logoutRoute>[0];
    return (logoutRoute as unknown as (r: unknown, s: unknown) => Promise<void>)(req, getMockRes());
  };

  beforeEach(() => {
    vi.spyOn(axios, 'request').mockResolvedValue({
      status: 200,
      data: { message: 'success' },
      headers: { 'set-cookie': ['session=abc; Path=/'] },
    });
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  test('keeps a stored preference across the session reset', async () => {
    const session = getMockSession({ landingForm: 'classic' });

    await runLogout(session);

    expect(session.destroy).toHaveBeenCalled();
    expect(session.save).toHaveBeenCalled();
    expect(session.landingForm).toBe('classic');
  });

  test('does not invent a preference when none was stored', async () => {
    const session = getMockSession({});

    await runLogout(session);

    expect(session.save).toHaveBeenCalled();
    expect(session.landingForm).toBeUndefined();
  });

  test('still marks the session unauthenticated', async () => {
    const session = getMockSession({ landingForm: 'paper' });

    await runLogout(session);

    expect(session.isAuthenticated).toBe(false);
    expect(session.landingForm).toBe('paper');
  });
});
