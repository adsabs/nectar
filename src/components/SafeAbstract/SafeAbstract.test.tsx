import { render, screen } from '@testing-library/react';
import { type ReactNode } from 'react';
import { describe, test, expect, vi, beforeEach, afterEach } from 'vitest';
import { SafeAbstract } from './SafeAbstract';

const handlerMocks = vi.hoisted(() => ({ handleBoundaryError: vi.fn() }));

vi.mock('@/lib/errorHandler', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/errorHandler')>();
  return { ...actual, handleBoundaryError: handlerMocks.handleBoundaryError };
});

// Configurable mock - can be set to throw for error testing
let shouldMathJaxThrow = false;

vi.mock('better-react-mathjax', () => ({
  MathJax: ({ children, ...props }: { children?: ReactNode }) => {
    if (shouldMathJaxThrow) {
      throw new Error('MathJax failed');
    }
    return (
      <span data-testid="mathjax" {...props}>
        {children}
      </span>
    );
  },
}));

describe('SafeAbstract', () => {
  beforeEach(() => {
    shouldMathJaxThrow = false;
  });

  test('renders abstract text', () => {
    render(<SafeAbstract html="Simple abstract text" />);
    expect(screen.getByText('Simple abstract text')).toBeInTheDocument();
  });

  test('renders with MathJax wrapper', () => {
    render(<SafeAbstract html="Text with $math$" />);
    expect(screen.getByTestId('mathjax')).toBeInTheDocument();
  });

  test('handles empty/undefined abstract', () => {
    const { container } = render(<SafeAbstract html="" />);
    expect(container.textContent).toBe('');
  });

  test('escapes HTML inside math before rendering', () => {
    const { container } = render(<SafeAbstract html="$10<z<12$" />);
    // The < should be escaped so the full content renders
    expect(container.innerHTML).toContain('&lt;');
  });
});

describe('SafeAbstract error handling', () => {
  const originalConsoleError = console.error;

  beforeEach(() => {
    // Suppress error boundary console.error spam during tests
    console.error = vi.fn();
    shouldMathJaxThrow = true;
  });

  afterEach(() => {
    console.error = originalConsoleError;
    shouldMathJaxThrow = false;
  });

  test('shows fallback when MathJax throws', () => {
    render(<SafeAbstract html="Some <em>math</em> here" />);

    // Should show plain text fallback (HTML tags stripped)
    expect(screen.getByText('Some math here')).toBeInTheDocument();
    // Fallback has italic styling and title attribute
    expect(screen.getByTitle('Math rendering unavailable')).toBeInTheDocument();
  });

  test('does not report to Sentry, because the raw-text fallback is the designed behavior', () => {
    handlerMocks.handleBoundaryError.mockClear();

    render(<SafeAbstract html="Some <em>math</em> here" />);

    expect(screen.getByTitle('Math rendering unavailable')).toBeInTheDocument();
    expect(handlerMocks.handleBoundaryError).not.toHaveBeenCalled();
  });
});
