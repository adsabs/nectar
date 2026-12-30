import { LayoutPreference, UserDataKeys } from '@/api/user/types';
import { useSession } from './useSession';
import { useSettings } from './useSettings';
import { useStore } from '@/store';
import { useEffect } from 'react';

let initialized = false;

export const usePreferredLayout = () => {
  const { isAuthenticated } = useSession();
  const { settings, updateSettings, getSettingsState } = useSettings({}, true);
  const remoteReady = isAuthenticated && !getSettingsState.isPlaceholderData;
  const storePreferredLayout = useStore((state) => state.settings.preferredLayout);
  const setStorePreferredLayout = useStore((state) => state.setPreferredLayout);

  // if authenticated, init the store from user settings
  useEffect(() => {
    if (!isAuthenticated) {
      initialized = false;
      return;
    }

    if (!remoteReady || initialized) {
      return;
    }

    // init the stored value from authenticated user
    initialized = true;
    setStorePreferredLayout(settings[UserDataKeys.PREFERRED_LAYOUT]);
  }, [remoteReady, settings, setStorePreferredLayout, isAuthenticated]);

  const preferredLayout = storePreferredLayout;

  const toggleLayout = () => {
    const newLayout =
      preferredLayout === LayoutPreference.STANDARD ? LayoutPreference.COMPACT : LayoutPreference.STANDARD;

    setStorePreferredLayout(newLayout);

    if (isAuthenticated) {
      initialized = true;
      updateSettings({ [UserDataKeys.PREFERRED_LAYOUT]: newLayout });
    }
  };

  return {
    isCompactMode: preferredLayout === LayoutPreference.COMPACT,
    preferredLayout,
    toggleLayout,
  };
};
