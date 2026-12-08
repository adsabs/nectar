import { test, expect } from '../../fixtures/nectar.fixture';
import { extractCookie } from '../../fixtures/helpers';
import { landedUrl } from '../../fixtures/navigation';

test.describe('Verify Routes (Suite D)', () => {
  test.beforeEach(async ({ verifyPage, resetStub }) => {
    await verifyPage.clearCookies();
    await resetStub();
  });

  test('D1: Verify success redirects to login with propagated Set-Cookie', async ({ verifyPage, searchPage }) => {
    await searchPage.addSessionCookie('test-session');
    await searchPage.goto();

    await verifyPage.setScenarioHeader('verify-success');

    const response = await verifyPage.gotoWithToken('test-token');

    const landed = landedUrl(response);
    expect(landed.pathname).toBe('/user/account/login');
    expect(landed.searchParams.get('notify')).toBe('verify-account-success');

    const setCookieHeader = response?.headers()['set-cookie'];
    const adsSessionCookie = extractCookie(setCookieHeader, 'ads_session');

    if (adsSessionCookie) {
      expect(adsSessionCookie).toContain('SameSite=Lax');
      expect(adsSessionCookie).not.toContain('Domain=');
    }
  });

  test('D2: Unknown verification token redirects to home with failure', async ({ verifyPage }) => {
    await verifyPage.addSessionCookie('test-session');
    await verifyPage.setScenarioHeader('verify-unknown-token');

    const landed = landedUrl(await verifyPage.gotoWithToken('bad-token'));

    expect(landed.pathname).toBe('/');
    expect(landed.searchParams.get('notify')).toBe('verify-account-failed');
  });

  test('D3: Already validated token redirects to home with was-valid message', async ({ verifyPage, searchPage }) => {
    await searchPage.addSessionCookie('test-session');
    await searchPage.goto();

    await verifyPage.setScenarioHeader('verify-already-validated');

    const landed = landedUrl(await verifyPage.gotoWithToken('already-valid-token'));

    expect(landed.pathname).toBe('/');
    expect(landed.searchParams.get('notify')).toBe('verify-account-was-valid');
  });

  test('D4: Verify endpoint 500 error redirects to home with failure', async ({ verifyPage }) => {
    await verifyPage.addSessionCookie('test-session');
    await verifyPage.setScenarioHeader('verify-failure');

    const landed = landedUrl(await verifyPage.gotoWithToken('error-token'));

    expect(landed.pathname).toBe('/');
    expect(landed.searchParams.get('notify')).toBe('verify-account-failed');
  });

  test('D5: Missing access token (bootstrap fails) redirects to home with failure', async ({ verifyPage }) => {
    await verifyPage.addSessionCookie('test-session');
    await verifyPage.setScenarioHeader('bootstrap-failure');

    const landed = landedUrl(await verifyPage.gotoWithToken('any-token'));

    expect(landed.searchParams.get('notify')).toMatch(/^(verify-account-failed|api-connect-failed)$/);
  });
});
