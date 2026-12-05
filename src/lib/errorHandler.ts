/**
 * Global Error Handler
 *
 * Provides a unified error handling system that:
 * - Formats errors into a standard format
 * - Logs errors using Pino logger
 * - Reports errors to Sentry with appropriate context
 * - Supports different error sources and severity levels
 */

import { logger } from '@/logger';
import * as Sentry from '@sentry/nextjs';
import axios from 'axios';
import { classifyError } from '@/lib/errors/classify';
import type { ErrorKind } from '@/lib/errors/types';
import { parseAPIError } from '@/utils/common/parseAPIError';

/**
 * Error severity levels aligned with Sentry's levels
 */
export enum ErrorSeverity {
  DEBUG = 'debug',
  INFO = 'info',
  WARNING = 'warning',
  ERROR = 'error',
  FATAL = 'fatal',
}

/**
 * Error source indicates where the error originated
 */
export enum ErrorSource {
  WINDOW = 'window',
  PROMISE = 'unhandled-promise',
  REACT_QUERY = 'react-query',
  ERROR_BOUNDARY = 'error-boundary',
  API = 'api',
  MANUAL = 'manual',
  MIDDLEWARE = 'middleware',
  SERVER = 'server',
}

/**
 * Standard error format that all errors are normalized to
 */
export interface StandardError {
  /** Error message (user-friendly when possible) */
  message: string;
  /** Error name/type */
  name: string;
  /** Stack trace */
  stack?: string;
  /** Original error object */
  originalError: unknown;
  /** Source of the error */
  source: ErrorSource;
  /** Severity level */
  severity: ErrorSeverity;
  /** Additional context */
  context?: Record<string, unknown>;
  /** Timestamp when error was captured */
  timestamp: number;
  /** HTTP status code if applicable */
  statusCode?: number;
  /** URL or endpoint where error occurred */
  url?: string;
  kind: ErrorKind;
}

/**
 * Options for the global error handler
 */
export interface ErrorHandlerOptions {
  /** Error source */
  source?: ErrorSource;
  /** Severity level (defaults to ERROR) */
  severity?: ErrorSeverity;
  /** Additional context to attach to the error */
  context?: Record<string, unknown>;
  /** Whether to skip logging (default: false) */
  skipLogging?: boolean;
  /** Whether to skip Sentry reporting (default: false) */
  skipSentry?: boolean;
  /** Custom tags for Sentry */
  tags?: Record<string, string | number | boolean>;
  /** Custom fingerprint for Sentry grouping */
  fingerprint?: string[];
  /** User information to attach */
  user?: Sentry.User;
}

/**
 * Normalizes any error type into a StandardError format
 */
export function normalizeError(error: unknown, options: ErrorHandlerOptions = {}): StandardError {
  const { source = ErrorSource.MANUAL, severity = ErrorSeverity.ERROR, context = {} } = options;

  const timestamp = Date.now();
  let message = 'An unknown error occurred';
  let name = 'UnknownError';
  let stack: string | undefined;
  let statusCode: number | undefined;
  let url: string | undefined;

  // Handle AxiosError
  if (axios.isAxiosError(error)) {
    message = parseAPIError(error);
    name = 'APIError';
    stack = error.stack;
    statusCode = error.response?.status;
    url = error.config?.url;
  }
  // Handle Error instances
  else if (error instanceof Error) {
    message = error.message;
    name = error.name;
    stack = error.stack;
  }
  // Handle string errors
  else if (typeof error === 'string') {
    message = error;
    name = 'StringError';
  }
  // Handle error-like objects
  else if (error && typeof error === 'object') {
    const errorObj = error as Record<string, unknown>;
    message = String(errorObj.message || errorObj.error || 'Unknown error');
    name = String(errorObj.name || 'ObjectError');
    stack = errorObj.stack as string | undefined;
  }

  return {
    message,
    name,
    stack,
    originalError: error,
    source,
    severity,
    context,
    timestamp,
    statusCode,
    url,
    kind: classifyError(error).kind,
  };
}

/**
 * Logs a standardized error using Pino
 */
