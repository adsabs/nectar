import { render, waitFor } from '@/test-utils';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { ExternalLinkTarget } from './ExternalLinkTarget';
import { ExternalLinkAction, IADSApiUserDataResponse } from '@/api/user/types';

const mocks = vi.hoisted(() => ({
  useSettings: vi.fn((): { settings: Partial<IADSApiUserDataResponse> } => ({ settings: {} })),
}));

vi.mock('@/lib/useSettings', () => ({ useSettings: mocks.useSettings }));

const withAction = (externalLinkAction: ExternalLinkAction) => {
  mocks.useSettings.mockReturnValue({ settings: { externalLinkAction } });
};

const appendAnchor = (parent: ParentNode, testId: string): HTMLAnchorElement => {
  const anchor = document.createElement('a');
  anchor.setAttribute('href', 'https://publisher.example.org/late');
  anchor.setAttribute('target', '_blank');
  anchor.setAttribute('rel', 'noopener');
  anchor.setAttribute('data-testid', testId);
  parent.appendChild(anchor);
  return anchor;
};

const findAnchor = (testId: string): HTMLAnchorElement | null =>
  document.querySelector<HTMLAnchorElement>(`[data-testid="${testId}"]`);

const renderWithExternalLink = () =>
  render(
    <>
      <ExternalLinkTarget />
      <a href="https://publisher.example.org/article" target="_blank" rel="noopener" data-testid="external-link">
        Publisher article
      </a>
    </>,
  );

describe('ExternalLinkTarget', () => {
  beforeEach(() => {
    mocks.useSettings.mockReset();
    mocks.useSettings.mockReturnValue({ settings: {} });
  });

  test('strips the new-tab target when the setting is Open in current tab', async () => {
    withAction(ExternalLinkAction.OpenCurrentTab);

    const { getByTestId } = renderWithExternalLink();

    await waitFor(() => {
      expect(getByTestId('external-link')).not.toHaveAttribute('target', '_blank');
    });
    expect(getByTestId('external-link')).toBeInTheDocument();
  });

  test('keeps the new-tab target when the setting is Open new tab', async () => {
    withAction(ExternalLinkAction.OpenNewTab);

    const { getByTestId } = renderWithExternalLink();

    await waitFor(() => expect(getByTestId('external-link')).toBeInTheDocument());
    expect(getByTestId('external-link')).toHaveAttribute('target', '_blank');
  });

  test('keeps the new-tab target when the setting is Auto', async () => {
    withAction(ExternalLinkAction.Auto);

    const { getByTestId } = renderWithExternalLink();

    await waitFor(() => expect(getByTestId('external-link')).toBeInTheDocument());
    expect(getByTestId('external-link')).toHaveAttribute('target', '_blank');
  });

  test('strips the target once the real setting replaces the placeholder value', async () => {
    withAction(ExternalLinkAction.Auto);

    const { getByTestId, rerender } = renderWithExternalLink();

    await waitFor(() => expect(getByTestId('external-link')).toHaveAttribute('target', '_blank'));

    withAction(ExternalLinkAction.OpenCurrentTab);
    rerender(
      <>
        <ExternalLinkTarget />
        <a href="https://publisher.example.org/article" target="_blank" rel="noopener" data-testid="external-link">
          Publisher article
        </a>
      </>,
    );

    await waitFor(() => {
      expect(getByTestId('external-link')).not.toHaveAttribute('target', '_blank');
    });
    expect(getByTestId('external-link')).toBeInTheDocument();
  });

  test('keeps the new-tab target when externalLinkAction is absent from the payload', async () => {
    mocks.useSettings.mockReturnValue({ settings: {} });

    const { getByTestId } = renderWithExternalLink();

    await waitFor(() => expect(getByTestId('external-link')).toBeInTheDocument());
    expect(getByTestId('external-link')).toHaveAttribute('target', '_blank');
  });

  test('renders no markup, so the server and first client render agree', () => {
    withAction(ExternalLinkAction.OpenCurrentTab);

    const { container } = render(<ExternalLinkTarget />);

    expect(container.firstElementChild).toBeEmptyDOMElement();
  });

  describe('links rendered after initial mount', () => {
    const lateIds = ['late-portal-link', 'late-nested-link', 'late-retained-link', 'late-unmounted-link'];

    afterEach(() => {
      lateIds.forEach((id) => findAnchor(id)?.remove());
    });

    test('strips the target from a link portalled into the body after mount', async () => {
      withAction(ExternalLinkAction.OpenCurrentTab);

      renderWithExternalLink();
      appendAnchor(document.body, 'late-portal-link');

      await waitFor(() => {
        expect(findAnchor('late-portal-link')).not.toHaveAttribute('target', '_blank');
      });
      expect(findAnchor('late-portal-link')).toBeInTheDocument();
    });

    test('strips the target from a link added into an existing subtree after mount', async () => {
      withAction(ExternalLinkAction.OpenCurrentTab);

      const { container } = renderWithExternalLink();
      appendAnchor(container, 'late-nested-link');

      await waitFor(() => {
        expect(findAnchor('late-nested-link')).not.toHaveAttribute('target', '_blank');
      });
      expect(findAnchor('late-nested-link')).toBeInTheDocument();
    });

    test('leaves a late link in a new tab when the setting is Open new tab', async () => {
      withAction(ExternalLinkAction.OpenNewTab);

      renderWithExternalLink();
      appendAnchor(document.body, 'late-retained-link');

      await new Promise((resolve) => setTimeout(resolve, 50));

      expect(findAnchor('late-retained-link')).toBeInTheDocument();
      expect(findAnchor('late-retained-link')).toHaveAttribute('target', '_blank');
    });

    test('stops stripping late links once unmounted', async () => {
      withAction(ExternalLinkAction.OpenCurrentTab);

      const { unmount } = renderWithExternalLink();
      unmount();

      appendAnchor(document.body, 'late-unmounted-link');
      await new Promise((resolve) => setTimeout(resolve, 50));

      expect(findAnchor('late-unmounted-link')).toBeInTheDocument();
      expect(findAnchor('late-unmounted-link')).toHaveAttribute('target', '_blank');
    });
  });
});
