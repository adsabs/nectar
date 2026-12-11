import { IncomingHttpHeaders } from 'node:http';
import { IronSessionOptions } from 'iron-session';
import { SolrSort } from '@/api/models';

export const APP_DEFAULTS = {
  DETAILS_MAX_AUTHORS: 50,
  RESULTS_MAX_AUTHORS: 10,
  DEFAULT_AUTHORS_PER_RESULT: 4,
  MAX_AUTHORS_PER_RESULT_OPTION: 50, // Max value for authors-per-result preference (also used for legacy "all")
  RESULT_PER_PAGE: 10,
  PER_PAGE_OPTIONS: process.env.NODE_ENV === 'development' ? [1, 3, 10, 25, 50, 100, 500] : [10, 25, 50, 100, 500],
  SORT: ['score desc', 'date desc'] as SolrSort[],
  QUERY_SORT_POSTFIX: 'date desc' as SolrSort,
  EXPORT_PAGE_SIZE: 500,
  CITATION_HELPER_INPUT_SIZE: 100,
  AUTHOR_AFF_SEARCH_SIZE: 100,
  MIN_AUTHORCUTOFF: 1,
  MAX_AUTHORCUTOFF: 500,
  MIN_EXPORT_AUTHORS: 1,
  MAX_EXPORT_AUTHORS: 500,
  BIBTEX_DEFAULT_MAX_AUTHOR: 10,
  BIBTEX_ABS_DEFAULT_MAX_AUTHOR: 10,
  BIBTEX_DEFAULT_AUTHOR_CUTOFF: 10,
  RESULT_ITEM_PUB_CUTOFF: 50,
  EMPTY_QUERY: '*:*',
  API_TIMEOUT: parseInt(process.env.NEXT_PUBLIC_SEARCH_API_TIMEOUT_MS ?? '30000', 10),
  SSR_API_TIMEOUT: parseInt(process.env.NEXT_PUBLIC_SEARCH_SSR_API_TIMEOUT_MS ?? '30000', 10),
  SLOW_SEARCH_THRESHOLD: parseInt(process.env.NEXT_PUBLIC_SLOW_SEARCH_THRESHOLD_MS ?? '15000', 10),
  PREFERRED_SEARCH_SORT: 'score',
  PREFERRED_LIB_SORT: 'time',
} as const;

export const VIRTUALIZE_ABOVE_ROWS = 100;

export const GOOGLE_RECAPTCHA_KEY = '6Lex_aQUAAAAAMwJFbdGFeigshN7mRQdbXoGQ7-N';

export const HL_MAX_ANALYZED_CHARS = parseInt(process.env.NEXT_PUBLIC_SOLR_HL_MAX_ANALYZED_CHARS ?? '1000000', 10);
export const SOLR_FACET_LIMIT = parseInt(process.env.NEXT_PUBLIC_SOLR_FACET_LIMIT ?? '2000', 10);
export const VIS_RESULTS_GRAPH_ROWS = parseInt(process.env.NEXT_PUBLIC_VIS_RESULTS_GRAPH_ROWS ?? '1500', 10);

export const sessionConfig: IronSessionOptions = {
  password: process.env.COOKIE_SECRET,
  cookieName: process.env.SCIX_SESSION_COOKIE_NAME,
  // secure: true should be used in production () but can't be used in development (HTTP)
  cookieOptions: {
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'strict',
  },
};

// Route prefixes that require authentication
export const PROTECTED_ROUTES = ['/user/libraries', '/user/settings'];

// Route prefixes that are not accessible when authenticated
export const AUTH_EXCEPTIONS = ['/user/account'];

const search = new URLSearchParams({
  client_id: process.env.NEXT_PUBLIC_ORCID_CLIENT_ID,
  response_type: 'code',
  access_type: 'offline',
  scope: '/orcid-profile/read-limited /orcid-works/create /orcid-works/update',
  redirect_uri: process.env.NEXT_PUBLIC_ORCID_REDIRECT_URI,
});
export const ORCID_LOGIN_URL = `${process.env.NEXT_PUBLIC_ORCID_API_URL}/oauth/authorize?${search.toString()}`;

export const ORCID_ADS_SOURCE_NAME = 'Astrophysics Data System';
export const ORCID_ADS_SOURCE_NAME_SHORT = 'ADS';
// Sliding-window inactivity timeout for ORCiD mode, in ms.
export const ORCID_MODE_TIMEOUT = 5 * 60 * 1000;
export const BRAND_NAME_FULL = 'Science Explorer';
export const BRAND_NAME_SHORT = 'SciX';
export const ORCID_BULK_DELETE_CHUNK_SIZE = 4;
export const ORCID_BULK_DELETE_DELAY = 1000;
export const SCIX_CANONICAL_BASE_URL = 'https://scixplorer.org';
export const ADS_CANONICAL_BASE_URL = 'https://ui.adsabs.harvard.edu';

export const EXTERNAL_URLS = {
  USGS_PLANETARY_FEATURES: 'https://planetarynames.wr.usgs.gov/Feature/' as const,
  NASA_HOME_PAGE: 'https://www.nasa.gov/' as const,
  SMITHSONIAN_HOME_PAGE: 'https://www.si.edu/' as const,
  CFA_HOME_PAGE: 'https://www.cfa.harvard.edu/' as const,
  NASA_SDE_HOME_PAGE: 'https://sciencediscoveryengine.nasa.gov/app/nasa-sba-smd/#/home',
  TWITTER_SCIX: 'https://twitter.com/scixcommunity' as const,
  CFA_SAO_HOME_PAGE: 'https://www.cfa.harvard.edu/sao' as const,
  UAT: 'http://astrothesaurus.org',
  ORCID: 'https://orcid.org',
  DOI_ORIGIN: 'https://doi.org',
  ARXIV_ORIGIN: 'https://arxiv.org',
};

export const TRACING_HEADERS = ['X-Original-Uri', 'X-Original-Forwarded-For', 'X-Forwarded-For', 'X-Amzn-Trace-Id'];

/**
 * Extracts tracing headers from Node.js IncomingHttpHeaders.
 *
 * IncomingMessage lowercases all header keys, but downstream services
 * expect the canonical casing. This function matches case-insensitively
 * and returns headers with the original TRACING_HEADERS key casing.
 */
export const pickTracingHeaders = (headers: IncomingHttpHeaders): Record<string, string> => {
  return TRACING_HEADERS.reduce<Record<string, string>>((acc, key) => {
    const value = headers[key.toLowerCase()];
    if (typeof value === 'string') {
      acc[key] = value;
    }
    return acc;
  }, {});
};
