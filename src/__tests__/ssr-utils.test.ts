import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import * as Sentry from '@sentry/nextjs';
import { GetServerSidePropsContext } from 'next';
import { IronSession } from 'iron-session';
import { ParsedUrlQuery } from 'querystring';

import { AppMode } from '@/types';
import { updateUserStateSSR } from '@/ssr-utils';
import { AppState } from '@/store/types';

vi.mock('@sentry/nextjs', async (orig) => {
  const actual = await orig<typeof import('@sentry/nextjs')>();
  return { ...actual, getIsolationScope: vi.fn() };
});

const logDebug = vi.hoisted(() => vi.fn());

vi.mock('@/logger', () => {
  const child = () => ({
    child,
    trace: vi.fn(),
    debug: logDebug,
    info: vi.fn(),
    warn: vi.fn(),
    error: vi.fn(),
    fatal: vi.fn(),
  });
  return { logger: child(), edgeLogger: child(), REDACTED_LOG_PATHS: [] };
});

type SSRPropsWithState = {
  dehydratedAppState?: Partial<AppState>;
} & Record<string, unknown>;

const getMockContext = (
  sessionData: Partial<IronSession>,
  query: ParsedUrlQuery = {},
  resolvedUrl = '/search',
  referer?: string,
  cookie?: string,
) =>
  ({
    req: {
      session: {
        ...sessionData,
        save: vi.fn().mockResolvedValue(undefined),
        destroy: vi.fn().mockResolvedValue(undefined),
      },
      headers: { referer, cookie },
    },
    query,
    resolvedUrl,
  } as unknown as GetServerSidePropsContext);

