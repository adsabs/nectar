import { AppState } from '@/store';
import { withIronSessionSsr } from 'iron-session/next';
import { sessionConfig } from '@/config';
import { GetServerSidePropsContext, GetServerSidePropsResult } from 'next';
import api from '@/api/api';
import { dehydrate, hydrate, QueryClient } from '@tanstack/react-query';
import { getNotification, NotificationId } from '@/store/slices';
import { logger } from '@/logger';
import { AppMode } from '@/types';
import { mapDisciplineParamToAppMode } from '@/utils/appMode';
import { parseAPIError } from '@/utils/common/parseAPIError';
import { isUserData } from '@/auth-utils';
import { readPrefsCookie } from '@/utils/common/prefs-cookie';
import { SearchMode } from '@/utils/common/searchMode';
import { getIsolationScope } from '@sentry/nextjs';
import { authTagForSession, SENTRY_AUTH_TAG_NAME } from '@/lib/sentryAuthTag';
import { ErrorSource, handleError } from '@/lib/errorHandler';
import { HOME_SUPPRESS_PARAM, LandingFormKey } from '@/lib/landing-form-key';
import { readLandingFormCookie, writeLandingFormCookie } from '@/utils/common/landing-form-cookie';

const log = logger.child({}, { msgPrefix: '[ssr-inject] ' });

const VALID_APP_MODES = new Set(Object.values(AppMode));
const VALID_SEARCH_MODES = new Set(Object.values(SearchMode));

// Every SSR page funnels through here, so it is the one server-side choke
// point that sees the session on every render.
export const updateUserStateSSR: IncomingGSSP = async (ctx, prevResult) => {
  getIsolationScope().setTag(SENTRY_AUTH_TAG_NAME, authTagForSession(ctx.req.session.isAuthenticated));

  const userData = ctx.req.session.token;
  const incomingState = (prevResult?.props?.dehydratedAppState ?? {}) as AppState;

  const url = new URL(ctx.resolvedUrl, 'http://localhost');
  const pathname = url.pathname;

  // forceMode query param — highest precedence (discipline routes)
  const forceMode = mapDisciplineParamToAppMode(ctx.query?.forceMode);

  // URL discipline param (d) only applies on /search
  const urlMode = pathname === '/search' ? mapDisciplineParamToAppMode(ctx.query?.d) : null;

  const fromADSParam = ctx.query?.fromADS;
  const fromADS = pathname === '/' && (Array.isArray(fromADSParam) ? fromADSParam[0] : fromADSParam) === 'true';

  // Prefs cookie — persisted user preference (written by middleware on first ADS visit)
  const prefs = readPrefsCookie(ctx.req.headers.cookie);
  const cookieMode = prefs.mode && VALID_APP_MODES.has(prefs.mode as AppMode) ? (prefs.mode as AppMode) : undefined;
  // Priority: URL forceMode > URL d param > fromADS (home page only) > prefs cookie
  const resolvedMode = forceMode ?? urlMode ?? (fromADS ? AppMode.ASTROPHYSICS : undefined) ?? cookieMode;

  // ADS_COMPAT is only meaningful in the ASTROPHYSICS discipline context.
  // If the resolved mode is anything else, suppress the cookie search mode so
  // the ADS filters are not applied on non-astrophysics pages.
  const cookieSearchMode =
    prefs.searchMode && VALID_SEARCH_MODES.has(prefs.searchMode as SearchMode) && resolvedMode === AppMode.ASTROPHYSICS
      ? prefs.searchMode
      : undefined;

  log.debug({
    msg: 'Injecting session data into client props',
    isValidUserData: isUserData(userData),
    isBotSession: ctx.req.session.bot === true,
    username: userData?.username,
    anonymous: userData?.anonymous,
    resolvedMode,
    cookieMode,
  });

  const clientUserData = ctx.req.session.bot ? undefined : userData;
  const landingForm = syncLandingForm(ctx, pathname);

  const qc = new QueryClient();
  if (prevResult?.props?.dehydratedState) {
    hydrate(qc, prevResult.props.dehydratedState);
  }
  qc.setQueryData(['user'], clientUserData);

  return Promise.resolve({
    props: {
      dehydratedAppState: {
        ...incomingState,
        user: isUserData(clientUserData) ? clientUserData : {},
        notification: getNotification(ctx.query?.notify as NotificationId),
        ...(resolvedMode && { mode: resolvedMode }),
        ...(cookieSearchMode && { searchMode: cookieSearchMode }),
        ...(landingForm && { landingForm }),
      } as AppState,
      dehydratedState: dehydrate(qc),
    },
  });
};

export const injectSessionGSSP = withIronSessionSsr((ctx) => updateUserStateSSR(ctx, { props: {} }), sessionConfig);

