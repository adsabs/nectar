import type { NextRouter } from 'next/router';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, test, vi } from 'vitest';

import { render, screen } from '@/test-utils';

import { Layout } from '@/components/Layout/Layout';

const mocks = vi.hoisted(() => ({
  handleBoundaryError: vi.fn(),
}));

vi.mock('@/lib/errorHandler', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/errorHandler')>();
  return { ...actual, handleBoundaryError: mocks.handleBoundaryError };
});

const router = {
  pathname: '/search',
  query: {},
  asPath: '/search',
  push: vi.fn(),
  replace: vi.fn(),
  prefetch: vi.fn(),
  events: { on: vi.fn(), off: vi.fn(), emit: vi.fn() },
} as unknown as NextRouter;

vi.mock('next/router', () => ({
  useRouter: () => router,
}));

const Boom = () => {
  throw new Error('page exploded during render');
};

const Suspends = () => {
  throw new Promise(() => undefined);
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
  router.asPath = '/search';
  vi.clearAllMocks();
});

describe('root error boundary (criterion 6)', () => {
  test('a page that throws on render does not blank the document', () => {
    render(
      <Layout>
        <Boom />
      </Layout>,
    );

    expect(document.body.textContent?.trim().length ?? 0).toBeGreaterThan(0);
  });

  test('the navigation landmark survives a page render crash', () => {
    render(
      <Layout>
        <Boom />
      </Layout>,
    );

    expect(screen.getByRole('navigation')).toBeInTheDocument();
  });

  test('an error card is rendered in place of the crashed page', () => {
    render(
      <Layout>
        <Boom />
      </Layout>,
    );

    expect(screen.getByRole('alert')).toBeInTheDocument();
  });

  test('the error card does not leak the raw thrown message', () => {
    render(
      <Layout>
        <Boom />
      </Layout>,
    );

    expect(screen.getByRole('alert')).not.toHaveTextContent('page exploded during render');
  });

  test('the crash is reported through handleBoundaryError', () => {
    render(
      <Layout>
        <Boom />
      </Layout>,
    );

    expect(mocks.handleBoundaryError).toHaveBeenCalledTimes(1);
    expect(mocks.handleBoundaryError.mock.calls[0][0]).toBeInstanceOf(Error);
  });

  test('a page that suspends shows a loading state rather than a blank content area', () => {
    const { container } = render(
      <Layout>
        <Suspends />
      </Layout>,
    );

    expect(screen.getByRole('navigation')).toBeInTheDocument();
    expect(screen.getByRole('status')).toBeInTheDocument();
    expect(container.querySelector('#main-content')?.textContent?.length ?? 0).toBeGreaterThan(0);
  });

  test('a suspending page is not reported as a crash', () => {
    render(
      <Layout>
        <Suspends />
      </Layout>,
    );

    expect(mocks.handleBoundaryError).not.toHaveBeenCalled();
    expect(screen.queryByRole('alert')).toBeNull();
  });

  test('navigating away from a crashed page clears the error card', () => {
    const { rerender } = render(
      <Layout>
        <Boom />
      </Layout>,
    );

    expect(screen.getByRole('alert')).toBeInTheDocument();

    router.asPath = '/';
    rerender(
      <Layout>
        <div>the next page</div>
      </Layout>,
    );

    expect(screen.getByText('the next page')).toBeInTheDocument();
    expect(screen.queryByRole('alert')).toBeNull();
  });

  test('a page that renders normally is left alone', () => {
    render(
      <Layout>
        <div>ordinary page content</div>
      </Layout>,
    );

    expect(screen.getByText('ordinary page content')).toBeInTheDocument();
    expect(screen.queryByRole('alert')).toBeNull();
    expect(mocks.handleBoundaryError).not.toHaveBeenCalled();
  });
});
