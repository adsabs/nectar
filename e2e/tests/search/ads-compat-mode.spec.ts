import { Page } from '@playwright/test';

import { expect, test } from '../../fixtures/nectar.fixture';
import { SearchResultsPage } from '../../pages/search-results.page';
import { stubSearchResults } from '../../fixtures/search-results';
import {
  ADS_COMPAT_FQ_DATABASE,
  ADS_COMPAT_FQ_ENTRY,
  ADS_COMPAT_SORT,
  ADS_COMPAT_URL_PARAM,
} from '../../../src/utils/common/search-mode-constants';

const QUERY = 'first_author:"goldsmith,m"';
const COMPAT_MODE_NAME = /ADS compat/i;
const SETTLE_MS = 3_000;
const STUB_ROWS = 25;

const VIEWPORTS = [
  { label: 'desktop', width: 1280, height: 800 },
  { label: 'mobile', width: 390, height: 844 },
] as const;

const expectPageParam = async (page: Page, expectedPage: string): Promise<void> => {
  await expect.poll(() => new URL(page.url()).searchParams.get('p'), { timeout: 15_000 }).toBe(expectedPage);
};

const expectQueryParam = async (page: Page, expectedQuery: string): Promise<void> => {
  await expect.poll(() => new URL(page.url()).searchParams.get('q'), { timeout: 15_000 }).toBe(expectedQuery);
};

const waitForPage = async (searchResultsPage: SearchResultsPage, expectedPage: string): Promise<void> => {
  await expect(searchResultsPage.pageSelectButton.first()).toContainText(new RegExp(`^${expectedPage} of \\S`), {
    timeout: 30_000,
  });
};

const readPrefsCookie = async (page: Page): Promise<Record<string, unknown>> => {
  const prefs = (await page.context().cookies()).find((c) => c.name === 'scix_prefs');
  return prefs ? (JSON.parse(decodeURIComponent(prefs.value)) as Record<string, unknown>) : {};
};

const expectCompatParams = (page: Page, expectedPage: string): void => {
  const params = new URL(page.url()).searchParams;
  expect(params.get(ADS_COMPAT_URL_PARAM)).toBe('1');
  expect(params.get('fq_database')).toBe(ADS_COMPAT_FQ_DATABASE);
  expect(params.getAll('fq')).toContain(ADS_COMPAT_FQ_ENTRY);
  expect(params.getAll('sort')).toEqual([...ADS_COMPAT_SORT]);
  expect(params.get('p')).toBe(expectedPage);
};

