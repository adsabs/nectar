import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';

const SRC = path.resolve(__dirname, '..');

const SOURCE_EXTENSIONS = ['.ts', '.tsx', '.js', '.jsx'];
const TEST_FILE = /\.test\./;

type Source = { relativePath: string; contents: string };

let cache: Source[] | undefined;

const sources = (): Source[] => {
  if (!cache) {
    cache = readdirSync(SRC, { recursive: true, withFileTypes: true })
      .filter((entry) => entry.isFile())
      .map((entry) => path.join(entry.parentPath, entry.name))
      .filter((file) => SOURCE_EXTENSIONS.some((ext) => file.endsWith(ext)))
      .filter((file) => !TEST_FILE.test(path.basename(file)))
      .map((file) => ({ relativePath: path.relative(SRC, file), contents: readFileSync(file, 'utf8') }));
  }

  return cache;
};

export const filesMatching = (pattern: string): string[] => {
  const expression = new RegExp(pattern);

  return sources()
    .filter((source) => expression.test(source.contents))
    .map((source) => source.relativePath)
    .sort();
};
