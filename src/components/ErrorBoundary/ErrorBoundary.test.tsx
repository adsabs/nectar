import { AxiosError } from 'axios';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, test, vi } from 'vitest';

import { render, screen } from '@/test-utils';

import { AppErrorBoundary } from './ErrorBoundary';

const mocks = vi.hoisted(() => ({ handleBoundaryError: vi.fn() }));

vi.mock('@/lib/errorHandler', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/errorHandler')>();
  return { ...actual, handleBoundaryError: mocks.handleBoundaryError };
});

const Boom = () => {
  throw new Error('component exploded');
};

let consoleError: ReturnType<typeof vi.spyOn>;

beforeAll(() => {
  consoleError = vi.spyOn(console, 'error').mockImplementation(() => undefined);
});

afterAll(() => {
  consoleError.mockRestore();
});

beforeEach(() => {
  mocks.handleBoundaryError.mockClear();
});

afterEach(() => {
  vi.clearAllMocks();
});

const contextOf = (call: number) => mocks.handleBoundaryError.mock.calls[call][2] as Record<string, unknown>;

describe('AppErrorBoundary diagnostic context (criterion 7)', () => {
  test('the component name reaches handleBoundaryError', () => {
    render(
      <AppErrorBoundary component="WorksTable">
        <Boom />
      </AppErrorBoundary>,
    );

    expect(contextOf(0)).toMatchObject({ component: 'WorksTable' });
  });

  test('extra context fields survive as their own keys, not folded into the component name', () => {
    render(
      <AppErrorBoundary component="Item" context={{ bibcode: '2024ApJ...976..209Z' }}>
        <Boom />
      </AppErrorBoundary>,
    );

    expect(contextOf(0)).toMatchObject({ component: 'Item', bibcode: '2024ApJ...976..209Z' });
  });

  test('reporting is on by default', () => {
    render(
      <AppErrorBoundary component="Thing">
        <Boom />
      </AppErrorBoundary>,
    );

    expect(mocks.handleBoundaryError).toHaveBeenCalledTimes(1);
  });

  test('a designed fallback can opt out of Sentry reporting but still renders', () => {
    render(
      <AppErrorBoundary component="SafeAbstract" reportToSentry={false} onErrorRender={() => <p>raw text</p>}>
        <Boom />
      </AppErrorBoundary>,
    );

    expect(mocks.handleBoundaryError).not.toHaveBeenCalled();
    expect(screen.getByText('raw text')).toBeInTheDocument();
  });

  test('a caller-supplied fallback is rendered instead of the default card', () => {
    render(
      <AppErrorBoundary component="Thing" onErrorRender={() => <p>bespoke fallback</p>}>
        <Boom />
      </AppErrorBoundary>,
    );

    expect(screen.getByText('bespoke fallback')).toBeInTheDocument();
  });
});

const Explodes = ({ error }: { error: unknown }) => {
  throw error;
};

const axiosFailure = () =>
  new AxiosError('Request failed', '500', {} as AxiosError['config'], {}, {
    data: {},
    status: 500,
    statusText: '',
    headers: {},
    config: {} as AxiosError['config'],
  } as AxiosError['response']);

describe('AppErrorBoundary does not duplicate what the query layer already reported', () => {
  test('a genuine render crash is reported', () => {
    render(
      <AppErrorBoundary component="Thing">
        <Boom />
      </AppErrorBoundary>,
    );

    expect(mocks.handleBoundaryError).toHaveBeenCalledTimes(1);
  });

  test('an axios failure is not reported, because QueryCache.onError already did', () => {
    render(
      <AppErrorBoundary component="Thing">
        <Explodes error={axiosFailure()} />
      </AppErrorBoundary>,
    );

    expect(mocks.handleBoundaryError).not.toHaveBeenCalled();
  });

  test('the fallback still renders for an axios failure, even though nothing is reported', () => {
    render(
      <AppErrorBoundary component="Thing" onErrorRender={() => <p>fallback shown</p>}>
        <Explodes error={axiosFailure()} />
      </AppErrorBoundary>,
    );

    expect(screen.getByText('fallback shown')).toBeInTheDocument();
  });
});