function logError(standardError: StandardError): void {
  const logData = {
    errorName: standardError.name,
    errorMessage: standardError.message,
    source: standardError.source,
    severity: standardError.severity,
    context: standardError.context,
    statusCode: standardError.statusCode,
    url: standardError.url,
    timestamp: standardError.timestamp,
    stack: standardError.stack,
  };

  // Use appropriate log level
  switch (standardError.severity) {
    case ErrorSeverity.DEBUG:
      logger.debug(logData, standardError.message);
      break;
    case ErrorSeverity.INFO:
      logger.info(logData, standardError.message);
      break;
    case ErrorSeverity.WARNING:
      logger.warn(logData, standardError.message);
      break;
    case ErrorSeverity.FATAL:
    case ErrorSeverity.ERROR:
    default:
      logger.error(logData, standardError.message);
      break;
  }
}

const CREDENTIAL_KEY_PATTERN = /token|password|secret|authorization|cookie/i;
const MAX_RAW_ERROR_LENGTH = 4096;

function getRawErrorLabel(error: unknown): string {
  if (error === null || typeof error !== 'object') {
    return typeof error;
  }
  return Object.prototype.toString.call(error);
}

function safeStringify(value: unknown): string {
  const seen = new WeakSet<object>();
  try {
    const result = JSON.stringify(value, (key, val) => {
      if (CREDENTIAL_KEY_PATTERN.test(key)) {
        return '[Redacted]';
      }
      if (typeof val === 'object' && val !== null) {
        if (seen.has(val)) {
          return '[Duplicate]';
        }
        seen.add(val);
      }
      return val;
    });
    return result ?? 'undefined';
  } catch {
    try {
      return String(value);
    } catch {
      return '[unserializable]';
    }
  }
}

function truncate(value: string): string {
  if (value.length <= MAX_RAW_ERROR_LENGTH) {
    return value;
  }
  return `${value.slice(0, MAX_RAW_ERROR_LENGTH)}...[truncated]`;
}

function describeRawError(error: unknown): string {
  return `${getRawErrorLabel(error)} ${truncate(safeStringify(error))}`;
}

/**
 * Reports a standardized error to Sentry
 */
function reportToSentry(standardError: StandardError, options: ErrorHandlerOptions = {}): void {
  const { tags = {}, fingerprint, user } = options;

  Sentry.withScope((scope) => {
    if (user) {
      scope.setUser(user);
    }

    scope.setLevel(standardError.severity as Sentry.SeverityLevel);

    Object.entries({
      ...tags,
      source: standardError.source,
      errorName: standardError.name,
      errorKind: standardError.kind,
    }).forEach(([key, value]) => {
      scope.setTag(key, String(value));
    });

    Object.entries({
      ...standardError.context,
      timestamp: standardError.timestamp,
      statusCode: standardError.statusCode,
      url: standardError.url,
      rawError:
        standardError.originalError instanceof Error ? undefined : describeRawError(standardError.originalError),
    }).forEach(([key, value]) => {
      if (value !== undefined) {
        scope.setExtra(key, value);
      }
    });

    const reportableAsException = standardError.originalError instanceof Error;

    if (fingerprint) {
      scope.setFingerprint(fingerprint);
    } else if (standardError.kind !== 'unknown') {
      scope.setFingerprint([standardError.source, standardError.kind]);
    } else if (!reportableAsException) {
      scope.setFingerprint([standardError.source, standardError.name]);
    }

    if (reportableAsException) {
      Sentry.captureException(standardError.originalError);
    } else {
      Sentry.captureMessage(`${standardError.name}: ${standardError.message}`);
    }
  });
}

/**
 * Global error handler - the main entry point for handling errors
 *
 * @param error - The error to handle (any type)
 * @param options - Configuration options
 * @returns The normalized StandardError
 *
 * @example
 * ```typescript
 * try {
 *   await fetchData();
 * } catch (error) {
 *   handleError(error, {
 *     source: ErrorSource.API,
 *     context: { endpoint: '/api/data' },
 *     tags: { feature: 'data-fetching' }
 *   });
 * }
 * ```
 */
const NON_REPORTABLE_KINDS: ReadonlySet<ErrorKind> = new Set<ErrorKind>(['too-many-requests']);

export function handleError(error: unknown, options: ErrorHandlerOptions = {}): StandardError {
  const { skipLogging = false, skipSentry = false } = options;

  // Normalize the error
  const standardError = normalizeError(error, options);

  // Log to Pino
  if (!skipLogging) {
    logError(standardError);
  }

  // Report to Sentry (works on both client and server)
  if (!skipSentry && !NON_REPORTABLE_KINDS.has(standardError.kind)) {
    reportToSentry(standardError, options);
  }

  return standardError;
}

