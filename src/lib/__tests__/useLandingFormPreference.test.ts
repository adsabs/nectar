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
  describe('non-Astrophysics modes', () => {
    const nonAstroModes = [
      AppMode.GENERAL,
      AppMode.HELIOPHYSICS,
      AppMode.PLANET_SCIENCE,
      AppMode.EARTH_SCIENCE,
      AppMode.BIO_PHYSICAL,
    ];

    test.each(nonAstroModes)('honors an explicit Classic preference in %s mode', (mode) => {
      const result = getLandingFormUrl({
        isAuthenticated: true,
        userPreference: LandingFormPreference.Classic,
        lastUsedForm: null,
        mode,
      });
      expect(result).toBe('/classic-form');
    });

    test.each(nonAstroModes)('honors a stored last-used form in %s mode', (mode) => {
      const result = getLandingFormUrl({
        isAuthenticated: false,
        userPreference: undefined,
        lastUsedForm: 'paper',
        mode,
      });
      expect(result).toBe('/paper-form');
    });

    test.each(nonAstroModes)('still defaults to "/" with no preference in %s mode', (mode) => {
      const result = getLandingFormUrl({
        isAuthenticated: false,
        userPreference: undefined,
        lastUsedForm: null,
        mode,
      });
      expect(result).toBe('/');
    });
  });

  describe('Astrophysics mode - authenticated users', () => {
    test('returns classic form URL when preference is Classic Form', () => {
      const result = getLandingFormUrl({
        isAuthenticated: true,
        userPreference: LandingFormPreference.Classic,
        lastUsedForm: null,
        mode: AppMode.ASTROPHYSICS,
      });
      expect(result).toBe('/classic-form');
    });

    test('returns paper form URL when preference is Paper Form', () => {
      const result = getLandingFormUrl({
        isAuthenticated: true,
        userPreference: LandingFormPreference.Paper,
        lastUsedForm: null,
        mode: AppMode.ASTROPHYSICS,
      });
      expect(result).toBe('/paper-form');
    });

    test('returns modern form URL when preference is Modern Form', () => {
      const result = getLandingFormUrl({
        isAuthenticated: true,
        userPreference: LandingFormPreference.Modern,
        lastUsedForm: null,
        mode: AppMode.ASTROPHYSICS,
      });
      expect(result).toBe('/');
    });

    test('uses localStorage when preference is Auto', () => {
      const result = getLandingFormUrl({
        isAuthenticated: true,
        userPreference: LandingFormPreference.Auto,
        lastUsedForm: 'classic',
        mode: AppMode.ASTROPHYSICS,
      });
      expect(result).toBe('/classic-form');
    });

    test('falls back to modern form when Auto and no localStorage', () => {
      const result = getLandingFormUrl({
        isAuthenticated: true,
        userPreference: LandingFormPreference.Auto,
        lastUsedForm: null,
        mode: AppMode.ASTROPHYSICS,
      });
      expect(result).toBe('/');
    });
  });

  describe('Astrophysics mode - unauthenticated users', () => {
    test('uses localStorage for last used form', () => {
      const result = getLandingFormUrl({
        isAuthenticated: false,
        userPreference: undefined,
        lastUsedForm: 'paper',
        mode: AppMode.ASTROPHYSICS,
      });
      expect(result).toBe('/paper-form');
    });

    test('falls back to modern form when no localStorage', () => {
      const result = getLandingFormUrl({
        isAuthenticated: false,
        userPreference: undefined,
        lastUsedForm: null,
        mode: AppMode.ASTROPHYSICS,
      });
      expect(result).toBe('/');
    });

    test('ignores user preference when not authenticated', () => {
      const result = getLandingFormUrl({
        isAuthenticated: false,
        userPreference: LandingFormPreference.Classic,
        lastUsedForm: 'paper',
        mode: AppMode.ASTROPHYSICS,
      });
      expect(result).toBe('/paper-form');
    });
  });

  describe('edge cases', () => {
    test('handles undefined userPreference for authenticated user', () => {
      const result = getLandingFormUrl({
        isAuthenticated: true,
        userPreference: undefined,
        lastUsedForm: 'classic',
        mode: AppMode.ASTROPHYSICS,
      });
      expect(result).toBe('/classic-form');
    });

    test('handles invalid userPreference by falling back to the stored form', () => {
      const result = getLandingFormUrl({
        isAuthenticated: true,
        userPreference: 'Invalid Preference' as LandingFormPreference,
        lastUsedForm: 'paper',
        mode: AppMode.ASTROPHYSICS,
      });
      expect(result).toBe('/paper-form');
    });

    test('returns "/" when everything is empty/null', () => {
      const result = getLandingFormUrl({
        isAuthenticated: false,
        userPreference: undefined,
        lastUsedForm: null,
        mode: AppMode.ASTROPHYSICS,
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

  test('resolves the url from the session-backed store value', () => {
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

  test('lets an explicit account preference outrank the session value', () => {
    mocks.useSession.mockReturnValue({ isAuthenticated: true });
    mocks.useSettings.mockReturnValue({ settings: { [UserDataKeys.HOMEPAGE]: LandingFormPreference.Modern } });

    const { result } = renderHook(() => useLandingFormPreference(), {
      initialStore: { mode: AppMode.ASTROPHYSICS, landingForm: 'classic' },
    });

    expect(result.current.landingFormUrl).toBe('/');
  });

  test('falls through to the session value when the account preference is Auto', () => {
    mocks.useSession.mockReturnValue({ isAuthenticated: true });
    mocks.useSettings.mockReturnValue({ settings: { [UserDataKeys.HOMEPAGE]: LandingFormPreference.Auto } });

    const { result } = renderHook(() => useLandingFormPreference(), {
      initialStore: { mode: AppMode.ASTROPHYSICS, landingForm: 'paper' },
    });

    expect(result.current.landingFormUrl).toBe('/paper-form');
  });
});
