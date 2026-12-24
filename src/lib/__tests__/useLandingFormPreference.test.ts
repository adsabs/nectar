import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { renderHook } from '@/test-utils';
import { AppMode } from '@/types';
import { LandingFormPreference, UserDataKeys } from '@/api/user/types';
import { getLandingFormUrl, useLandingFormPreference } from '@/lib/useLandingFormPreference';

const mocks = vi.hoisted(() => ({
  useSession: vi.fn(() => ({ isAuthenticated: false })),
  useSettings: vi.fn(() => ({ settings: {} as Record<string, string> })),
}));

vi.mock('@/lib/useSession', () => ({ useSession: mocks.useSession }));
vi.mock('@/lib/useSettings', () => ({ useSettings: mocks.useSettings }));

describe('getLandingFormUrl', () => {
  describe('authenticated users', () => {
    test('returns classic form URL when preference is Classic Form', () => {
      const result = getLandingFormUrl({
        mode: AppMode.ASTROPHYSICS,
        isAuthenticated: true,
        userPreference: LandingFormPreference.Classic,
        lastUsedForm: null,
      });
      expect(result).toBe('/classic-form');
    });

    test('returns paper form URL when preference is Paper Form', () => {
      const result = getLandingFormUrl({
        mode: AppMode.ASTROPHYSICS,
        isAuthenticated: true,
        userPreference: LandingFormPreference.Paper,
        lastUsedForm: null,
      });
      expect(result).toBe('/paper-form');
    });

    test('treats a Modern Form preference like Auto, since it is also the settings default', () => {
      const result = getLandingFormUrl({
        mode: AppMode.ASTROPHYSICS,
        isAuthenticated: true,
        userPreference: LandingFormPreference.Modern,
        lastUsedForm: 'classic',
      });
      expect(result).toBe('/classic-form');
    });

    test('falls back to the modern form when Modern Form is set and nothing is stored', () => {
      const result = getLandingFormUrl({
        mode: AppMode.ASTROPHYSICS,
        isAuthenticated: true,
        userPreference: LandingFormPreference.Modern,
        lastUsedForm: null,
      });
      expect(result).toBe('/');
    });

    test('marks the modern URL when modern is the stored session form', () => {
      const result = getLandingFormUrl({
        mode: AppMode.ASTROPHYSICS,
        isAuthenticated: false,
        userPreference: undefined,
        lastUsedForm: 'modern',
      });
      expect(result).toBe('/?form=modern');
    });

    test('leaves the default unmarked, since no preference cannot be redirected', () => {
      const result = getLandingFormUrl({
        mode: AppMode.ASTROPHYSICS,
        isAuthenticated: false,
        userPreference: undefined,
        lastUsedForm: null,
      });
      expect(result).toBe('/');
    });

    test('uses the stored form when preference is Auto', () => {
      const result = getLandingFormUrl({
        mode: AppMode.ASTROPHYSICS,
        isAuthenticated: true,
        userPreference: LandingFormPreference.Auto,
        lastUsedForm: 'classic',
      });
      expect(result).toBe('/classic-form');
    });

    test('falls back to modern form when Auto and nothing is stored', () => {
      const result = getLandingFormUrl({
        mode: AppMode.ASTROPHYSICS,
        isAuthenticated: true,
        userPreference: LandingFormPreference.Auto,
        lastUsedForm: null,
      });
      expect(result).toBe('/');
    });
  });

  describe('unauthenticated users', () => {
    test('uses the stored form', () => {
      const result = getLandingFormUrl({
        mode: AppMode.ASTROPHYSICS,
        isAuthenticated: false,
        userPreference: undefined,
        lastUsedForm: 'paper',
      });
      expect(result).toBe('/paper-form');
    });

    test('falls back to modern form when nothing is stored', () => {
      const result = getLandingFormUrl({
        mode: AppMode.ASTROPHYSICS,
        isAuthenticated: false,
        userPreference: undefined,
        lastUsedForm: null,
      });
      expect(result).toBe('/');
    });

    test('ignores user preference when not authenticated', () => {
      const result = getLandingFormUrl({
        mode: AppMode.ASTROPHYSICS,
        isAuthenticated: false,
        userPreference: LandingFormPreference.Classic,
        lastUsedForm: 'paper',
      });
      expect(result).toBe('/paper-form');
    });
  });

  describe('edge cases', () => {
    test('handles undefined userPreference for authenticated user', () => {
      const result = getLandingFormUrl({
        mode: AppMode.ASTROPHYSICS,
        isAuthenticated: true,
        userPreference: undefined,
        lastUsedForm: 'classic',
      });
      expect(result).toBe('/classic-form');
    });

    test('handles invalid userPreference by falling back to the stored form', () => {
      const result = getLandingFormUrl({
        mode: AppMode.ASTROPHYSICS,
        isAuthenticated: true,
        userPreference: 'Invalid Preference' as LandingFormPreference,
        lastUsedForm: 'paper',
      });
      expect(result).toBe('/paper-form');
    });

    test('returns "/" when everything is empty/null', () => {
      const result = getLandingFormUrl({
        mode: AppMode.ASTROPHYSICS,
        isAuthenticated: false,
        userPreference: undefined,
        lastUsedForm: null,
      });
      expect(result).toBe('/');
    });
  });
});