const REPORTED_MARKER = '__reportedToSentry';

export function markErrorReported(error: unknown): void {
  if (typeof error !== 'object' || error === null) {
    return;
  }

  try {
    Object.defineProperty(error, REPORTED_MARKER, {
      value: true,
      enumerable: false,
      configurable: true,
    });
  } catch {
    return;
  }
}

export function wasErrorReported(error: unknown): boolean {
  if (typeof error !== 'object' || error === null) {
    return false;
  }

  return Reflect.get(error, REPORTED_MARKER) === true;
}

/**
 * Specialized handler for React Query errors
 */
export function handleQueryError(error: unknown, context?: Record<string, unknown>): StandardError {
  const standardError = handleError(error, {
    source: ErrorSource.REACT_QUERY,
    context,
    tags: { component: 'react-query' },
  });
  markErrorReported(error);
  return standardError;
}

/**
 * Specialized handler for Error Boundary errors
 */
export function handleBoundaryError(
  error: Error,
  errorInfo?: { componentStack?: string },
  context?: Record<string, unknown>,
): StandardError {
  return handleError(error, {
    source: ErrorSource.ERROR_BOUNDARY,
    context: {
      ...context,
      componentStack: errorInfo?.componentStack,
    },
    tags: { component: 'error-boundary' },
  });
}

/**
 * Specialized handler for API errors
 */
export function handleAPIError(error: unknown, endpoint?: string, context?: Record<string, unknown>): StandardError {
  return handleError(error, {
    source: ErrorSource.API,
    context: {
      ...context,
      endpoint,
    },
    tags: { component: 'api' },
  });
}

export function isFirstPartyScript(scriptUrl?: string): boolean {
  if (!scriptUrl || typeof window === 'undefined') {
    return true;
  }

  try {
    return new URL(scriptUrl, window.location.href).origin === window.location.origin;
  } catch {
    return true;
  }
}

/**
 * Specialized handler for window-level errors
 */
export function handleWindowError(
  error: Error | string,
  source?: string,
  lineno?: number,
  colno?: number,
): StandardError {
  return handleError(error, {
    source: ErrorSource.WINDOW,
    context: {
      source,
      lineno,
      colno,
    },
    tags: { component: 'window' },
    skipSentry: !isFirstPartyScript(source),
  });
}

/**
 * Specialized handler for unhandled promise rejections
 */
export function handlePromiseRejection(reason: unknown): StandardError {
  return handleError(reason, {
    source: ErrorSource.PROMISE,
    context: {
      promiseState: 'rejected',
    },
    tags: { component: 'promise' },
  });
}

/**
 * Initialize global error handlers for window errors and unhandled promise rejections
 * This should be called once in the application initialization
 * @returns Cleanup function to remove event listeners
 */
export function initializeGlobalErrorHandlers(): () => void {
  if (typeof window === 'undefined') {
    return () => {};
  }

  const errorHandler = (event: ErrorEvent) => {
    handleWindowError(event.error || event.message, event.filename, event.lineno, event.colno);
    // Don't prevent default to allow other handlers to run
  };

  const rejectionHandler = (event: PromiseRejectionEvent) => {
    handlePromiseRejection(event.reason);
    // Don't prevent default to allow other handlers to run
  };

  window.addEventListener('error', errorHandler);
  window.addEventListener('unhandledrejection', rejectionHandler);

  logger.info('Global error handlers initialized');

  return () => {
    window.removeEventListener('error', errorHandler);
    window.removeEventListener('unhandledrejection', rejectionHandler);
    logger.debug('Global error handlers cleaned up');
  };
}

/**
 * Utility to create an error handler with pre-configured options
 * Useful for creating context-specific error handlers
 *
 * @example
 * ```typescript
 * const handleAuthError = createErrorHandler({
 *   source: ErrorSource.API,
 *   tags: { module: 'auth' }
 * });
 *
 * handleAuthError(error, { context: { userId: '123' } });
 * ```
 */
export function createErrorHandler(defaultOptions: ErrorHandlerOptions) {
  return (error: unknown, options: ErrorHandlerOptions = {}): StandardError => {
    return handleError(error, {
      ...defaultOptions,
      ...options,
      context: {
        ...defaultOptions.context,
        ...options.context,
      },
      tags: {
        ...defaultOptions.tags,
        ...options.tags,
      },
    });
  };
}
