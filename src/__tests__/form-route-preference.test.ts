import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import * as Sentry from '@sentry/nextjs';
import { GetServerSidePropsContext } from 'next';
import { IronSession } from 'iron-session';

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

const getMockContext = (sessionData: Partial<IronSession>, method = 'GET', body?: unknown) => {
  const save = vi.fn().mockResolvedValue(undefined);
  const ctx = {
    req: {
      session: { ...sessionData, save, destroy: vi.fn().mockResolvedValue(undefined) },
      headers: {},
      method,
      body,
    },
    res: { setHeader: vi.fn() },
    query: {},
    resolvedUrl: '/classic-form',
  } as unknown as GetServerSidePropsContext;
  return { ctx, save };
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
    test('records classic in a session with no preference', async () => {
      const { ctx, save } = getMockContext({});

      await run(classicFormGSSP, ctx);

      expect(ctx.req.session.landingForm).toBe('classic');
      expect(save).toHaveBeenCalledTimes(1);
    });

    test('overwrites a different stored preference', async () => {
      const { ctx, save } = getMockContext({ landingForm: 'modern' });

      await run(classicFormGSSP, ctx);

      expect(ctx.req.session.landingForm).toBe('classic');
      expect(save).toHaveBeenCalledTimes(1);
    });

    test('does not re-save when classic is already stored', async () => {
      const { ctx, save } = getMockContext({ landingForm: 'classic' });

      await run(classicFormGSSP, ctx);

      expect(ctx.req.session.landingForm).toBe('classic');
      expect(save).not.toHaveBeenCalled();
    });

    test('records the preference on the no-JS POST submit', async () => {
      const { ctx, save } = getMockContext({}, 'POST', classicPostBody);

      await run(classicFormGSSP, ctx);

      expect(ctx.req.session.landingForm).toBe('classic');
      expect(save).toHaveBeenCalledTimes(1);
    });

    test('still redirects the no-JS POST submit to /search', async () => {
      const { ctx } = getMockContext({}, 'POST', classicPostBody);

      const result = await run(classicFormGSSP, ctx);

      expect(result).toHaveProperty('redirect.destination');
      const { destination } = (result as { redirect: { destination: string } }).redirect;
      expect(destination).toMatch(/^\/search\?/);
      expect(destination).toContain('Smith');
    });
  });

  describe('/paper-form', () => {
    test('records paper in a session with no preference', async () => {
      const { ctx, save } = getMockContext({});

      await run(paperFormGSSP, ctx);

      expect(ctx.req.session.landingForm).toBe('paper');
      expect(save).toHaveBeenCalledTimes(1);
    });

    test('overwrites a different stored preference', async () => {
      const { ctx, save } = getMockContext({ landingForm: 'classic' });

      await run(paperFormGSSP, ctx);

      expect(ctx.req.session.landingForm).toBe('paper');
      expect(save).toHaveBeenCalledTimes(1);
    });

    test('does not re-save when paper is already stored', async () => {
      const { ctx, save } = getMockContext({ landingForm: 'paper' });

      await run(paperFormGSSP, ctx);

      expect(ctx.req.session.landingForm).toBe('paper');
      expect(save).not.toHaveBeenCalled();
    });
  });
});
