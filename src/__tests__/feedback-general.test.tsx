import { render } from '@/test-utils';
import { screen } from '@testing-library/react';
import { beforeEach, describe, expect, test, vi } from 'vitest';
import General from '@/pages/feedback/general';

const router = {
  isReady: true,
  pathname: '/feedback/general',
  asPath: '/feedback/general',
  query: {} as Record<string, string | string[] | undefined>,
  push: vi.fn(),
  replace: vi.fn(),
  prefetch: vi.fn(),
};

vi.mock('next/router', () => ({
  useRouter: () => router,
}));

vi.mock('react-google-recaptcha-v3', () => ({
  useGoogleReCaptcha: () => ({ executeRecaptcha: vi.fn() }),
  GoogleReCaptchaProvider: ({ children }: { children: React.ReactNode }) => children,
}));

Element.prototype.scrollIntoView = vi.fn();

const comments = () => screen.getByRole('textbox', { name: /feedback/i });

describe('general feedback form subject prefill', () => {
  beforeEach(() => {
    router.query = {};
  });

  test('prefills the comment for a UAT keywords subject', () => {
    router.query = { subject: 'UAT keywords feedback', id: '2024ApJ...999..1X' };

    render(<General />);

    expect(comments()).toHaveValue('UAT Keywords feedback on record: 2024ApJ...999..1X\n\n');
  });

  test('prefills the comment when the subject arrives duplicated in the query', () => {
    router.query = { subject: ['UAT keywords feedback', 'ignored'], id: '2024ApJ...999..1X' };

    render(<General />);

    expect(comments()).toHaveValue('UAT Keywords feedback on record: 2024ApJ...999..1X\n\n');
  });

  test('leaves the comment empty for any other subject', () => {
    router.query = { subject: 'something else', id: '2024ApJ...999..1X' };

    render(<General />);

    expect(comments()).toHaveValue('');
  });
});
