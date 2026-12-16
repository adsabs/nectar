import { useQuery, UseQueryOptions } from '@tanstack/react-query';
import axios from 'axios';

// MCP OAuth sign-in (api-gateway MCP OAuth phase 3, card 3.4): the website draws the consent
// page and the error page; the gateway holds the sign-in request and receives Allow or Deny.

// The gateway is always on this site's own host under /v1: it sends the browser here from
// that host, and its session cookie is host-only. A relative path keeps dev on dev and prod
// on prod, whatever NEXT_PUBLIC_API_HOST_CLIENT says.
export const GATEWAY_BASE = '/v1';

// The page the gateway sends refused sign-ins to (gateway setting MCP_OAUTH_ERROR_PAGE_PATH)
export const OAUTH_ERROR_PAGE = '/user/account/oauth-error';

// The page the gateway sends app sign-ins to (gateway setting MCP_OAUTH_CONSENT_PATH)
export const OAUTH_CONSENT_PAGE = '/user/account/oauth-consent';

// The gateway's fixed error codes for the error page (api-gateway apigateway/cimd.py)
export type OAuthErrorCode =
  | 'invalid_client_id'
  | 'app_not_allowed'
  | 'try_again_later'
  | 'invalid_client_metadata'
  | 'invalid_redirect_uri'
  | 'invalid_request'
  | 'consent_expired';

// What GET /v1/oauth/consent/<id> returns for the signed-in user's own pending request
export interface IConsentDetails {
  // Our name for the app, from the gateway's allowlist, never the app's own claim
  app_name: string;
  app_domain: string;
  redirect_host: string;
  redirect_uri: string;
  // Scope names only; this page words them
  scopes: string[];
  email: string;
  // Bound to this request; posted back with Allow or Deny
  csrf_token: string;
}

// The details URL and the form's post target are the same path
export const consentUrl = (requestId: string) => `${GATEWAY_BASE}/oauth/consent/${encodeURIComponent(requestId)}`;

export const errorPageUrl = (code: OAuthErrorCode) => `${OAUTH_ERROR_PAGE}?error=${code}`;

// The website login, which returns to `path` (this site's own relative path) after sign-in
export const loginUrl = (path: string) => `/user/account/login?next=${encodeURIComponent(path)}`;

export const fetchConsentDetails = async (requestId: string): Promise<IConsentDetails> => {
  // The gateway knows the user by its session cookie, so the cookie must go with the call
  const { data } = await axios.get<IConsentDetails>(consentUrl(requestId), { withCredentials: true });
  return data;
};

export const useConsentDetails = (
  requestId: string | undefined,
  options?: UseQueryOptions<IConsentDetails, unknown, IConsentDetails, string[]>,
) =>
  useQuery(['oauth-consent', requestId], () => fetchConsentDetails(requestId), {
    enabled: typeof requestId === 'string' && requestId.length > 0,
    // A 404 is final (unknown, used, expired or another user's request): no retry
    retry: false,
    // The request is used once; a refetch after Allow or Deny would only give a 404
    refetchOnWindowFocus: false,
    // The page sends the user to the error page itself; no global error toast
    meta: { skipGlobalErrorHandler: true },
    ...options,
  });
