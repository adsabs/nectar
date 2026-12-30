import { test, expect } from '../../fixtures/nectar.fixture';
import type { Page } from '@playwright/test';
import { ClassicFormPage } from '../../pages/classic-form.page';
import { resolveLegacyHashRoute } from '../../../src/lib/legacyRoutes';

const LEGACY_ABS_HASH = '#abs/2019ApJ...879...45K/abstract';
const SETTLE_MS = 2000;

type NavigationTrace = {
  landingRedirects: string[];
  landingStatuses: number[];
  documentPaths: string[];
};

const isLandingRequest = (url: string, nectarUrl: string): boolean => {
  if (!url.startsWith(nectarUrl)) {
    return false;
  }
  return new URL(url).pathname === '/';
};

const traceNavigations = (page: Page, nectarUrl: string): NavigationTrace => {
  const trace: NavigationTrace = { landingRedirects: [], landingStatuses: [], documentPaths: [] };
  page.on('response', (response) => {
    if (response.request().resourceType() !== 'document') {
      return;
    }
    const url = response.url();
    trace.documentPaths.push(url.replace(nectarUrl, ''));
    if (isLandingRequest(url, nectarUrl)) {
      trace.landingStatuses.push(response.status());
      if (response.status() === 307) {
        trace.landingRedirects.push(response.headers()['location'] ?? '');
      }
    }
  });
  return trace;
};

test.use({ viewport: { width: 1280, height: 800 } });

