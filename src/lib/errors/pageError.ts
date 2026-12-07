import { classifyError } from './classify';
import { ERROR_COPY, getErrorCopy } from './copy';
import type { AppError, ErrorCopy, ErrorKind, FieldErrorKind } from './types';

export interface PageError {
  kind: ErrorKind;
  status?: number;
  field?: string;
}

export const toPageError = (error: unknown): PageError => {
  const appError = classifyError(error);
  const pageError: PageError = { kind: appError.kind };

  if (appError.status !== undefined) {
    pageError.status = appError.status;
  }
  if ('field' in appError && appError.field !== undefined) {
    pageError.field = appError.field;
  }

  return pageError;
};

function isFieldErrorKind(kind: ErrorKind): kind is FieldErrorKind {
  return (
    kind === 'field-not-found' ||
    kind === 'sort-field-not-found' ||
    kind === 'cannot-sort-multivalued' ||
    kind === 'docvalues-required-for-sort'
  );
}

const toAppError = (pageError: PageError): AppError => {
  if (isFieldErrorKind(pageError.kind)) {
    return { kind: pageError.kind, field: pageError.field, status: pageError.status };
  }
  if (pageError.kind === 'client-timeout') {
    return { kind: pageError.kind, status: pageError.status };
  }
  return { kind: pageError.kind, status: pageError.status };
};

export const getPageErrorCopy = (pageError: PageError): ErrorCopy =>
  pageError.kind in ERROR_COPY ? getErrorCopy(toAppError(pageError)) : ERROR_COPY.unknown;
