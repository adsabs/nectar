import { Page } from '@playwright/test';
import { test, expect } from '../../fixtures/nectar.fixture';

const waitForSettledQuery = (page: Page, query: string) =>
  page.waitForURL(
    (url) => url.pathname === '/search' && url.searchParams.get('q') === query && url.searchParams.has('d'),
  );

const LEGACY_CACHE_DB = 'keyval-store';

const indexedDbNames = (page: Page) => page.evaluate(async () => (await indexedDB.databases()).map((db) => db.name));

const seedIndexedDb = (page: Page, name: string) =>
  page.evaluate(
    (dbName) =>
      new Promise<void>((resolve, reject) => {
        const request = indexedDB.open(dbName);
        request.onsuccess = () => {
          request.result.close();
          resolve();
        };
        request.onerror = () => reject(request.error);
      }),
    name,
  );

const documentUrlOf = (page: Page) =>
  page.evaluate(() => (performance.getEntriesByType('navigation')[0] as PerformanceNavigationTiming).name);

test.describe('No caching across the anonymous/authenticated boundary', () => {
  test.beforeEach(async ({ searchResultsPage, resetStub }) => {
    await searchResultsPage.clearCookies();
    await resetStub();
    await searchResultsPage.addSessionCookie('anonymous-session');
    await searchResultsPage.setScenarioViaRoute('bootstrap-anonymous');
  });

  test('login from the navbar arrives at next by a full document load', async ({
    page,
    searchResultsPage,
    loginPage,
  }) => {
    test.setTimeout(90_000);

    await searchResultsPage.gotoQuery('star');
    await waitForSettledQuery(page, 'star');
    await expect(searchResultsPage.resultRows).toHaveCount(10);

    await searchResultsPage.clickAccountMenuItem('login');
    await expect(page).toHaveURL(/\/user\/account\/login\?next=/);

    await loginPage.fillCredentials('test@example.com', 'password123');
    await loginPage.mockLoginSuccess();
    await page.evaluate(() => {
      (window as unknown as { __preLoginDocument?: boolean }).__preLoginDocument = true;
    });
    await loginPage.submit();

    await waitForSettledQuery(page, 'star');
    await expect(searchResultsPage.resultRows).toHaveCount(10);

    const sentinelSurvived = await page.evaluate(
      () => (window as unknown as { __preLoginDocument?: boolean }).__preLoginDocument === true,
    );
    expect(sentinelSurvived).toBe(false);

    const landed = new URL(await documentUrlOf(page));
    expect(landed.pathname).toBe('/search');
    expect(landed.searchParams.get('q')).toBe('star');
  });

  test('a search run while anonymous is re-fetched after logging in', async ({
    page,
    searchResultsPage,
    loginPage,
  }) => {
    test.setTimeout(120_000);

    await searchResultsPage.gotoQuery('star');
    await waitForSettledQuery(page, 'star');
    await expect(searchResultsPage.resultRows).toHaveCount(10);

    await searchResultsPage.search('galaxy');
    await waitForSettledQuery(page, 'galaxy');
    await expect(searchResultsPage.resultRows).toHaveCount(10);

    await seedIndexedDb(page, LEGACY_CACHE_DB);
    expect(await indexedDbNames(page)).toContain(LEGACY_CACHE_DB);

    await searchResultsPage.clickAccountMenuItem('login');
    await expect(page).toHaveURL(/\/user\/account\/login\?next=/);

    await loginPage.fillCredentials('test@example.com', 'password123');
    await loginPage.mockLoginSuccess();
    await loginPage.submit();

    await waitForSettledQuery(page, 'galaxy');
    await expect(searchResultsPage.resultRows).toHaveCount(10);

    await expect.poll(() => indexedDbNames(page)).not.toContain(LEGACY_CACHE_DB);

    const starRequest = page.waitForRequest(
      (request) => {
        const url = new URL(request.url());
        return url.pathname === '/v1/search/query' && url.searchParams.get('q') === 'star';
      },
      { timeout: 10_000 },
    );

    await searchResultsPage.search('star');

    await starRequest;
    await waitForSettledQuery(page, 'star');
    await expect(searchResultsPage.resultRows).toHaveCount(10);
  });
});
