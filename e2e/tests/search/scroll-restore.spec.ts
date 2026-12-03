import type { Locator, Page } from '@playwright/test';
import { expect, test } from '../../fixtures/nectar.fixture';
import { seedNumPerPage, stubSearchResults } from '../../fixtures/search-results';
import type { SearchResultsPage } from '../../pages/search-results.page';

const WINDOWED_ROWS = 500;
const PLAIN_ROWS = 25;
const SCROLL_TO_PX = 18_000;
const SETTLE_MS = 2_000;
const RESTORE_SETTLE_MS = 4_000;
const LIST_TIMEOUT_MS = 240_000;
const TEST_TIMEOUT_MS = 400_000;

test.use({ viewport: { width: 1440, height: 900 } });

interface TopRow {
  label: string | null;
  y: number;
}

const topVisibleRow = async (results: SearchResultsPage, rows: Locator): Promise<TopRow | null> => {
  const count = await rows.count();
  let best: TopRow | null = null;
  for (let i = 0; i < count; i += 1) {
    const row = rows.nth(i);
    const box = await row.boundingBox();
    if (box === null) {
      continue;
    }
    if (box.y + box.height / 2 >= 0 && (best === null || box.y < best.y)) {
      best = { label: await results.resultIndexLabelIn(row).textContent(), y: box.y };
    }
  }
  return best;
};

const scrollY = (page: Page): Promise<number> => page.evaluate(() => Math.round(window.scrollY));

const openAbstractAndReturn = async (
  page: Page,
  results: SearchResultsPage,
): Promise<{ before: { y: number; label: string | null }; after: { y: number; label: string | null } }> => {
  await page.goto(results.buildUrl(`?q=star&sort=${encodeURIComponent('date desc')}&p=1`));
  await results.resultRows.first().waitFor({ timeout: LIST_TIMEOUT_MS });
  await page.waitForTimeout(SETTLE_MS);

  await page.evaluate((y) => window.scrollTo(0, y), SCROLL_TO_PX);
  await page.waitForTimeout(SETTLE_MS);

  const topBefore = await topVisibleRow(results, results.resultRows);
  const yBefore = await scrollY(page);
  expect(topBefore).not.toBeNull();
  expect(yBefore).toBeGreaterThan(1_000);

  const row = results.resultRowByIndexLabel(topBefore?.label ?? '');
  await results.resultTitleIn(row).first().click();
  await page.waitForURL(/\/abs\//, { timeout: LIST_TIMEOUT_MS });

  await page.goBack();
  await results.resultRows.first().waitFor({ timeout: LIST_TIMEOUT_MS });
  await page.waitForTimeout(RESTORE_SETTLE_MS);

  const topAfter = await topVisibleRow(results, results.resultRows);

  return {
    before: { y: yBefore, label: topBefore?.label ?? null },
    after: { y: await scrollY(page), label: topAfter?.label ?? null },
  };
};

test('returns a windowed page to the row it left from', async ({ page, context, searchResultsPage }) => {
  test.setTimeout(TEST_TIMEOUT_MS);
  await seedNumPerPage(context, WINDOWED_ROWS);
  await stubSearchResults(page, WINDOWED_ROWS);

  const { before, after } = await openAbstractAndReturn(page, searchResultsPage);

  expect(after.label).toBe(before.label);
  expect(Math.abs(after.y - before.y)).toBeLessThan(200);
});

test('returns an unwindowed page to the row it left from', async ({ page, context, searchResultsPage }) => {
  test.setTimeout(TEST_TIMEOUT_MS);
  await seedNumPerPage(context, PLAIN_ROWS);
  await stubSearchResults(page, PLAIN_ROWS);

  const { before, after } = await openAbstractAndReturn(page, searchResultsPage);

  expect(after.label).toBe(before.label);
  expect(Math.abs(after.y - before.y)).toBeLessThan(200);
});
