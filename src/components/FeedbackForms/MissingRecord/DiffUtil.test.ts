import { describe, expect, test } from 'vitest';

import { getDiffString, processFormValues } from './DiffUtil';
import { FormValues } from './types';

const baseValues: FormValues = {
  name: 'Jane Doe',
  email: 'jane@example.com',
  isNew: false,
  bibcode: '2020ApJ...900....1D',
  collection: [],
  title: 'A Title',
  authorsState: 'hasAuthors',
  authors: [],
  publication: 'ApJ',
  pubDate: '2020-01',
  urls: [],
  abstract: '',
  keywords: [],
  references: [],
  comments: '',
};

describe('processFormValues', () => {
  test('sends the publication date under the publicationDate key', () => {
    const params = processFormValues(baseValues);

    expect(params).toHaveProperty('publicationDate', '2020-01');
    expect(params).not.toHaveProperty('pubDate');
  });
});

describe('getDiffString', () => {
  test('labels a changed publication date', () => {
    const diff = getDiffString(baseValues, { ...baseValues, pubDate: '2021-02' });

    expect(diff).toContain('>>>> Publication Date');
  });
});