const LANDING_FORM_REDIRECT_PATH: Record<'classic' | 'paper', string> = {
  classic: '/classic-form',
  paper: '/paper-form',
};

const isModernMarker = (query: GetServerSidePropsContext['query']): boolean => {
  const value = query?.form;
  return (Array.isArray(value) ? value[0] : value) === 'modern';
};

const LANDING_FORM_ROUTES: Record<string, LandingFormKey> = {
  '/classic-form': 'classic',
  '/paper-form': 'paper',
};

const getSelectedLandingForm = (
  pathname: string,
  query: GetServerSidePropsContext['query'],
): LandingFormKey | undefined => {
  if (pathname === '/' && isModernMarker(query)) {
    return 'modern';
  }
  return LANDING_FORM_ROUTES[pathname];
};

const syncLandingForm = (ctx: GetServerSidePropsContext, pathname: string): LandingFormKey | undefined => {
  const selected = getSelectedLandingForm(pathname, ctx.query);
  if (selected) {
    writeLandingFormCookie(ctx.res, selected);
    return selected;
  }
  return readLandingFormCookie(ctx.req.headers.cookie);
};

const isFromADSEntry = (query: GetServerSidePropsContext['query']): boolean => {
  const value = query?.fromADS;
  return (Array.isArray(value) ? value[0] : value) === 'true';
};

const isHomeSuppressEntry = (query: GetServerSidePropsContext['query']): boolean => {
  const value = query?.[HOME_SUPPRESS_PARAM];
  return (Array.isArray(value) ? value[0] : value) === '1';
};

const isForceModeDisciplineEntry = (query: GetServerSidePropsContext['query']): boolean => {
  return mapDisciplineParamToAppMode(query?.forceMode) !== null;
};

const buildRedirectQueryString = (query: GetServerSidePropsContext['query']): string => {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(query)) {
    if (Array.isArray(value)) {
      value.forEach((entry) => params.append(key, entry));
    } else if (value !== undefined) {
      params.append(key, value);
    }
  }
  return params.toString();
};

const isAstrophysicsPreferred = (cookieHeader?: string): boolean =>
  readPrefsCookie(cookieHeader).mode === AppMode.ASTROPHYSICS;

const landingFormHandler: IncomingGSSP = async (ctx, prevResult) => {
  const preference = readLandingFormCookie(ctx.req.headers.cookie);
  if (
    !isModernMarker(ctx.query) &&
    isAstrophysicsPreferred(ctx.req.headers.cookie) &&
    !isFromADSEntry(ctx.query) &&
    !isHomeSuppressEntry(ctx.query) &&
    !isForceModeDisciplineEntry(ctx.query) &&
    (preference === 'classic' || preference === 'paper')
  ) {
    const queryString = buildRedirectQueryString(ctx.query);
    const destination = queryString
      ? `${LANDING_FORM_REDIRECT_PATH[preference]}?${queryString}`
      : LANDING_FORM_REDIRECT_PATH[preference];
    return { redirect: { destination, permanent: false } };
  }

  return updateUserStateSSR(ctx, prevResult);
};

export const landingGSSP = withIronSessionSsr((ctx) => landingFormHandler(ctx, { props: {} }), sessionConfig);

type IncomingGSSP = (
  ctx: GetServerSidePropsContext,
  props: {
    props: { dehydratedAppState?: AppState } & Record<string, unknown>;
    [key: string]: unknown;
  },
) => Promise<GetServerSidePropsResult<Record<string, unknown>>>;

export const composeNextGSSP = (...fns: IncomingGSSP[]) =>
  withIronSessionSsr(
    async (ctx: GetServerSidePropsContext): Promise<GetServerSidePropsResult<Record<string, unknown>>> => {
      // dehydratedState carries the session token, so never shared-cache this
      ctx.res.setHeader('Cache-Control', 'private, no-store');
      if (!fns.includes(updateUserStateSSR)) {
        fns.push(updateUserStateSSR);
      }
      api.setUserData(ctx.req.session.token);
      let ssrProps = { props: {} };
      for (const fn of fns) {
        let result;
        let props = {};
        try {
          result = await fn(ctx, ssrProps);
        } catch (error) {
          handleError(error, {
            source: ErrorSource.SERVER,
            context: { route: ctx.resolvedUrl.split('?')[0] },
            tags: { stage: 'gssp-compose' },
          });
          props = { pageError: parseAPIError(error) };
        }
        if (result && 'props' in result) {
          if (result.props instanceof Promise) {
            result.props = await result.props;
          }
          props = { ...props, ...ssrProps.props, ...result.props };
        }
        ssrProps = { ...ssrProps, ...result, props };
      }
      return ssrProps;
    },
    sessionConfig,
  );
