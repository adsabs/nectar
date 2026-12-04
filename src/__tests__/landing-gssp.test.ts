import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import * as Sentry from '@sentry/nextjs';
import { GetServerSidePropsContext } from 'next';
import { IronSession } from 'iron-session';
import { ParsedUrlQuery } from 'querystring';

import { landingGSSP } from '@/ssr-utils';

vi.mock('iron-session/next', () => ({
  withIronSessionSsr: (handler: unknown) => handler,
}));

vi.mock('@sentry/nextjs', async (orig) => {
  const actual = await orig<typeof import('@sentry/nextjs')>();
  return { ...actual, getIsolationScope: vi.fn() };
});

const getMockContext = (sessionData: Partial<IronSession>, query: ParsedUrlQuery = {}, resolvedUrl = '/') => {
  const save = vi.fn().mockResolvedValue(undefined);
  const ctx = {
    req: {
      session: { ...sessionData, save, destroy: vi.fn().mockResolvedValue(undefined) },
      headers: {},
    },
    res: { setHeader: vi.fn() },
    query,
    resolvedUrl,
  } as unknown as GetServerSidePropsContext;
  return { ctx, save };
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

  test('redirects to the classic form when the session prefers classic', async () => {
    const { ctx } = getMockContext({ landingForm: 'classic' });

    const result = await landingGSSP(ctx);

    expect(getRedirect(result)).toEqual({ destination: '/classic-form', permanent: false });
  });

  test('redirects to the paper form when the session prefers paper', async () => {
    const { ctx } = getMockContext({ landingForm: 'paper' });

    const result = await landingGSSP(ctx);

    expect(getRedirect(result)).toEqual({ destination: '/paper-form', permanent: false });
  });

  test('does not redirect when the session carries no preference', async () => {
    const { ctx } = getMockContext({});

    const result = await landingGSSP(ctx);

    expect(getRedirect(result)).toBeNull();
  });

  test('does not redirect when the session prefers modern', async () => {
    const { ctx } = getMockContext({ landingForm: 'modern' });

    const result = await landingGSSP(ctx);

    expect(getRedirect(result)).toBeNull();
  });

  test('ignores an unrecognised stored preference instead of redirecting', async () => {
    const { ctx } = getMockContext({ landingForm: 'not-a-form' } as unknown as Partial<IronSession>);

    const result = await landingGSSP(ctx);

    expect(getRedirect(result)).toBeNull();
  });

  test('carries the remaining query params onto the redirect target', async () => {
    const { ctx } = getMockContext({ landingForm: 'classic' }, { notify: 'account-login-success' });

    const result = await landingGSSP(ctx);

    expect(getRedirect(result)?.destination).toBe('/classic-form?notify=account-login-success');
  });

  test('suppresses the redirect for the explicit modern marker', async () => {
    const { ctx } = getMockContext({ landingForm: 'classic' }, { form: 'modern' });

    const result = await landingGSSP(ctx);

    expect(getRedirect(result)).toBeNull();
  });

  test('records modern in the session when the modern marker is present', async () => {
    const { ctx, save } = getMockContext({ landingForm: 'classic' }, { form: 'modern' });

    await landingGSSP(ctx);

    expect(ctx.req.session.landingForm).toBe('modern');
    expect(save).toHaveBeenCalled();
  });

  test('does not rewrite the session when the modern marker is absent', async () => {
    const { ctx, save } = getMockContext({ landingForm: 'classic' });

    await landingGSSP(ctx);

    expect(ctx.req.session.landingForm).toBe('classic');
    expect(save).not.toHaveBeenCalled();
  });

  test('does not re-save when the modern marker matches the stored preference', async () => {
    const { ctx, save } = getMockContext({ landingForm: 'modern' }, { form: 'modern' });

    await landingGSSP(ctx);

    expect(ctx.req.session.landingForm).toBe('modern');
    expect(save).not.toHaveBeenCalled();
  });

  test('carries repeated query params onto the redirect target', async () => {
    const { ctx } = getMockContext({ landingForm: 'classic' }, { fq: ['a', 'b'] });

    const result = await landingGSSP(ctx);

    expect(getRedirect(result)?.destination).toBe('/classic-form?fq=a&fq=b');
  });

  test('suppresses the redirect for the home-suppress marker', async () => {
    const { ctx } = getMockContext({ landingForm: 'classic' }, { home: '1' });

    const result = await landingGSSP(ctx);

    expect(getRedirect(result)).toBeNull();
  });

  test('does not record a preference for the home-suppress marker', async () => {
    const { ctx, save } = getMockContext({ landingForm: 'classic' }, { home: '1' });

    await landingGSSP(ctx);

    expect(ctx.req.session.landingForm).toBe('classic');
    expect(save).not.toHaveBeenCalled();
  });

  test('suppresses the redirect for the ADS entry point', async () => {
    const { ctx } = getMockContext({ landingForm: 'classic' }, { fromADS: 'true' });

    const result = await landingGSSP(ctx);

    expect(getRedirect(result)).toBeNull();
  });

  test('suppresses the redirect for a discipline forceMode entry', async () => {
    const { ctx } = getMockContext({ landingForm: 'classic' }, { forceMode: 'earth' });

    const result = await landingGSSP(ctx);

    expect(getRedirect(result)).toBeNull();
  });

  test('still redirects when forceMode names no known discipline', async () => {
    const { ctx } = getMockContext({ landingForm: 'classic' }, { forceMode: 'garbage' });

    const result = await landingGSSP(ctx);

    expect(getRedirect(result)?.destination).toBe('/classic-form?forceMode=garbage');
  });

  test('does not record a preference for a discipline forceMode entry', async () => {
    const { ctx, save } = getMockContext({ landingForm: 'classic' }, { forceMode: 'earth' });

    await landingGSSP(ctx);

    expect(ctx.req.session.landingForm).toBe('classic');
    expect(save).not.toHaveBeenCalled();
  });

  test('still injects session-derived app state when it does not redirect', async () => {
    const { ctx } = getMockContext({ landingForm: 'modern' });

    const result = await landingGSSP(ctx);

    expect(result).toHaveProperty('props.dehydratedAppState');
    expect(result).toHaveProperty('props.dehydratedState');
  });
});
