export const LANDING_FORM_KEYS = ['modern', 'classic', 'paper'] as const;

export type LandingFormKey = (typeof LANDING_FORM_KEYS)[number];

export const MODERN_FORM_MARKER_URL = '/?form=modern';

export const HOME_SUPPRESS_PARAM = 'home';

export const HOME_SUPPRESS_URL = '/?home=1';
