import type { ServerResponse } from 'http';
import { LANDING_FORM_KEYS, LandingFormKey } from '@/lib/landing-form-key';

export const LANDING_FORM_COOKIE_NAME = 'scix_landing_form';
const MAX_AGE = 60 * 60 * 24 * 365;
const COOKIE_RE = new RegExp(`(?:^|; )${LANDING_FORM_COOKIE_NAME}=([^;]*)`);

const isLandingFormKey = (value: string): value is LandingFormKey =>
  (LANDING_FORM_KEYS as readonly string[]).includes(value);

export const readLandingFormCookie = (cookieHeader?: string): LandingFormKey | undefined => {
  const value = cookieHeader?.match(COOKIE_RE)?.[1];
  return value && isLandingFormKey(value) ? value : undefined;
};

const toHeaderList = (header: ReturnType<ServerResponse['getHeader']>): string[] => {
  if (header === undefined) {
    return [];
  }
  return Array.isArray(header) ? header : [String(header)];
};

export const writeLandingFormCookie = (res: ServerResponse, form: LandingFormKey): void => {
  const secure = process.env.NODE_ENV === 'production' ? '; Secure' : '';
  const cookie = `${LANDING_FORM_COOKIE_NAME}=${form}; Max-Age=${MAX_AGE}; Path=/; HttpOnly; SameSite=Strict${secure}`;
  res.setHeader('Set-Cookie', [...toHeaderList(res.getHeader('Set-Cookie')), cookie]);
};
