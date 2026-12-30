import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { APP_STORAGE_KEY, backfillNumPerPagePref, createStore, mergePersistedState } from '@/store/store';
import { AppState } from '@/store';
import { ORCID_MODE_TIMEOUT } from '@/config';
import mockOrcidUser from '@/mocks/responses/orcid/exchangeOAuthCode.json';
import { IUserData } from '@/api/user/types';
import { readPrefsCookie, SciXPrefs } from '@/utils/common/prefs-cookie';

const seededUser: IUserData = {
  username: 'test@example.com',
  access_token: 'seeded-token',
  anonymous: false,
  expires_at: '9999999999999999',
};

const persistedUser: IUserData = {
  username: 'test@example.com',
  access_token: 'persisted-token',
  anonymous: false,
  expires_at: '9999999999999999',
};

describe('mergePersistedState', () => {
  test('silently clears stale orcid mode from persisted state', () => {
    const currentState = createStore().getState();
    const persistedState = {
      orcid: {
        isAuthenticated: true,
        user: mockOrcidUser,
        active: true,
        lastActivityAt: Date.now() - (ORCID_MODE_TIMEOUT + 1000),
      },
    };

    const merged = mergePersistedState(persistedState, currentState);

    expect(merged.orcid.active).toBe(false);
    expect(merged.orcid.lastActivityAt).toBeNull();
    // rest of orcid state (auth/user) is untouched by expiry cleanup
    expect(merged.orcid.isAuthenticated).toBe(true);
    expect(merged.orcid.user).toEqual(mockOrcidUser);
  });

  test('leaves fresh orcid mode from persisted state alone', () => {
    const currentState = createStore().getState();
    const persistedState = {
      orcid: {
        isAuthenticated: true,
        user: mockOrcidUser,
        active: true,
        lastActivityAt: Date.now() - 1000,
      },
    };

    const merged = mergePersistedState(persistedState, currentState);

    expect(merged.orcid.active).toBe(true);
    expect(merged.orcid.lastActivityAt).toBe(persistedState.orcid.lastActivityAt);
  });

  test('leaves inactive persisted orcid mode alone', () => {
    const currentState = createStore().getState();
    const persistedState: Partial<AppState> = {
      orcid: {
        isAuthenticated: false,
        user: null,
        active: false,
        lastActivityAt: null,
      },
    };

    const merged = mergePersistedState(persistedState, currentState);

    expect(merged.orcid.active).toBe(false);
    expect(merged.orcid.lastActivityAt).toBeNull();
  });

  test('clears active mode persisted before lastActivityAt existed (missing key)', () => {
    const currentState = createStore().getState();
    // legacy shape: no lastActivityAt key at all, as would come from JSON
    // parsed out of localStorage predating this field
    const persistedState = {
      orcid: { isAuthenticated: true, user: mockOrcidUser, active: true },
    } as unknown as Partial<AppState>;

    const merged = mergePersistedState(persistedState, currentState);

    expect(merged.orcid.active).toBe(false);
    expect(merged.orcid.lastActivityAt).toBeNull();
  });

  test('clears active mode with an explicit null lastActivityAt', () => {
    const currentState = createStore().getState();
    const persistedState: Partial<AppState> = {
      orcid: { isAuthenticated: true, user: mockOrcidUser, active: true, lastActivityAt: null },
    };

    const merged = mergePersistedState(persistedState, currentState);

    expect(merged.orcid.active).toBe(false);
    expect(merged.orcid.lastActivityAt).toBeNull();
  });

  test('ignores a persisted null user so the seeded session survives', () => {
    const currentState = createStore({ user: seededUser }).getState();
    const persistedState = { user: null } as unknown as Partial<AppState>;

    const merged = mergePersistedState(persistedState, currentState);

    expect(merged.user).toEqual(seededUser);
  });

  test('keeps a valid persisted user over the seeded session', () => {
    const currentState = createStore({ user: seededUser }).getState();
    const persistedState: Partial<AppState> = { user: persistedUser };

    const merged = mergePersistedState(persistedState, currentState);

    expect(merged.user).toEqual(persistedUser);
  });
});

