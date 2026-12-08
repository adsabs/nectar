import { render, waitFor } from '@/test-utils';
import { beforeEach, expect, test, vi } from 'vitest';
import { IDocsEntity } from '@/api/search/types';

const scrollToIndex = vi.fn();

vi.mock('@tanstack/react-virtual', () => ({
  useWindowVirtualizer: () => ({
    getTotalSize: (): number => 1000,
    getVirtualItems: (): unknown[] => [],
    measureElement: (): void => undefined,
    scrollToIndex,
  }),
}));

import { VirtualResultRows } from './VirtualResultRows';

const docsFor = (count: number): IDocsEntity[] =>
  Array.from({ length: count }, (_, i) => ({ bibcode: `bib-${i}` } as IDocsEntity));

const renderRows = (count = 500) =>
  render(<VirtualResultRows docs={docsFor(count)} renderRow={(doc) => <div>{doc.bibcode}</div>} />);

const saveRowIndex = (index: number, search: string) =>
  sessionStorage.setItem('search-scroll-row-index', JSON.stringify({ index, search }));

const settleFrames = (): Promise<void> =>
  new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve())));

beforeEach(() => {
  scrollToIndex.mockClear();
  sessionStorage.clear();
  window.history.pushState({}, '', '/search?q=star');
});

test('restores to the row index saved for this search', async () => {
  saveRowIndex(200, 'q=star');

  renderRows();

  await waitFor(() => expect(scrollToIndex).toHaveBeenCalledWith(200, { align: 'start' }));
});

test('defers the restore past the mount commit the virtualizer scrolls in', async () => {
  saveRowIndex(200, 'q=star');

  renderRows();

  expect(scrollToIndex).not.toHaveBeenCalled();

  await waitFor(() => expect(scrollToIndex).toHaveBeenCalledTimes(1));
});

test('consumes the saved index once, so a re-render does not scroll again', async () => {
  saveRowIndex(200, 'q=star');

  const { rerender } = renderRows();
  rerender(<VirtualResultRows docs={docsFor(500)} renderRow={(doc) => <div>{doc.bibcode}</div>} />);

  await waitFor(() => expect(scrollToIndex).toHaveBeenCalledTimes(1));
  expect(sessionStorage.getItem('search-scroll-row-index')).toBeNull();
});

test('ignores an index saved under a different query', async () => {
  saveRowIndex(200, 'q=quasar');

  renderRows();
  await settleFrames();

  expect(scrollToIndex).not.toHaveBeenCalled();
});

test('a reference list on an abstract page does not consume the search index', async () => {
  saveRowIndex(200, 'q=star');
  window.history.pushState({}, '', '/abs/2020arXiv/references');

  renderRows();
  await settleFrames();

  expect(scrollToIndex).not.toHaveBeenCalled();
  expect(sessionStorage.getItem('search-scroll-row-index')).not.toBeNull();
});

test('an index beyond the end of the page is not applied', async () => {
  saveRowIndex(900, 'q=star');

  renderRows(500);
  await settleFrames();

  expect(scrollToIndex).not.toHaveBeenCalled();
});

test('an empty page waits rather than consuming the index', async () => {
  saveRowIndex(200, 'q=star');

  renderRows(0);
  await settleFrames();

  expect(scrollToIndex).not.toHaveBeenCalled();
  expect(sessionStorage.getItem('search-scroll-row-index')).not.toBeNull();
});
