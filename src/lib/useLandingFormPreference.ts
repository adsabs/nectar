import { useSession } from '@/lib/useSession';
import { useSettings } from '@/lib/useSettings';
import { useStore } from '@/store';
import { LandingFormPreference, UserDataKeys } from '@/api/user/types';
import { AppMode } from '@/types';
import { LandingFormKey, MODERN_FORM_MARKER_URL } from '@/lib/landing-form-key';

const FORM_KEY_TO_URL: Record<LandingFormKey, string> = {
  modern: '/',
  classic: '/classic-form',
  paper: '/paper-form',
};

const PREFERENCE_TO_URL: Record<string, string> = {
  [LandingFormPreference.Modern]: '/',
  [LandingFormPreference.Classic]: '/classic-form',
  [LandingFormPreference.Paper]: '/paper-form',
};

interface UseLandingFormPreferenceResult {
  landingFormUrl: string;
}

export const useLandingFormPreference = (): UseLandingFormPreferenceResult => {
  const { isAuthenticated } = useSession();
  const { settings } = useSettings({ suspense: false }, true);
  const lastUsedForm = useStore((state) => state.landingForm) ?? null;
  const mode = useStore((state) => state.mode);

  const landingFormUrl = getLandingFormUrl({
    isAuthenticated,
    userPreference: settings?.[UserDataKeys.HOMEPAGE],
    lastUsedForm,
    mode,
  });

  return {
    landingFormUrl,
  };
};

interface GetLandingFormUrlParams {
  isAuthenticated: boolean;
  userPreference: string | undefined;
  lastUsedForm: LandingFormKey | null;
  mode: AppMode;
}

function getLandingFormUrl({ isAuthenticated, userPreference, lastUsedForm, mode }: GetLandingFormUrlParams): string {
  if (mode !== AppMode.ASTROPHYSICS) {
    return '/';
  }

  if (
    isAuthenticated &&
    (userPreference === LandingFormPreference.Classic || userPreference === LandingFormPreference.Paper)
  ) {
    return PREFERENCE_TO_URL[userPreference];
  }

  if (lastUsedForm === 'modern') {
    return MODERN_FORM_MARKER_URL;
  }

  if (lastUsedForm) {
    return FORM_KEY_TO_URL[lastUsedForm];
  }

  // Default to modern form
  return '/';
}

export { getLandingFormUrl };
