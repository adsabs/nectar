import type { NextRouter } from 'next/router';
import { describe, expect, test, vi } from 'vitest';

import { render, screen } from '@/test-utils';

import { ERROR_COPY } from '@/lib/errors/copy';

import ClassicFormPage from '@/pages/classic-form';
import PaperFormPage from '@/pages/paper-form';

const router = {
  route: '/classic-form',
  pathname: '/classic-form',
  asPath: '/classic-form',
  query: {},
  push: vi.fn().mockResolvedValue(true),
  replace: vi.fn().mockResolvedValue(true),
  prefetch: vi.fn().mockResolvedValue(undefined),
  events: { on: vi.fn(), off: vi.fn(), emit: vi.fn() },
} as unknown as NextRouter;

vi.mock('next/router', () => ({
  useRouter: () => router,
}));

describe('classic form renders its SSR error (criterion 9)', () => {
  test('a gssp-shaped pageError prop reaches the rendered page', () => {
    render(<ClassicFormPage pageError={{ kind: 'gateway-timeout', status: 504 }} />);

    expect(screen.getByText(ERROR_COPY['gateway-timeout'].body)).toBeInTheDocument();
  });

  test('no error is shown when gssp succeeded', () => {
    render(<ClassicFormPage />);

    expect(screen.queryByText(ERROR_COPY['gateway-timeout'].body)).toBeNull();
  });
});

describe('paper form renders its SSR error (criterion 9)', () => {
  test('a gssp-shaped pageError prop reaches the rendered page', () => {
    render(<PaperFormPage pageError={{ kind: 'server-error', status: 500 }} />);

    expect(screen.getByText(ERROR_COPY['server-error'].body)).toBeInTheDocument();
  });

  test('no error is shown when gssp succeeded', () => {
    render(<PaperFormPage />);

    expect(screen.queryByText(ERROR_COPY['server-error'].body)).toBeNull();
  });
});
