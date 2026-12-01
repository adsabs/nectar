import { FunctionComponent, ReactNode } from 'react';
import { AppErrorBoundary, FallbackProps } from '@/components/ErrorBoundary/ErrorBoundary';

interface IWithErrorBoundaryProps {
  onReset?: () => void;
  onErrorRender: (fallbackProps?: FallbackProps) => ReactNode;
  onLoadingRender: () => ReactNode;
}

export const withErrorBoundary =
  <TProps extends object>(options: IWithErrorBoundaryProps, WrappedComponent: FunctionComponent<TProps>) =>
  // eslint-disable-next-line react/display-name
  (props: TProps) =>
    (
      <AppErrorBoundary
        onReset={options.onReset}
        onErrorRender={options.onErrorRender}
        onLoadingRender={options.onLoadingRender}
        component={WrappedComponent.displayName || WrappedComponent.name}
      >
        <WrappedComponent {...props} />
      </AppErrorBoundary>
    );