test.describe('ADS compatibility mode persistence', () => {
  test.beforeEach(async ({ page }) => {
    await stubSearchResults(page, STUB_ROWS);
  });

  test('a bookmarked /?ads_compat=1 submits a real compat search', async ({ page, homePage }) => {
    await homePage.goto();
    await homePage.chooseDiscipline('Astrophysics');
    await expect(homePage.searchModeDropdown).toBeVisible();

    await homePage.gotoWithParams(`?${ADS_COMPAT_URL_PARAM}=1`);
    await expect(homePage.searchModeDropdown).toContainText(COMPAT_MODE_NAME);

    await homePage.searchAndSubmit(QUERY);
    expectCompatParams(page, '1');
  });

  test('the legacy-ADS entry path enables compat with no prior discipline state', async ({ page, homePage }) => {
    await homePage.gotoWithParams(`?fromADS=true&${ADS_COMPAT_URL_PARAM}=1`);
    await expect(homePage.searchModeDropdown).toContainText(COMPAT_MODE_NAME);

    await homePage.searchAndSubmit(QUERY);
    expectCompatParams(page, '1');
  });

  test('visiting a /search URL with ads_compat=1 does not persist the mode', async ({
    page,
    homePage,
    searchResultsPage,
  }) => {
    await homePage.goto();
    await homePage.chooseDiscipline('Astrophysics');
    expect(await readPrefsCookie(page)).not.toHaveProperty('searchMode');

    await searchResultsPage.gotoWithParams(`?q=${encodeURIComponent(QUERY)}&p=1&${ADS_COMPAT_URL_PARAM}=1`);
    await expect(searchResultsPage.compatBadge).toBeVisible();
    await page.waitForTimeout(SETTLE_MS);

    expect(await readPrefsCookie(page)).not.toHaveProperty('searchMode');
  });

  test('selecting compat mode from the menu does persist it', async ({ page, homePage }) => {
    await homePage.goto();
    await homePage.chooseDiscipline('Astrophysics');
    await homePage.selectSearchMode(COMPAT_MODE_NAME);
    await page.waitForTimeout(SETTLE_MS);

    expect(await readPrefsCookie(page)).toMatchObject({ searchMode: 'ADS_COMPAT' });
  });

  test('compat mode survives Next, manual page select and Prev', async ({ page, homePage, searchResultsPage }) => {
    test.setTimeout(120_000);
    await homePage.goto();
    await homePage.chooseDiscipline('Astrophysics');
    await homePage.selectSearchMode(COMPAT_MODE_NAME);
    await expect(page).toHaveURL(new RegExp(`${ADS_COMPAT_URL_PARAM}=1`));

    await homePage.searchAndSubmit(QUERY);
    await waitForPage(searchResultsPage, '1');
    expectCompatParams(page, '1');

    await searchResultsPage.nextPageButton.first().click();
    await expectPageParam(page, '2');
    expectCompatParams(page, '2');

    await page.waitForTimeout(SETTLE_MS);
    await waitForPage(searchResultsPage, '2');
    expectCompatParams(page, '2');

    await searchResultsPage.gotoPage(5);
    await expectPageParam(page, '5');
    await waitForPage(searchResultsPage, '5');
    expectCompatParams(page, '5');

    await searchResultsPage.prevPageButton.first().click();
    await expectPageParam(page, '4');
    await waitForPage(searchResultsPage, '4');
    expectCompatParams(page, '4');

    await page.waitForTimeout(SETTLE_MS);
    expectCompatParams(page, '4');
  });

  test('compat mode survives a search submitted from the /search search bar', async ({
    page,
    homePage,
    searchResultsPage,
  }) => {
    await homePage.goto();
    await homePage.chooseDiscipline('Astrophysics');
    await homePage.selectSearchMode(COMPAT_MODE_NAME);
    await homePage.searchAndSubmit(QUERY);
    await waitForPage(searchResultsPage, '1');

    const nextQuery = 'author:"fermi,e"';
    await searchResultsPage.searchInput.fill(nextQuery);
    await expect(searchResultsPage.searchInput).toHaveValue(nextQuery);
    await page.keyboard.press('Escape');
    await searchResultsPage.searchSubmit.click();
    await expectQueryParam(page, nextQuery);
    expectCompatParams(page, '1');

    await page.waitForTimeout(SETTLE_MS);
    expectCompatParams(page, '1');
  });

  for (const { label, width, height } of VIEWPORTS) {
    test(`/search shows the read-only compat badge in compat mode (${label})`, async ({
      page,
      homePage,
      searchResultsPage,
    }) => {
      await page.setViewportSize({ width, height });
      await homePage.goto();
      await homePage.chooseDiscipline('Astrophysics');
      await homePage.selectSearchMode(COMPAT_MODE_NAME);
      await homePage.searchAndSubmit(QUERY);

      await expect(searchResultsPage.compatBadge).toBeVisible();
      await expect(searchResultsPage.compatBadge).toContainText(/ADS compatibility mode/i);
      await expect(searchResultsPage.compatBadge.getByRole('button')).toHaveCount(0);

      await expect(searchResultsPage.resultCount).toBeVisible();
      const badgeBox = await searchResultsPage.compatBadge.boundingBox();
      const countBox = await searchResultsPage.resultCount.boundingBox();
      expect(badgeBox, 'compat badge has no layout box').not.toBeNull();
      expect(countBox, 'result count has no layout box').not.toBeNull();

      if (label === 'desktop') {
        expect(badgeBox.x).toBeGreaterThan(width / 2);
        expect(badgeBox.x).toBeGreaterThan(countBox.x + countBox.width);
        expect(width - (badgeBox.x + badgeBox.width)).toBeLessThan(32);
      } else {
        expect(badgeBox.y).toBeGreaterThanOrEqual(countBox.y + countBox.height);
        expect(badgeBox.x + badgeBox.width).toBeLessThanOrEqual(width);
      }
    });

    test(`/search shows no compat badge outside compat mode (${label})`, async ({
      page,
      homePage,
      searchResultsPage,
    }) => {
      await page.setViewportSize({ width, height });
      await homePage.goto();
      await homePage.chooseDiscipline('Astrophysics');
      await homePage.searchAndSubmit(QUERY);

      await expect(searchResultsPage.resultCount).toContainText(/Your search returned/i);
      await expect(searchResultsPage.compatBadge).toHaveCount(0);
    });
  }
});
