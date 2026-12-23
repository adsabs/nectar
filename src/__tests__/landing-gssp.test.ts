import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import * as Sentry from '@sentry/nextjs';
import { GetServerSidePropsContext } from 'next';
import { ParsedUrlQuery } from 'querystring';

import { landingGSSP } from '@/ssr-utils';

vi.mock('iron-session/next', () => ({
  withIronSessionSsr: (handler: unknown) => handler,
}));

vi.mock('@sentry/nextjs', async (orig) => {
  const actual = await orig<typeof import('@sentry/nextjs')>();
  return { ...actual, getIsolationScope: vi.fn() };
});

interface MockCookies {
  landingForm?: string;
  mode?: string;
}

const buildCookieHeader = ({ landingForm, mode = 'ASTROPHYSICS' }: MockCookies): string =>
  [
    landingForm && `scix_landing_form=${landingForm}`,
    mode && `scix_prefs=${encodeURIComponent(JSON.stringify({ mode }))}`,
  ]
    .filter(Boolean)
    .join('; ');

const getMockContext = (cookies: MockCookies, query: ParsedUrlQuery = {}, resolvedUrl = '/') => {
  const headers: Record<string, unknown> = {};
  const ctx = {
    req: {
      session: { save: vi.fn(), destroy: vi.fn() },
      headers: { cookie: buildCookieHeader(cookies) },
    },
    res: {
      getHeader: (name: string) => headers[name.toLowerCase()],
      setHeader: (name: string, value: unknown) => {
        headers[name.toLowerCase()] = value;
      },
    },
    query,
    resolvedUrl,
  } as unknown as GetServerSidePropsContext;
  const getSetCookies = (): string[] => (headers['set-cookie'] as string[] | undefined) ?? [];
  return { ctx, getSetCookies };
};

const getRedirect = (result: unknown): { destination: string; permanent: boolean } | null =>
  result && typeof result === 'object' && 'redirect' in result
    ? (result as { redirect: { destination: string; permanent: boolean } }).redirect
    : null;

describe('landingGSSP', () => {
  beforeEach(() => {
    vi.mocked(Sentry.getIsolationScope).mockReturnValue({ setTag: vi.fn() } as unknown as Sentry.Scope);
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  test('redirects to the classic form when the cookie prefers classic', async () => {
    const { ctx } = getMockContext({ landingForm: 'classic' });

    const result = await landingGSSP(ctx);

    expect(getRedirect(result)).toEqual({ destination: '/classic-form', permanent: false });
  });

  test('redirects to the paper form when the cookie prefers paper', async () => {
    const { ctx } = getMockContext({ landingForm: 'paper' });

    const result = await landingGSSP(ctx);

    expect(getRedirect(result)).toEqual({ destination: '/paper-form', permanent: false });
  });

  test('redirects without a session token, since the preference does not live in the session', async () => {
    const { ctx } = getMockContext({ landingForm: 'classic' });
    ctx.req.session = {} as typeof ctx.req.session;

    const result = await landingGSSP(ctx);

    expect(getRedirect(result)?.destination).toBe('/classic-form');
  });

  test('does not redirect when there is no stored preference', async () => {
    const { ctx } = getMockContext({});

    const result = await landingGSSP(ctx);

    expect(getRedirect(result)).toBeNull();
  });

  test('does not redirect when the cookie prefers modern', async () => {
    const { ctx } = getMockContext({ landingForm: 'modern' });

    const result = await landingGSSP(ctx);

    expect(getRedirect(result)).toBeNull();
  });

  test('ignores an unrecognised stored preference instead of redirecting', async () => {
    const { ctx } = getMockContext({ landingForm: 'not-a-form' });

    const result = await landingGSSP(ctx);

    expect(getRedirect(result)).toBeNull();
  });

  test.each(['EARTH_SCIENCE', 'HELIOPHYSICS', 'GENERAL'])(
    'does not redirect when the preferred discipline is %s',
    async (mode) => {
      const { ctx } = getMockContext({ landingForm: 'classic', mode });

      const result = await landingGSSP(ctx);

      expect(getRedirect(result)).toBeNull();
    },
  );

  test('does not redirect when no discipline has been chosen', async () => {
    const { ctx } = getMockContext({ landingForm: 'classic', mode: '' });

    const result = await landingGSSP(ctx);

    expect(getRedirect(result)).toBeNull();
  });

  test('carries the remaining query params onto the redirect target', async () => {
    const { ctx } = getMockContext({ landingForm: 'classic' }, { notify: 'account-login-success' });

    const result = await landingGSSP(ctx);

    expect(getRedirect(result)?.destination).toBe('/classic-form?notify=account-login-success');
  });

  test('carries repeated query params onto the redirect target', async () => {
    const { ctx } = getMockContext({ landingForm: 'classic' }, { fq: ['a', 'b'] });

    const result = await landingGSSP(ctx);

    expect(getRedirect(result)?.destination).toBe('/classic-form?fq=a&fq=b');
  });

  test('suppresses the redirect for the explicit modern marker', async () => {
    const { ctx } = getMockContext({ landingForm: 'classic' }, { form: 'modern' });

    const result = await landingGSSP(ctx);

    expect(getRedirect(result)).toBeNull();
  });

  test('records modern when the modern marker is present', async () => {
    const { ctx, getSetCookies } = getMockContext({ landingForm: 'classic' }, { form: 'modern' }, '/?form=modern');

    const result = await landingGSSP(ctx);

    expect(getSetCookies()).toEqual([expect.stringMatching(/^scix_landing_form=modern;/)]);
    expect(result).toHaveProperty('props.dehydratedAppState.landingForm', 'modern');
  });

  test('does not write the cookie when the modern marker is absent', async () => {
    const { ctx, getSetCookies } = getMockContext({ landingForm: 'modern' });

    await landingGSSP(ctx);

    expect(getSetCookies()).toEqual([]);
  });

  test('suppresses the redirect for the home-suppress marker without recording a preference', async () => {
    const { ctx, getSetCookies } = getMockContext({ landingForm: 'classic' }, { home: '1' }, '/?home=1');

    const result = await landingGSSP(ctx);

    expect(getRedirect(result)).toBeNull();
    expect(getSetCookies()).toEqual([]);
  });

  test('suppresses the redirect for the ADS entry point', async () => {
    const { ctx } = getMockContext({ landingForm: 'classic' }, { fromADS: 'true' });

    const result = await landingGSSP(ctx);

    expect(getRedirect(result)).toBeNull();
  });

  test('suppresses the redirect for a discipline forceMode entry without recording a preference', async () => {
    const { ctx, getSetCookies } = getMockContext(
      { landingForm: 'classic' },
      { forceMode: 'earth' },
      '/?forceMode=earth',
    );

    const result = await landingGSSP(ctx);

    expect(getRedirect(result)).toBeNull();
    expect(getSetCookies()).toEqual([]);
  });

  test('still redirects when forceMode names no known discipline', async () => {
    const { ctx } = getMockContext({ landingForm: 'classic' }, { forceMode: 'garbage' });

    const result = await landingGSSP(ctx);

    expect(getRedirect(result)?.destination).toBe('/classic-form?forceMode=garbage');
  });

  test('injects the stored preference into app state when it does not redirect', async () => {
    const { ctx } = getMockContext({ landingForm: 'classic', mode: 'EARTH_SCIENCE' });

    const result = await landingGSSP(ctx);

    expect(result).toHaveProperty('props.dehydratedAppState.landingForm', 'classic');
    expect(result).toHaveProperty('props.dehydratedState');
  });
});