describe('backfillNumPerPagePref', () => {
  const seedCookie = (prefs: SciXPrefs) => {
    document.cookie = `scix_prefs=${encodeURIComponent(JSON.stringify(prefs))}; Path=/`;
  };
  const rehydrated = (numPerPage: unknown): AppState => ({ ...createStore().getState(), numPerPage } as AppState);

  beforeEach(() => {
    document.cookie = 'scix_prefs=; Max-Age=0; Path=/';
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  test('backfills a missing cookie key from rehydrated state and keeps other keys', () => {
    seedCookie({ mode: 'ASTROPHYSICS' });

    backfillNumPerPagePref(rehydrated(50));

    expect(readPrefsCookie()).toEqual({ mode: 'ASTROPHYSICS', numPerPage: 50 });
  });

  test('overwrites a cookie value that disagrees with rehydrated state', () => {
    seedCookie({ mode: 'ASTROPHYSICS', numPerPage: 25 });

    backfillNumPerPagePref(rehydrated(50));

    expect(readPrefsCookie()).toEqual({ mode: 'ASTROPHYSICS', numPerPage: 50 });
  });

  test('leaves the cookie alone when the rehydrated value is not a valid page size', () => {
    seedCookie({ mode: 'ASTROPHYSICS', numPerPage: 25 });

    backfillNumPerPagePref(rehydrated(7));
    backfillNumPerPagePref(rehydrated('50'));

    expect(readPrefsCookie()).toEqual({ mode: 'ASTROPHYSICS', numPerPage: 25 });
  });

  test('does not rewrite the cookie when it already holds the rehydrated value', () => {
    seedCookie({ mode: 'ASTROPHYSICS', numPerPage: 50 });
    const cookieWrite = vi.spyOn(document, 'cookie', 'set');

    backfillNumPerPagePref(rehydrated(50));
    expect(cookieWrite).not.toHaveBeenCalled();

    backfillNumPerPagePref(rehydrated(25));
    expect(cookieWrite).toHaveBeenCalledTimes(1);
  });

  test('replaces a JSON null cookie instead of throwing', () => {
    document.cookie = 'scix_prefs=null; Path=/';

    expect(() => backfillNumPerPagePref(rehydrated(50))).not.toThrow();
    expect(readPrefsCookie()).toEqual({ numPerPage: 50 });
  });

  test('leaves the cookie alone when rehydration produced no state', () => {
    seedCookie({ mode: 'ASTROPHYSICS', numPerPage: 25 });

    backfillNumPerPagePref(undefined);

    expect(readPrefsCookie()).toEqual({ mode: 'ASTROPHYSICS', numPerPage: 25 });
  });
});

describe('persist rehydration with persist enabled', () => {
  beforeEach(() => {
    vi.stubEnv('NODE_ENV', 'development');
    window.localStorage.clear();
    document.cookie = 'scix_prefs=; Max-Age=0; Path=/';
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    window.localStorage.clear();
  });

  test('backfills the cookie from localStorage over a disagreeing cookie value', () => {
    document.cookie = `scix_prefs=${encodeURIComponent(
      JSON.stringify({ mode: 'ASTROPHYSICS', numPerPage: 25 }),
    )}; Path=/`;
    window.localStorage.setItem(APP_STORAGE_KEY, JSON.stringify({ state: { numPerPage: 50 }, version: 0 }));

    const store = createStore();

    expect(store.getState().numPerPage).toBe(50);
    expect(readPrefsCookie()).toEqual({ mode: 'ASTROPHYSICS', numPerPage: 50 });
  });

  test('persists the same localStorage keys as before', () => {
    const store = createStore();

    store.getState().setNumPerPage(50);

    const payload = JSON.parse(window.localStorage.getItem(APP_STORAGE_KEY) ?? '{}') as { state: Partial<AppState> };
    expect(Object.keys(payload.state).sort()).toEqual(['mode', 'numPerPage', 'orcid', 'settings', 'user']);
    expect(payload.state.numPerPage).toBe(50);
  });
});
