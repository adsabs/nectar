import { test, expect } from '../../fixtures/nectar.fixture';
import { extractCookie } from '../../fixtures/helpers';
import { landedUrl } from '../../fixtures/navigation';

test.describe('Session Bootstrap (Suite B)', () => {
  test.beforeEach(async ({ searchPage, resetStub }) => {
    await searchPage.clearCookies();
    await resetStub();
  });

  test('B1: Cold start creates sidecar session with cookie rewrite', async ({ searchPage }) => {
    await searchPage.addSessionCookie('seed-session');
    await searchPage.setScenarioHeader('bootstrap-rotated-cookie');

    const response = await searchPage.goto();

    expect(response, 'navigation returned no response').not.toBeNull();
    expect(response?.status()).toBe(200);

    const setCookieHeader = response?.headers()['set-cookie'];
    const adsSessionCookie = extractCookie(setCookieHeader, 'ads_session');

    if (adsSessionCookie) {
      expect(adsSessionCookie).toContain('SameSite=Lax');
      expect(adsSessionCookie).not.toContain('Domain=');
    }

    const cookies = await searchPage.getCookies();
    expect(cookies.find((c) => c.name === 'ads_session')).toBeDefined();
    expect(cookies.find((c) => c.name === 'scix_session')).toBeDefined();
  });

  test('B2: Fast path skips redundant Set-Cookie when unchanged', async ({ searchPage }) => {
    await searchPage.addSessionCookie('unchanged-session');
    await searchPage.setScenarioHeader('bootstrap-unchanged-cookie');

    const response = await searchPage.goto();

    expect(response, 'navigation returned no response').not.toBeNull();
    expect(response?.status()).toBe(200);

    const setCookieHeader = response?.headers()['set-cookie'];
    const adsSessionCookie = extractCookie(setCookieHeader, 'ads_session');
    expect(adsSessionCookie).toBeUndefined();
  });

  test('B3: Force refresh via header triggers bootstrap even with valid session', async ({
    page,
    searchPage,
    resetStub,
    request,
  }) => {
    await searchPage.addSessionCookie('valid-session');
    await searchPage.goto();

    await resetStub();

    await page.setExtraHTTPHeaders({ 'x-refresh-token': '1' });
    await searchPage.gotoWithParams('?_refresh=1', { waitUntil: 'load' });
    await page.waitForLoadState('networkidle');

    const stubUrl = process.env.STUB_URL || 'http://127.0.0.1:18080';
    const response = await request.get(`${stubUrl}/__test__/calls`);
    const data = await response.json();

    expect(data.count).toBeGreaterThan(0);
    expect(data.calls.some((call: { endpoint: string }) => call.endpoint === '/accounts/bootstrap')).toBe(true);
  });

  test('B4: Bootstrap failure redirects to home with notify param', async ({ searchPage }) => {
    await searchPage.addSessionCookie('test-session');
    await searchPage.setScenarioHeader('bootstrap-failure');

    const landed = landedUrl(await searchPage.goto({ waitUntil: 'load' }));

    expect(landed.pathname).toBe('/');
    expect(landed.searchParams.get('notify')).toBe('api-connect-failed');
  });
});
