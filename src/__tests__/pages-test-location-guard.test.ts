import { readdirSync } from 'node:fs';
import { join, relative } from 'node:path';
import { expect, test } from 'vitest';

const PAGES_DIR = join(__dirname, '..', 'pages');

const ROUTE_EXTENSIONS = ['.ts', '.tsx', '.js', '.jsx'];
const TEST_FILE_PATTERN = /\.(test|spec)\./;
const TEST_DIR_PATTERN = /^(__tests__|__mocks__|__snapshots__)$/;

const WHY =
  'Next.js compiles every .ts/.tsx file under src/pages into a route, so a test file there is bundled as a page and fails `pnpm build`. Page tests belong in src/__tests__/.';

const findTestPaths = (dir: string, found: string[] = []): string[] => {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const path = join(dir, entry.name);

    if (entry.isDirectory()) {
      if (TEST_DIR_PATTERN.test(entry.name)) {
        if (readdirSync(path).length > 0) {
          found.push(relative(PAGES_DIR, path));
        }
        continue;
      }
      findTestPaths(path, found);
      continue;
    }

    const isRouteFile = ROUTE_EXTENSIONS.some((ext) => entry.name.endsWith(ext));
    if (isRouteFile && TEST_FILE_PATTERN.test(entry.name)) {
      found.push(relative(PAGES_DIR, path));
    }
  }

  return found;
};

test('src/pages holds no test files or test directories', () => {
  expect(findTestPaths(PAGES_DIR), WHY).toEqual([]);
});
