import { useSession } from '@/lib/useSession';
import { useSettings } from '@/lib/useSettings';
import { useStore } from '@/store';
import { AppMode } from '@/types';
import { LandingFormPreference, UserDataKeys } from '@/api/user/types';
import { LandingFormKey } from '@/lib/landing-form-key';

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

const URL_TO_FORM_KEY: Record<string, LandingFormKey> = {
  '/': 'modern',
  '/classic-form': 'classic',
  '/paper-form': 'paper',
};

interface UseLandingFormPreferenceResult {
  landingFormUrl: string;
}

export const useLandingFormPreference = (): UseLandingFormPreferenceResult => {
  const { isAuthenticated } = useSession();
  const { settings } = useSettings({ suspense: false }, true);
  const mode = useStore((state) => state.mode);
  const lastUsedForm = useStore((state) => state.landingForm) ?? null;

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

function getLandingFormUrl({ isAuthenticated, userPreference, lastUsedForm }: GetLandingFormUrlParams): string {
  // For authenticated users with an explicit preference (not "Auto")
  if (isAuthenticated && userPreference && userPreference !== LandingFormPreference.Auto) {
    const url = PREFERENCE_TO_URL[userPreference];
    if (url) {
      return url;
    }
  }

  if (lastUsedForm) {
    return FORM_KEY_TO_URL[lastUsedForm];
  }

  // Default to modern form
  return '/';
}

export { FORM_KEY_TO_URL, PREFERENCE_TO_URL, URL_TO_FORM_KEY, getLandingFormUrl };
