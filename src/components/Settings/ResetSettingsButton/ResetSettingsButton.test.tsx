import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { describe, test, expect, vi, beforeEach } from 'vitest';
import { ResetSettingsButton } from './ResetSettingsButton';
import { IADSApiUserDataParams, UserDataKeys } from '@/api/user/types';
import { DEFAULT_USER_DATA } from '@/api/user/models';
import { decodeCopyCitationOverride } from '@/lib/citationFormat';
import { defaultFormatSettingsKeys } from '@/pages/user/settings/export';

const mockUpdateSettings = vi.fn();

vi.mock('@/lib/useSettings', () => ({
  useSettings: () => ({
    updateSettings: mockUpdateSettings,
    settings: DEFAULT_USER_DATA,
    updateSettingsState: { isPending: false },
    getSettingsState: {},
  }),
}));

describe('ResetSettingsButton', () => {
  beforeEach(() => {
    mockUpdateSettings.mockClear();
  });

  test('renders reset button', () => {
    render(<ResetSettingsButton settingsKeys={[UserDataKeys.PREFERRED_SEARCH_SORT]} label="Reset Search Settings" />);
    expect(screen.getByRole('button', { name: /reset search settings/i })).toBeInTheDocument();
  });

  test('opens confirmation dialog on click', async () => {
    render(<ResetSettingsButton settingsKeys={[UserDataKeys.PREFERRED_SEARCH_SORT]} label="Reset Search Settings" />);
    fireEvent.click(screen.getByRole('button', { name: /reset search settings/i }));
    await waitFor(() => {
      expect(screen.getByRole('alertdialog')).toBeInTheDocument();
    });
    expect(screen.getByText(/are you sure/i)).toBeInTheDocument();
  });

  test('calls updateSettings with default values when confirmed', async () => {
    render(
      <ResetSettingsButton
        settingsKeys={[UserDataKeys.PREFERRED_SEARCH_SORT, UserDataKeys.MIN_AUTHOR_RESULT]}
        label="Reset Search Settings"
      />,
    );
    fireEvent.click(screen.getByRole('button', { name: /reset search settings/i }));
    await waitFor(() => {
      expect(screen.getByRole('alertdialog')).toBeInTheDocument();
    });
    fireEvent.click(screen.getByRole('button', { name: /reset$/i }));
    await waitFor(() => {
      expect(mockUpdateSettings).toHaveBeenCalledWith({
        [UserDataKeys.PREFERRED_SEARCH_SORT]: DEFAULT_USER_DATA[UserDataKeys.PREFERRED_SEARCH_SORT],
        [UserDataKeys.MIN_AUTHOR_RESULT]: DEFAULT_USER_DATA[UserDataKeys.MIN_AUTHOR_RESULT],
      });
    });
  });

  test('closes dialog without action when cancelled', async () => {
    render(<ResetSettingsButton settingsKeys={[UserDataKeys.PREFERRED_SEARCH_SORT]} label="Reset Search Settings" />);
    fireEvent.click(screen.getByRole('button', { name: /reset search settings/i }));
    await waitFor(() => {
      expect(screen.getByRole('alertdialog')).toBeInTheDocument();
    });
    fireEvent.click(screen.getByRole('button', { name: /cancel/i }));
    await waitFor(() => {
      expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();
    });
    expect(mockUpdateSettings).not.toHaveBeenCalled();
  });

  test('displays tab-specific text when tabName is provided', async () => {
    render(
      <ResetSettingsButton
        settingsKeys={[UserDataKeys.PREFERRED_SEARCH_SORT]}
        label="Reset to defaults"
        tabName="Search"
      />,
    );
    fireEvent.click(screen.getByRole('button', { name: /reset to defaults/i }));
    await waitFor(() => {
      expect(screen.getByRole('alertdialog')).toBeInTheDocument();
    });
    expect(screen.getByText(/search settings/i)).toBeInTheDocument();
  });

  test('displays generic text when tabName is not provided', async () => {
    render(<ResetSettingsButton settingsKeys={[UserDataKeys.PREFERRED_SEARCH_SORT]} label="Reset to defaults" />);
    fireEvent.click(screen.getByRole('button', { name: /reset to defaults/i }));
    await waitFor(() => {
      expect(screen.getByRole('alertdialog')).toBeInTheDocument();
    });
    expect(screen.getByText(/these settings/i)).toBeInTheDocument();
  });
});

describe('the Default Format tab reset (copy-override criterion 6)', () => {
  const resetDefaultFormatTab = async () => {
    render(
      <ResetSettingsButton
        settingsKeys={defaultFormatSettingsKeys}
        label="Reset to defaults"
        tabName="Default Format"
      />,
    );
    fireEvent.click(screen.getByRole('button', { name: /reset to defaults/i }));
    await waitFor(() => expect(screen.getByRole('alertdialog')).toBeInTheDocument());
    fireEvent.click(screen.getByRole('button', { name: /^reset$/i }));
    await waitFor(() => expect(mockUpdateSettings).toHaveBeenCalled());

    return mockUpdateSettings.mock.calls.at(-1)[0] as IADSApiUserDataParams;
  };

  beforeEach(() => {
    mockUpdateSettings.mockClear();
  });

  test('carries the copy citation key, so the override is in the reset scope', async () => {
    const payload = await resetDefaultFormatTab();

    expect(payload).toHaveProperty(UserDataKeys.DEFAULT_CITATION_FORMAT);
  });

  test('writes a value that reads as linked rather than as a deliberate choice', async () => {
    const payload = await resetDefaultFormatTab();

    expect(decodeCopyCitationOverride(payload[UserDataKeys.DEFAULT_CITATION_FORMAT])).toBeNull();
  });

  test('still resets the export format it reset before', async () => {
    const payload = await resetDefaultFormatTab();

    expect(payload[UserDataKeys.DEFAULT_EXPORT_FORMAT]).toBe(DEFAULT_USER_DATA[UserDataKeys.DEFAULT_EXPORT_FORMAT]);
  });
});
