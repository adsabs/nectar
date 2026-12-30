import { expect, test } from '../../fixtures/nectar.fixture';
import { seedNumPerPage } from '../../fixtures/search-results';
import { HomePage } from '../../pages/home.page';

const readPrefs = async (homePage: HomePage): Promise<Record<string, unknown>> => {
  const prefs = (await homePage.getCookies()).find((c) => c.name === 'scix_prefs');
  return prefs ? (JSON.parse(decodeURIComponent(prefs.value)) as Record<string, unknown>) : {};
};

test.describe('results-per-page prefs cookie', () => {
  test('rehydration backfills numPerPage into scix_prefs', async ({ context, homePage }) => {
    await homePage.clearCookies();
    await seedNumPerPage(context, 50);

    await homePage.goto();

    await expect.poll(async () => (await readPrefs(homePage)).numPerPage, { timeout: 15_000 }).toBe(50);
  });
});