describe('useLandingFormPreference', () => {
  beforeEach(() => {
    localStorage.clear();
    mocks.useSession.mockReturnValue({ isAuthenticated: false });
    mocks.useSettings.mockReturnValue({ settings: {} });
  });

  afterEach(() => {
    localStorage.clear();
    vi.restoreAllMocks();
  });

  test('resolves the url from the stored form in the store', () => {
    const { result } = renderHook(() => useLandingFormPreference(), {
      initialStore: { mode: AppMode.ASTROPHYSICS, landingForm: 'classic' },
    });

    expect(result.current.landingFormUrl).toBe('/classic-form');
  });

  test('defaults to the modern form when the store carries no preference', () => {
    const { result } = renderHook(() => useLandingFormPreference(), {
      initialStore: { mode: AppMode.ASTROPHYSICS },
    });

    expect(result.current.landingFormUrl).toBe('/');
  });

  test('no longer consults localStorage for the last used form', () => {
    localStorage.setItem('last-landing-form', 'classic');

    const { result } = renderHook(() => useLandingFormPreference(), {
      initialStore: { mode: AppMode.ASTROPHYSICS },
    });

    expect(result.current.landingFormUrl).toBe('/');
  });

  test('lets an explicit Classic or Paper account preference outrank the stored form', () => {
    mocks.useSession.mockReturnValue({ isAuthenticated: true });
    mocks.useSettings.mockReturnValue({ settings: { [UserDataKeys.HOMEPAGE]: LandingFormPreference.Paper } });

    const { result } = renderHook(() => useLandingFormPreference(), {
      initialStore: { mode: AppMode.ASTROPHYSICS, landingForm: 'classic' },
    });

    expect(result.current.landingFormUrl).toBe('/paper-form');
  });

  test('keeps the stored classic form for a signed-in user on the default Modern Form setting', () => {
    mocks.useSession.mockReturnValue({ isAuthenticated: true });
    mocks.useSettings.mockReturnValue({ settings: { [UserDataKeys.HOMEPAGE]: LandingFormPreference.Modern } });

    const { result } = renderHook(() => useLandingFormPreference(), {
      initialStore: { mode: AppMode.ASTROPHYSICS, landingForm: 'classic' },
    });

    expect(result.current.landingFormUrl).toBe('/classic-form');
  });

  test('falls through to the stored form when the account preference is Auto', () => {
    mocks.useSession.mockReturnValue({ isAuthenticated: true });
    mocks.useSettings.mockReturnValue({ settings: { [UserDataKeys.HOMEPAGE]: LandingFormPreference.Auto } });

    const { result } = renderHook(() => useLandingFormPreference(), {
      initialStore: { mode: AppMode.ASTROPHYSICS, landingForm: 'paper' },
    });

    expect(result.current.landingFormUrl).toBe('/paper-form');
  });

  describe('outside Astrophysics', () => {
    const nonAstroModes = [
      AppMode.GENERAL,
      AppMode.HELIOPHYSICS,
      AppMode.PLANET_SCIENCE,
      AppMode.EARTH_SCIENCE,
      AppMode.BIO_PHYSICAL,
    ];

    test.each(nonAstroModes)('ignores a stored classic preference in %s mode', (mode) => {
      const { result } = renderHook(() => useLandingFormPreference(), {
        initialStore: { mode, landingForm: 'classic' },
      });

      expect(result.current.landingFormUrl).toBe('/');
    });

    test.each(nonAstroModes)('ignores an explicit Classic account preference in %s mode', (mode) => {
      mocks.useSession.mockReturnValue({ isAuthenticated: true });
      mocks.useSettings.mockReturnValue({ settings: { [UserDataKeys.HOMEPAGE]: LandingFormPreference.Classic } });

      const { result } = renderHook(() => useLandingFormPreference(), {
        initialStore: { mode, landingForm: 'classic' },
      });

      expect(result.current.landingFormUrl).toBe('/');
    });
  });
});
