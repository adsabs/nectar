import { ReactNode, Suspense } from 'react';
import {
  Alert,
  AlertDescription,
  AlertIcon,
  AlertTitle,
  Box,
  HStack,
  Spinner,
  VisuallyHidden,
  VStack,
} from '@chakra-ui/react';
import { QueryErrorResetBoundary } from '@tanstack/react-query';
import { ErrorBoundary, FallbackProps } from 'react-error-boundary';
import { handleBoundaryError, wasErrorReported } from '@/lib/errorHandler';
import { getErrorCopy } from '@/lib/errors/copy';
import { SimpleLink } from '@/components/SimpleLink';

export type { FallbackProps } from 'react-error-boundary';

export interface IAppErrorBoundaryProps {
  children: ReactNode;
  onReset?: () => void;
  onErrorRender?: (fallbackProps: FallbackProps) => ReactNode;
  onLoadingRender?: () => ReactNode;
  component?: string;
  context?: Record<string, unknown>;
  reportToSentry?: boolean;
  resetKeys?: unknown[];
}

const DefaultErrorFallback = (): ReactNode => {
  const copy = getErrorCopy({ kind: 'render-crash' });

  return (
    <Box w="full">
      <Alert status="error" variant="subtle" alignItems="flex-start" borderRadius="md">
        <AlertIcon />
        <VStack align="start" spacing={1}>
          <AlertTitle>{copy.title}</AlertTitle>
          <AlertDescription>
            {copy.body}{' '}
            {copy.action?.type === 'navigate' && (
              <SimpleLink href={copy.action.href} display="inline">
                {copy.action.label}
              </SimpleLink>
            )}
          </AlertDescription>
        </VStack>
      </Alert>
    </Box>
  );
};

const DefaultLoadingFallback = (): ReactNode => (
  <HStack role="status" justify="center" py={4}>
    <Spinner size="sm" />
    <VisuallyHidden>Loading</VisuallyHidden>
  </HStack>
);

export const AppErrorBoundary = ({
  children,
  onReset,
  onErrorRender = DefaultErrorFallback,
  onLoadingRender = DefaultLoadingFallback,
  component,
  context,
  reportToSentry = true,
  resetKeys,
}: IAppErrorBoundaryProps) => (
  <QueryErrorResetBoundary>
    {({ reset }) => (
      <ErrorBoundary
        resetKeys={resetKeys}
        onReset={() => {
          onReset?.();
          reset();
        }}
        onError={(error, errorInfo) => {
          if (reportToSentry && !wasErrorReported(error)) {
            handleBoundaryError(error, errorInfo, { ...context, component });
          }
        }}
        fallbackRender={onErrorRender}
      >
        <Suspense fallback={onLoadingRender()}>{children}</Suspense>
      </ErrorBoundary>
    )}
  </QueryErrorResetBoundary>
);