test.describe('landing form preference', () => {
  test.beforeEach(async ({ homePage, resetStub }) => {
    await homePage.clearCookies();
    await resetStub();
    await homePage.addSessionCookie('anonymous-session');
    await homePage.setScenarioHeader('bootstrap-anonymous');
  });

  test('a typed / honors a stored Classic preference', async ({ page, classicFormPage, homePage, nectarUrl }) => {
    await classicFormPage.goto();
    await expect(classicFormPage.activeTab).toHaveAttribute('value', 'classic-form');

    const trace = traceNavigations(page, nectarUrl);
    await homePage.goto();

    await expect(page).toHaveURL(`${nectarUrl}/classic-form`);
    await expect(classicFormPage.activeTab).toHaveAttribute('value', 'classic-form');
    expect(trace.landingRedirects).toEqual(['/classic-form']);
  });

  test('Back to / after searching from the Classic form lands on Classic', async ({
    page,
    classicFormPage,
    homePage,
    nectarUrl,
  }) => {
    await homePage.goto();
    await expect(page).toHaveURL(`${nectarUrl}/`);

    await classicFormPage.goto();
    await expect(classicFormPage.activeTab).toHaveAttribute('value', 'classic-form');

    await classicFormPage.authorInput.fill('Kurtz, M');
    await classicFormPage.submitButton.click();
    await page.waitForURL(/\/search/, { timeout: 20000 });

    await page.goBack();
    await expect(page).toHaveURL(`${nectarUrl}/classic-form`);

    await page.goBack();
    await expect(page).toHaveURL(`${nectarUrl}/classic-form`);
    await expect(classicFormPage.activeTab).toHaveAttribute('value', 'classic-form');
  });

  test('the Modern Form tab lands on Modern and stays there', async ({
    page,
    classicFormPage,
    homePage,
    nectarUrl,
  }) => {
    await classicFormPage.goto();
    await expect(classicFormPage.activeTab).toHaveAttribute('value', 'classic-form');

    await classicFormPage.modernFormTab.click();
    await expect(page).toHaveURL(`${nectarUrl}/?form=modern`);
    await expect(homePage.activeTab).toHaveAttribute('value', 'modern-form');

    await page.waitForTimeout(SETTLE_MS);
    await expect(page).toHaveURL(`${nectarUrl}/?form=modern`);
    await expect(homePage.activeTab).toHaveAttribute('value', 'modern-form');

    const trace = traceNavigations(page, nectarUrl);
    await homePage.goto();

    await expect(page).toHaveURL(`${nectarUrl}/`);
    await expect(homePage.activeTab).toHaveAttribute('value', 'modern-form');
    expect(trace.landingStatuses).toEqual([200]);
    expect(trace.landingRedirects).toEqual([]);
  });

  test('?home=1 reaches Modern despite a stored Classic preference', async ({
    page,
    classicFormPage,
    homePage,
    nectarUrl,
  }) => {
    await classicFormPage.goto();
    await expect(classicFormPage.activeTab).toHaveAttribute('value', 'classic-form');

    const trace = traceNavigations(page, nectarUrl);
    await homePage.gotoWithParams('?home=1');

    await expect(page).toHaveURL(`${nectarUrl}/?home=1`);
    await expect(homePage.activeTab).toHaveAttribute('value', 'modern-form');
    expect(trace.landingStatuses).toEqual([200]);
    expect(trace.landingRedirects).toEqual([]);
  });

  test('a discipline deep link is not hijacked by a stored Classic preference', async ({
    page,
    classicFormPage,
    homePage,
    nectarUrl,
  }) => {
    await classicFormPage.goto();
    await expect(classicFormPage.activeTab).toHaveAttribute('value', 'classic-form');

    const trace = traceNavigations(page, nectarUrl);
    await page.goto(`${nectarUrl}/earth`);

    await expect(homePage.earthScienceBackdrop).toBeVisible();
    expect(new URL(page.url()).pathname).toBe('/');
    expect(trace.landingStatuses).toEqual([200]);
    expect(trace.landingRedirects).toEqual([]);
  });

  test('reloading after a discipline deep link stays on Modern', async ({
    page,
    classicFormPage,
    homePage,
    nectarUrl,
  }) => {
    await classicFormPage.goto();
    await expect(classicFormPage.activeTab).toHaveAttribute('value', 'classic-form');
    await page.goto(`${nectarUrl}/earth`);
    await expect(homePage.earthScienceBackdrop).toBeVisible();

    const trace = traceNavigations(page, nectarUrl);
    await page.reload();

    await expect(homePage.earthScienceBackdrop).toBeVisible();
    expect(new URL(page.url()).pathname).toBe('/');
    expect(trace.landingRedirects).toEqual([]);
  });

  test('an unrecognised forceMode still honors the stored Classic preference', async ({
    page,
    classicFormPage,
    homePage,
    nectarUrl,
  }) => {
    await classicFormPage.goto();
    await expect(classicFormPage.activeTab).toHaveAttribute('value', 'classic-form');

    const trace = traceNavigations(page, nectarUrl);
    await homePage.gotoWithParams('?forceMode=garbage');

    expect(new URL(page.url()).pathname).toBe('/classic-form');
    expect(trace.landingRedirects).toEqual(['/classic-form?forceMode=garbage']);
  });

  test('the Classic field snapshot survives arriving by redirect', async ({
    page,
    classicFormPage,
    homePage,
    nectarUrl,
  }) => {
    await classicFormPage.goto();
    await classicFormPage.authorInput.fill('Kurtz, M');
    await classicFormPage.submitButton.click();
    await page.waitForURL(/\/search/, { timeout: 20000 });

    const trace = traceNavigations(page, nectarUrl);
    await homePage.goto();

    await expect(page).toHaveURL(`${nectarUrl}/classic-form`);
    expect(trace.landingRedirects).toEqual(['/classic-form']);
    await expect(classicFormPage.authorInput).toHaveValue('Kurtz, M');
  });

  test('the preference survives a simulated browser restart', async ({ browser, classicFormPage, nectarUrl }) => {
    await classicFormPage.goto();
    await expect(classicFormPage.activeTab).toHaveAttribute('value', 'classic-form');

    const storageState = await classicFormPage.storageState();
    const landingFormCookie = storageState.cookies.find((cookie) => cookie.name === 'scix_landing_form');
    expect(landingFormCookie?.value).toBe('classic');
    expect(landingFormCookie?.sameSite).toBe('Strict');
    expect(landingFormCookie?.expires).toBeGreaterThan(Date.now() / 1000 + 364 * 24 * 60 * 60);

    const restarted = await browser.newContext({ storageState });
    try {
      const restartedPage = await restarted.newPage();
      const restartedClassicForm = new ClassicFormPage(restartedPage, restarted, nectarUrl);
      const trace = traceNavigations(restartedPage, nectarUrl);
      await restartedPage.goto(`${nectarUrl}/`, { waitUntil: 'networkidle' });

      await expect(restartedPage).toHaveURL(`${nectarUrl}/classic-form`);
      expect(trace.landingRedirects).toEqual(['/classic-form']);

      await restartedPage.waitForTimeout(3000);
      await expect(restartedPage).toHaveURL(`${nectarUrl}/classic-form`);
      await expect(restartedClassicForm.activeTab).toHaveAttribute('value', 'classic-form');
    } finally {
      await restarted.close();
    }
  });

  test('a legacy BBB hash link to / resolves through the redirect hop', async ({
    page,
    classicFormPage,
    nectarUrl,
  }) => {
    await classicFormPage.goto();
    await expect(classicFormPage.activeTab).toHaveAttribute('value', 'classic-form');

    const trace = traceNavigations(page, nectarUrl);
    await page.goto(`${nectarUrl}/${LEGACY_ABS_HASH}`);

    const legacyTarget = resolveLegacyHashRoute(LEGACY_ABS_HASH);
    expect(legacyTarget).toBeTruthy();

    await expect(page).toHaveURL(/\/abs\/[^/]+\/abstract$/, { timeout: 30_000 });
    expect(trace.landingRedirects).toEqual(['/classic-form']);
    expect(trace.documentPaths).toContain(legacyTarget);
  });
});
