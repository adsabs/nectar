import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { createStore } from '@/store/store';
import { readPrefsCookie } from '@/utils/common/prefs-cookie';
import { APP_DEFAULTS } from '@/config';
import { NumPerPageType } from '@/types';

describe('search slice — preview toggle reset semantics', () => {
  let store: ReturnType<typeof createStore>;

  beforeEach(() => {
    store = createStore();
  });

  test('keeps showAbstracts and showHighlights on across refinements of the same search', () => {
    store.getState().resetPreviewTogglesForQuery('star');

    store.getState().toggleShowAbstracts();
    store.getState().toggleShowHighlights();
    expect(store.getState().showAbstracts).toBe(true);
    expect(store.getState().showHighlights).toBe(true);

    store.getState().resetPreviewTogglesForQuery('star');
    expect(store.getState().showAbstracts).toBe(true);
    expect(store.getState().showHighlights).toBe(true);
  });

  test('resets both toggles when a new search (different query text) starts', () => {
    store.getState().resetPreviewTogglesForQuery('star');
    store.getState().toggleShowAbstracts();
    store.getState().toggleShowHighlights();

    store.getState().resetPreviewTogglesForQuery('galaxy');
    expect(store.getState().showAbstracts).toBe(false);
    expect(store.getState().showHighlights).toBe(false);
  });
});

describe('search slice — setNumPerPage writes scix_prefs', () => {
  let store: ReturnType<typeof createStore>;

  beforeEach(() => {
    document.cookie = 'scix_prefs=; Max-Age=0; Path=/';
    store = createStore();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  test('adds numPerPage to the cookie and keeps mode and searchMode', () => {
    const seeded = encodeURIComponent(JSON.stringify({ mode: 'ASTROPHYSICS', searchMode: 'ADS_COMPAT' }));
    document.cookie = `scix_prefs=${seeded}; Path=/`;

    store.getState().setNumPerPage(50);

    expect(store.getState().numPerPage).toBe(50);
    expect(readPrefsCookie()).toEqual({ mode: 'ASTROPHYSICS', searchMode: 'ADS_COMPAT', numPerPage: 50 });
  });

  test('updates state before a throwing cookie access propagates', () => {
    vi.spyOn(document, 'cookie', 'get').mockImplementation(() => {
      throw new DOMException('cookie access blocked', 'SecurityError');
    });

    expect(() => store.getState().setNumPerPage(50)).toThrow('cookie access blocked');
    expect(store.getState().numPerPage).toBe(50);
  });

  test('writes the store fallback when the value is not a valid page size', () => {
    store.getState().setNumPerPage(50);

    store.getState().setNumPerPage(7 as NumPerPageType);

    expect(store.getState().numPerPage).toBe(APP_DEFAULTS.RESULT_PER_PAGE);
    expect(readPrefsCookie().numPerPage).toBe(APP_DEFAULTS.RESULT_PER_PAGE);
  });
});

describe('search slice — setNumPerPage without a document', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  test('updates state and does not throw when document is undefined', () => {
    const store = createStore();
    vi.stubGlobal('document', undefined);

    expect(() => store.getState().setNumPerPage(50)).not.toThrow();
    expect(store.getState().numPerPage).toBe(50);
  });
});
