// This file configures the initialization of Sentry on the client.
// The config you add here will be used whenever a users loads a page in their browser.
// https://docs.sentry.io/platforms/javascript/guides/nextjs/

import * as Sentry from '@sentry/nextjs';

import { beforeSendApiSpan } from '@/lib/normalizeApiSpan';
import { readAuthTag, SENTRY_AUTH_TAG_NAME } from '@/lib/sentryAuthTag';
import { readSentryEnvironment } from '@/lib/sentryEnvironment';

Sentry.init({
  dsn: process.env.NEXT_PUBLIC_SENTRY_DSN,

  environment: readSentryEnvironment(),

  tunnel: '/api/monitor',
  sendDefaultPii: false,
  enableLogs: true,

  ignoreErrors: [
    /\b(?:_vwo_code|pintrk|googletag|fbq|ttq|twq|snaptr|_satellite)\b is not defined/,
    'NS_ERROR_NOT_INITIALIZED',
  ],

  denyUrls: [
    /^chrome(?:-extension)?:\/\//,
    /^moz-extension:\/\//,
    /^safari-(?:web-)?extension:\/\//,
    /\.translate\.goog/,
    /\/\/www\.gstatic\.com\/recaptcha\//,
    /\/\/www\.google\.com\/recaptcha\//,
    /\/\/www\.googletagmanager\.com\//,
  ],

  // Tag /v1/* API spans with normalized api.domain / api.endpoint for grouping.
  beforeSendSpan: beforeSendApiSpan,

  // Add app tag for dashboard filtering
  initialScope: {
    tags: {
      app: 'nectar',
      [SENTRY_AUTH_TAG_NAME]: readAuthTag(),
    },
  },

  // Adjust this value in production, or use tracesSampler for greater control
  tracesSampleRate: process.env.NODE_ENV === 'production' ? 0.1 : 1.0,

  // Setting this option to true will print useful information to the console while you're setting up Sentry.
  debug: process.env.NEXT_PUBLIC_SENTRY_DEBUG === 'true',

  replaysOnErrorSampleRate: 1.0,

  replaysSessionSampleRate: process.env.NODE_ENV === 'production' ? 0.01 : 1.0,

  // You can remove this option if you're not planning to use the Sentry Session Replay feature:
  integrations: [
    Sentry.replayIntegration({
      maskAllText: false,
      blockAllMedia: false,
      maskAllInputs: true,
      unmask: ['input[name=q]'],
    }),
    Sentry.browserTracingIntegration({
      enableInp: true,
    }),
    Sentry.feedbackIntegration({
      autoInject: false,
    }),
  ],
});
