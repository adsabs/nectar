import { render } from '@/test-utils';
import { describe, expect, test } from 'vitest';
import { CompatModeBadge } from './CompatModeBadge';
import { SEARCH_MODE_OPTIONS, SearchMode } from '@/utils/common/search-mode-constants';

const compatLabel = SEARCH_MODE_OPTIONS.find((option) => option.mode === SearchMode.ADS_COMPAT).label;

describe('CompatModeBadge', () => {
  test('renders the shared ADS_COMPAT label when compat mode is active', () => {
    const { getByTestId } = render(<CompatModeBadge isCompatMode />);
    expect(getByTestId('compat-mode-badge')).toHaveTextContent(compatLabel);
  });

  test('renders nothing when compat mode is inactive', () => {
    const { queryByTestId } = render(<CompatModeBadge isCompatMode={false} />);
    expect(queryByTestId('compat-mode-badge')).not.toBeInTheDocument();
  });

  test('is read-only — no interactive descendants', () => {
    const { getByTestId } = render(<CompatModeBadge isCompatMode />);
    const badge = getByTestId('compat-mode-badge');
    expect(badge).toBeInTheDocument();
    expect(badge.querySelectorAll('button, a, input, select, [role="button"], [tabindex]')).toHaveLength(0);
  });
});