describe('updateUserStateSSR', () => {
  beforeEach(() => {
    vi.mocked(Sentry.getIsolationScope).mockReturnValue({ setTag: vi.fn() } as unknown as Sentry.Scope);
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  test('should set mode for legacy referrer with no persisted state', async () => {
    // Mode is now set by middleware writing the scix_prefs cookie before redirect.
    // updateUserStateSSR no longer reads the referer header to infer mode.
    const context = getMockContext({}, {}, '/search', 'https://ui.adsabs.harvard.edu/search');
    const result = await updateUserStateSSR(context, { props: {} });

    if (!('props' in result)) {
      throw new Error('Expected props in result');
    }
    const props = result.props as SSRPropsWithState;
    expect(props.dehydratedAppState).not.toHaveProperty('mode');
  });

  test('should surface the landing-form cookie to the client', async () => {
    const context = getMockContext({}, {}, '/search', undefined, 'scix_landing_form=classic');
    const result = await updateUserStateSSR(context, { props: {} });

    if (!('props' in result)) {
      throw new Error('Expected props in result');
    }
    const props = result.props as SSRPropsWithState;
    expect(props.dehydratedAppState).toEqual(expect.objectContaining({ landingForm: 'classic' }));
  });

  test('should omit the landing form when no preference is stored', async () => {
    const context = getMockContext({});
    const result = await updateUserStateSSR(context, { props: {} });

    if (!('props' in result)) {
      throw new Error('Expected props in result');
    }
    const props = result.props as SSRPropsWithState;
    expect(props.dehydratedAppState).not.toHaveProperty('landingForm');
  });

  test('should respect persisted state even with legacy referrer', async () => {
    // Cookie-based mode takes precedence; referer header is ignored.
    const prefs = { mode: 'EARTH_SCIENCE' };
    const cookie = `scix_prefs=${encodeURIComponent(JSON.stringify(prefs))}`;
    const context = getMockContext({}, {}, '/search', 'https://ui.adsabs.harvard.edu/search', cookie);
    const result = await updateUserStateSSR(context, { props: {} });

    if (!('props' in result)) {
      throw new Error('Expected props in result');
    }
    const resultProps = result.props as SSRPropsWithState;
    expect(resultProps.dehydratedAppState).toEqual(
      expect.objectContaining({
        mode: AppMode.EARTH_SCIENCE,
      }),
    );
  });

  test('should not add mode without legacy referrer or URL param', async () => {
    const context = getMockContext({});
    const initialAppState = {
      user: { email: 'test@example.com' },
    };
    const inputProps = {
      props: {
        dehydratedAppState: { ...initialAppState } as unknown as Partial<AppState>,
      },
    };
    const result = await updateUserStateSSR(context, inputProps as never);
    if (!('props' in result)) {
      throw new Error('Expected props in result');
    }
    const resultProps = result.props as SSRPropsWithState;
    expect(resultProps.dehydratedAppState).not.toHaveProperty('mode');
    expect(resultProps.dehydratedAppState?.user).toEqual({});
  });

  test('should prioritize URL param over legacy referrer mode', async () => {
    const context = getMockContext({}, { d: 'heliophysics' }, '/search', 'https://ui.adsabs.harvard.edu/search');
    const result = await updateUserStateSSR(context, { props: {} });

    if (!('props' in result)) {
      throw new Error('Expected props in result');
    }
    const props = result.props as SSRPropsWithState;
    expect(props.dehydratedAppState).toEqual(
      expect.objectContaining({
        mode: AppMode.HELIOPHYSICS,
      }),
    );
  });

  test('should apply d param when on /search page', async () => {
    const context = getMockContext({}, { d: 'heliophysics' }, '/search');
    const result = await updateUserStateSSR(context, { props: {} });

    if (!('props' in result)) {
      throw new Error('Expected props in result');
    }
    const props = result.props as SSRPropsWithState;
    expect(props.dehydratedAppState).toEqual(
      expect.objectContaining({
        mode: AppMode.HELIOPHYSICS,
      }),
    );
  });

  test('should ignore d param when NOT on /search page', async () => {
    const context = getMockContext({}, { d: 'heliophysics' }, '/abs/2026Icar..44416827M/abstract?d=heliophysics');
    const result = await updateUserStateSSR(context, { props: {} });

    if (!('props' in result)) {
      throw new Error('Expected props in result');
    }
    const props = result.props as SSRPropsWithState;
    expect(props.dehydratedAppState).not.toHaveProperty('mode');
  });

  test('should ignore d param on other pages even with query params', async () => {
    const context = getMockContext(
      {},
      { d: 'planetary', some: 'other' },
      '/abs/2026Icar..44416827M/abstract?d=planetary&some=other',
    );
    const result = await updateUserStateSSR(context, { props: {} });

    if (!('props' in result)) {
      throw new Error('Expected props in result');
    }
    const props = result.props as SSRPropsWithState;
    expect(props.dehydratedAppState).not.toHaveProperty('mode');
  });

  test('should handle invalid d param on /search page', async () => {
    const context = getMockContext({}, { d: 'invalid-discipline' }, '/search');
    const result = await updateUserStateSSR(context, { props: {} });

    if (!('props' in result)) {
      throw new Error('Expected props in result');
    }
    const props = result.props as SSRPropsWithState;
    expect(props.dehydratedAppState).not.toHaveProperty('mode');
  });

  describe('bot sessions', () => {
    const BOT_TOKEN = {
      access_token: 'shared-elevated-bot-token',
      expires_at: `${Math.floor(Date.now() / 1000) + 3600}`,
      username: 'anonymous',
      anonymous: true,
    };

    const propsFor = async (sessionData: Record<string, unknown>) => {
      const result = await updateUserStateSSR(getMockContext(sessionData as never), { props: {} });
      if (!('props' in result)) {
        throw new Error('Expected props in result');
      }
      return result.props as SSRPropsWithState;
    };

    test('does not serialize a bot token into the document', async () => {
      const props = await propsFor({ token: BOT_TOKEN, bot: true, isAuthenticated: false });

      expect(JSON.stringify(props)).not.toContain('shared-elevated-bot-token');
      expect(props.dehydratedAppState?.user).toEqual({});
    });

    test('still serializes a normal anonymous token', async () => {
      const props = await propsFor({ token: BOT_TOKEN, bot: false, isAuthenticated: false });

      expect(JSON.stringify(props)).toContain('shared-elevated-bot-token');
    });

    test.each([
      ['a bot session', true],
      ['an ordinary session', false],
    ])('does not log the access token for %s', async (_name, bot) => {
      logDebug.mockClear();

      await propsFor({ token: BOT_TOKEN, bot, isAuthenticated: false });

      expect(logDebug).toHaveBeenCalled();
      expect(JSON.stringify(logDebug.mock.calls)).not.toContain('shared-elevated-bot-token');
    });
  });

  describe('forceMode handling', () => {
    test('should apply forceMode on home page', async () => {
      const context = getMockContext({}, { forceMode: 'planetary' }, '/');
      const result = await updateUserStateSSR(context, { props: {} });

      if (!('props' in result)) {
        throw new Error('Expected props in result');
      }
      const props = result.props as SSRPropsWithState;
      expect(props.dehydratedAppState).toEqual(
        expect.objectContaining({
          mode: AppMode.PLANET_SCIENCE,
        }),
      );
    });

    test('should prioritize forceMode over d param on /search', async () => {
      const context = getMockContext({}, { forceMode: 'earth', d: 'heliophysics' }, '/search');
      const result = await updateUserStateSSR(context, { props: {} });

      if (!('props' in result)) {
        throw new Error('Expected props in result');
      }
      const props = result.props as SSRPropsWithState;
      expect(props.dehydratedAppState).toEqual(
        expect.objectContaining({
          mode: AppMode.EARTH_SCIENCE,
        }),
      );
    });

    test('should prioritize forceMode over legacy referrer', async () => {
      const context = getMockContext(
        {},
        { forceMode: 'biophysical' },
        '/search',
        'https://ui.adsabs.harvard.edu/search',
      );
      const result = await updateUserStateSSR(context, { props: {} });

      if (!('props' in result)) {
        throw new Error('Expected props in result');
      }
      const props = result.props as SSRPropsWithState;
      expect(props.dehydratedAppState).toEqual(
        expect.objectContaining({
          mode: AppMode.BIO_PHYSICAL,
        }),
      );
    });

    test('should handle invalid forceMode gracefully', async () => {
      const context = getMockContext({}, { forceMode: 'invalid' }, '/');
      const result = await updateUserStateSSR(context, { props: {} });

      if (!('props' in result)) {
        throw new Error('Expected props in result');
      }
      const props = result.props as SSRPropsWithState;
      expect(props.dehydratedAppState).not.toHaveProperty('mode');
    });
  });

  test('seeds mode from scix_prefs cookie when no URL param', async () => {
    const prefs = { mode: 'ASTROPHYSICS' };
    const cookie = `scix_prefs=${encodeURIComponent(JSON.stringify(prefs))}`;
    const context = getMockContext({}, {}, '/search', undefined, cookie);
    const result = await updateUserStateSSR(context, { props: {} });
    if (!('props' in result)) {
      throw new Error('Expected props');
    }
    const props = result.props as SSRPropsWithState;
    expect(props.dehydratedAppState).toEqual(expect.objectContaining({ mode: AppMode.ASTROPHYSICS }));
  });

  test('seeds searchMode from scix_prefs cookie', async () => {
    const prefs = { searchMode: 'ADS_COMPAT', mode: 'ASTROPHYSICS' };
    const cookie = `scix_prefs=${encodeURIComponent(JSON.stringify(prefs))}`;
    const context = getMockContext({}, {}, '/', undefined, cookie);
    const result = await updateUserStateSSR(context, { props: {} });
    if (!('props' in result)) {
      throw new Error('Expected props');
    }
    const props = result.props as SSRPropsWithState;
    expect(props.dehydratedAppState).toEqual(expect.objectContaining({ searchMode: 'ADS_COMPAT' }));
  });

  test('URL forceMode takes priority over prefs cookie mode', async () => {
    const prefs = { mode: 'ASTROPHYSICS' };
    const cookie = `scix_prefs=${encodeURIComponent(JSON.stringify(prefs))}`;
    const context = getMockContext({}, { forceMode: 'heliophysics' }, '/', undefined, cookie);
    const result = await updateUserStateSSR(context, { props: {} });
    if (!('props' in result)) {
      throw new Error('Expected props');
    }
    const props = result.props as SSRPropsWithState;
    expect(props.dehydratedAppState).toEqual(expect.objectContaining({ mode: AppMode.HELIOPHYSICS }));
  });

  test('legacy referrer no longer sets mode in GSSP (handled by middleware+cookie)', async () => {
    const context = getMockContext({}, {}, '/search', 'https://ui.adsabs.harvard.edu/search');
    const result = await updateUserStateSSR(context, { props: {} });
    if (!('props' in result)) {
      throw new Error('Expected props');
    }
    const props = result.props as SSRPropsWithState;
    expect(props.dehydratedAppState).not.toHaveProperty('mode');
  });

  test('rejects invalid mode value from prefs cookie', async () => {
    const prefs = { mode: 'GARBAGE_MODE' };
    const cookie = `scix_prefs=${encodeURIComponent(JSON.stringify(prefs))}`;
    const context = getMockContext({}, {}, '/search', undefined, cookie);
    const result = await updateUserStateSSR(context, { props: {} });
    if (!('props' in result)) {
      throw new Error('Expected props');
    }
    const props = result.props as SSRPropsWithState;
    expect(props.dehydratedAppState).not.toHaveProperty('mode');
  });

  test('rejects invalid searchMode value from prefs cookie', async () => {
    const prefs = { searchMode: 'INVALID_SEARCH_MODE' };
    const cookie = `scix_prefs=${encodeURIComponent(JSON.stringify(prefs))}`;
    const context = getMockContext({}, {}, '/', undefined, cookie);
    const result = await updateUserStateSSR(context, { props: {} });
    if (!('props' in result)) {
      throw new Error('Expected props');
    }
    const props = result.props as SSRPropsWithState;
    expect(props.dehydratedAppState).not.toHaveProperty('searchMode');
  });

  describe('fromADS param handling', () => {
    test('seeds ASTROPHYSICS from fromADS=true with no cookie', async () => {
      const context = getMockContext({}, { fromADS: 'true' }, '/');
      const result = await updateUserStateSSR(context, { props: {} });
      if (!('props' in result)) {
        throw new Error('Expected props');
      }
      const props = result.props as SSRPropsWithState;
      expect(props.dehydratedAppState).toEqual(expect.objectContaining({ mode: AppMode.ASTROPHYSICS }));
    });

    test('fromADS=true takes priority over a different prefs cookie mode', async () => {
      const prefs = { mode: 'HELIOPHYSICS' };
      const cookie = `scix_prefs=${encodeURIComponent(JSON.stringify(prefs))}`;
      const context = getMockContext({}, { fromADS: 'true' }, '/', undefined, cookie);
      const result = await updateUserStateSSR(context, { props: {} });
      if (!('props' in result)) {
        throw new Error('Expected props');
      }
      const props = result.props as SSRPropsWithState;
      expect(props.dehydratedAppState).toEqual(expect.objectContaining({ mode: AppMode.ASTROPHYSICS }));
    });

    test('forceMode still takes priority over fromADS', async () => {
      const context = getMockContext({}, { forceMode: 'heliophysics', fromADS: 'true' }, '/');
      const result = await updateUserStateSSR(context, { props: {} });
      if (!('props' in result)) {
        throw new Error('Expected props');
      }
      const props = result.props as SSRPropsWithState;
      expect(props.dehydratedAppState).toEqual(expect.objectContaining({ mode: AppMode.HELIOPHYSICS }));
    });

    test('an unmappable forceMode leaves fromADS in charge', async () => {
      const context = getMockContext({}, { forceMode: 'banana', fromADS: 'true' }, '/');
      const result = await updateUserStateSSR(context, { props: {} });
      if (!('props' in result)) {
        throw new Error('Expected props');
      }
      const props = result.props as SSRPropsWithState;
      expect(props.dehydratedAppState).toEqual(expect.objectContaining({ mode: AppMode.ASTROPHYSICS }));
    });

    test('fromADS=true does not enable ADS compatibility search mode', async () => {
      const context = getMockContext({}, { fromADS: 'true' }, '/');
      const result = await updateUserStateSSR(context, { props: {} });
      if (!('props' in result)) {
        throw new Error('Expected props');
      }
      const props = result.props as SSRPropsWithState;
      expect(props.dehydratedAppState).not.toHaveProperty('searchMode');
    });

    test('ignores fromADS outside the home page, keeping the persisted discipline', async () => {
      const prefs = { mode: 'HELIOPHYSICS' };
      const cookie = `scix_prefs=${encodeURIComponent(JSON.stringify(prefs))}`;
      const context = getMockContext({}, { fromADS: 'true' }, '/search', undefined, cookie);
      const result = await updateUserStateSSR(context, { props: {} });
      if (!('props' in result)) {
        throw new Error('Expected props');
      }
      const props = result.props as SSRPropsWithState;
      expect(props.dehydratedAppState).toEqual(expect.objectContaining({ mode: AppMode.HELIOPHYSICS }));
    });

    test('ignores a fromADS value that is not exactly true', async () => {
      const context = getMockContext({}, { fromADS: 'false' }, '/');
      const result = await updateUserStateSSR(context, { props: {} });
      if (!('props' in result)) {
        throw new Error('Expected props');
      }
      const props = result.props as SSRPropsWithState;
      expect(props.dehydratedAppState).not.toHaveProperty('mode');
    });
  });

  // composeNextGSSP and injectSessionGSSP both call this, so one test here
  // covers auth tagging for every SSR page.
  describe('sentry auth segmentation', () => {
    test.each([
      [true, 'authed'],
      [false, 'anon'],
    ])('tags the request scope for isAuthenticated=%o as %o', async (isAuthenticated, expected) => {
      const setTag = vi.fn();
      vi.mocked(Sentry.getIsolationScope).mockReturnValue({ setTag } as unknown as Sentry.Scope);

      await updateUserStateSSR(getMockContext({ isAuthenticated }), { props: {} });

      expect(setTag).toHaveBeenCalledWith('auth', expected);
    });
  });
});
