import { BrowserContext, expect, Page, test } from '@playwright/test';

import { stubSearchResults, suppressOnboardingTours } from '../../fixtures/search-results';
import {
  ADS_COMPAT_FQ_DATABASE,
  ADS_COMPAT_FQ_ENTRY,
  ADS_COMPAT_SORT,
  ADS_COMPAT_URL_PARAM,
} from '../../../src/utils/common/search-mode-constants';

const QUERY = 'first_author:"goldsmith,m"';
const MODE_DROPDOWN = '[data-tour="search-mode-dropdown"]';
const COMPAT_BADGE = '[data-testid="compat-mode-badge"]';
const SETTLE_MS = 3_000;
const STUB_ROWS = 25;

const VIEWPORTS = [
  { label: 'desktop', width: 1280, height: 800 },
  { label: 'mobile', width: 390, height: 844 },
] as const;

const ROW_SELECTOR = '#results article';

const expectPageParam = async (page: Page, expectedPage: string): Promise<void> => {
  await expect.poll(() => new URL(page.url()).searchParams.get('p'), { timeout: 15_000 }).toBe(expectedPage);
};

const waitForResults = async (page: Page): Promise<void> => {
  await expect(page.locator(ROW_SELECTOR).first()).toBeVisible({ timeout: 30_000 });
  await expect(page.getByTestId('pagination-select-page').first()).toBeVisible({ timeout: 30_000 });
};

const expectCompatParams = (page: Page, expectedPage: string): void => {
  const params = new URL(page.url()).searchParams;
  expect(params.get(ADS_COMPAT_URL_PARAM)).toBe('1');
  expect(params.get('fq_database')).toBe(ADS_COMPAT_FQ_DATABASE);
  expect(params.getAll('fq')).toContain(ADS_COMPAT_FQ_ENTRY);
  expect(params.getAll('sort')).toEqual([...ADS_COMPAT_SORT]);
  expect(params.get('p')).toBe(expectedPage);
};

const prepare = async (page: Page, context: BrowserContext): Promise<void> => {
  await suppressOnboardingTours(context);
  await stubSearchResults(page, STUB_ROWS);
};

const chooseAstrophysics = async (page: Page): Promise<void> => {
  await page.locator('#theme-selector').click();
  await page.getByText('Astrophysics', { exact: true }).click();
  await expect(page.locator(MODE_DROPDOWN)).toBeVisible();
};

const enableCompatMode = async (page: Page): Promise<void> => {
  await page.locator(MODE_DROPDOWN).click();
  await page
    .getByRole('menuitem')
    .filter({ hasText: /ADS compat/i })
    .click();
  await expect(page).toHaveURL(new RegExp(`${ADS_COMPAT_URL_PARAM}=1`));
};

const submitLandingSearch = async (page: Page): Promise<void> => {
  await page.getByTestId('search-input').fill(QUERY);
  await page.keyboard.press('Escape');
  await page.getByTestId('search-submit').click();
  await page.waitForURL(/\/search/);
};

test.describe('ADS compatibility mode persistence', () => {
  test('a bookmarked /?ads_compat=1 submits a real compat search', async ({ page, context }) => {
    await prepare(page, context);
    await page.goto('/');
    await chooseAstrophysics(page);

    await page.goto(`/?${ADS_COMPAT_URL_PARAM}=1`);
    await expect(page.locator(MODE_DROPDOWN)).toContainText(/ADS compat/i);

    await submitLandingSearch(page);
    expectCompatParams(page, '1');
  });

  test('the legacy-ADS entry path enables compat with no prior discipline state', async ({ page, context }) => {
    await prepare(page, context);
    await page.goto(`/?fromADS=true&${ADS_COMPAT_URL_PARAM}=1`);
    await expect(page.locator(MODE_DROPDOWN)).toContainText(/ADS compat/i);

    await submitLandingSearch(page);
    expectCompatParams(page, '1');
  });

  test('compat mode survives Next, manual page select and Prev', async ({ page, context }) => {
    test.setTimeout(120_000);
    await prepare(page, context);
    await page.goto('/');
    await chooseAstrophysics(page);
    await enableCompatMode(page);
    await submitLandingSearch(page);
    await waitForResults(page);
    expectCompatParams(page, '1');

    await page.getByTestId('pagination-next').first().click();
    await expectPageParam(page, '2');
    expectCompatParams(page, '2');

    await page.waitForTimeout(SETTLE_MS);
    await waitForResults(page);
    expectCompatParams(page, '2');

    await page.getByTestId('pagination-select-page').first().click();
    const pagePicker = page.locator('input[role="spinbutton"]').first();
    await pagePicker.fill('5');
    await pagePicker.press('Enter');
    await expectPageParam(page, '5');
    expectCompatParams(page, '5');

    await waitForResults(page);
    await page.getByTestId('pagination-prev').first().click();
    await expectPageParam(page, '4');
    expectCompatParams(page, '4');

    await page.waitForTimeout(SETTLE_MS);
    expectCompatParams(page, '4');
  });

  test('compat mode survives a search submitted from the /search search bar', async ({ page, context }) => {
    await prepare(page, context);
    await page.goto('/');
    await chooseAstrophysics(page);
    await enableCompatMode(page);
    await submitLandingSearch(page);

    await page.getByTestId('search-input').fill('author:"fermi,e"');
    await page.keyboard.press('Escape');
    await page.getByTestId('search-submit').click();
    await page.waitForURL(/fermi/);
    expectCompatParams(page, '1');

    await page.waitForTimeout(SETTLE_MS);
    expectCompatParams(page, '1');
  });

  for (const { label, width, height } of VIEWPORTS) {
    test(`/search shows the read-only compat badge in compat mode (${label})`, async ({ page, context }) => {
      await prepare(page, context);
      await page.setViewportSize({ width, height });
      await page.goto('/');
      await chooseAstrophysics(page);
      await enableCompatMode(page);
      await submitLandingSearch(page);

      const badge = page.locator(COMPAT_BADGE);
      await expect(badge).toBeVisible();
      await expect(badge).toContainText(/ADS compatibility mode/i);
      await expect(badge.getByRole('button')).toHaveCount(0);
    });

    test(`/search shows no compat badge outside compat mode (${label})`, async ({ page, context }) => {
      await prepare(page, context);
      await page.setViewportSize({ width, height });
      await page.goto('/');
      await chooseAstrophysics(page);
      await submitLandingSearch(page);

      await expect(page.getByRole('status')).toContainText(/Your search returned/i);
      await expect(page.locator(COMPAT_BADGE)).toHaveCount(0);
    });
  }
});
