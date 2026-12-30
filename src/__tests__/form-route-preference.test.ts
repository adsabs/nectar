import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import * as Sentry from '@sentry/nextjs';
import { GetServerSidePropsContext } from 'next';

import { getServerSideProps as classicFormGSSP } from '../pages/classic-form';
import { getServerSideProps as paperFormGSSP } from '../pages/paper-form';
import { defaultClassicFormState } from '@/components/ClassicForm/ClassicForm';

const classicPostBody = { ...defaultClassicFormState, author: 'Smith, J' };

vi.mock('iron-session/next', () => ({
  withIronSessionSsr: (handler: unknown) => handler,
}));

vi.mock('@sentry/nextjs', async (orig) => {
  const actual = await orig<typeof import('@sentry/nextjs')>();
  return { ...actual, getIsolationScope: vi.fn() };
});

const getMockContext = (resolvedUrl: string, method = 'GET', body?: unknown) => {
  const headers: Record<string, unknown> = {};
  const ctx = {
    req: {
      session: { save: vi.fn(), destroy: vi.fn() },
      headers: { cookie: 'scix_landing_form=modern' },
      method,
      body,
    },
    res: {
      getHeader: (name: string) => headers[name.toLowerCase()],
      setHeader: (name: string, value: unknown) => {
        headers[name.toLowerCase()] = value;
      },
    },
    query: {},
    resolvedUrl,
  } as unknown as GetServerSidePropsContext;
  const getSetCookies = (): string[] => (headers['set-cookie'] as string[] | undefined) ?? [];
  return { ctx, getSetCookies };
};

const run = (gssp: typeof classicFormGSSP, ctx: GetServerSidePropsContext) =>
  (gssp as unknown as (c: GetServerSidePropsContext) => Promise<unknown>)(ctx);

describe('form route preference recording', () => {
  beforeEach(() => {
    vi.mocked(Sentry.getIsolationScope).mockReturnValue({ setTag: vi.fn() } as unknown as Sentry.Scope);
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  describe('/classic-form', () => {
    test('records classic over a different stored preference', async () => {
      const { ctx, getSetCookies } = getMockContext('/classic-form');

      const result = await run(classicFormGSSP, ctx);

      expect(getSetCookies()).toEqual([expect.stringMatching(/^scix_landing_form=classic;/)]);
      expect(result).toHaveProperty('props.dehydratedAppState.landingForm', 'classic');
    });

    test('writes a strict, http-only, year-long cookie', async () => {
      const { ctx, getSetCookies } = getMockContext('/classic-form');

      await run(classicFormGSSP, ctx);

      const [cookie] = getSetCookies();
      expect(cookie).toContain('SameSite=Strict');
      expect(cookie).toContain('HttpOnly');
      expect(cookie).toContain('Path=/');
      expect(cookie).toContain(`Max-Age=${60 * 60 * 24 * 365}`);
    });

    test('does not touch the session', async () => {
      const { ctx } = getMockContext('/classic-form');

      await run(classicFormGSSP, ctx);

      expect(ctx.req.session.save).not.toHaveBeenCalled();
    });

    test('records the preference on the no-JS POST submit', async () => {
      const { ctx, getSetCookies } = getMockContext('/classic-form', 'POST', classicPostBody);

      await run(classicFormGSSP, ctx);

      expect(getSetCookies()).toEqual([expect.stringMatching(/^scix_landing_form=classic;/)]);
    });

    test('still redirects the no-JS POST submit to /search', async () => {
      const { ctx } = getMockContext('/classic-form', 'POST', classicPostBody);

      const result = await run(classicFormGSSP, ctx);

      expect(result).toHaveProperty('redirect.destination');
      const { destination } = (result as { redirect: { destination: string } }).redirect;
      expect(destination).toMatch(/^\/search\?/);
      expect(destination).toContain('Smith');
    });
  });

  describe('/paper-form', () => {
    test('records paper over a different stored preference', async () => {
      const { ctx, getSetCookies } = getMockContext('/paper-form');

      const result = await run(paperFormGSSP, ctx);

      expect(getSetCookies()).toEqual([expect.stringMatching(/^scix_landing_form=paper;/)]);
      expect(result).toHaveProperty('props.dehydratedAppState.landingForm', 'paper');
    });
  });
});
