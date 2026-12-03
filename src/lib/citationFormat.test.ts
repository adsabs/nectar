import { describe, expect, test } from 'vitest';

import { ExportApiFormatKey, MostUsedExportFormats } from '@/api/export/types';
import { DEFAULT_EXPORT_FORMATS } from '@/components/CitationExporter/models';
import { AppMode } from '@/types';

import {
  decodeCopyCitationOverride,
  disciplineCitationFormatId,
  DISCIPLINE_CITATION_DEFAULTS,
  encodeCopyCitationOverride,
  resolveCitationFormat,
  resolveCopyCitationFormat,
  resolveRouteFormat,
} from './citationFormat';

const SAVED = [
  { id: 'format-aaaa', name: 'My Format', code: '%1H:%Y:%q' },
  { id: 'format-bbbb', name: 'Another', code: '%ZEncoding:latex\\bibitem{%R}' },
];

const resolve = (overrides: Partial<Parameters<typeof resolveCitationFormat>[0]> = {}) =>
  resolveCitationFormat({
    isAuthenticated: false,
    defaultExportFormatLabel: 'BibTeX',
    customFormats: [],
    appMode: AppMode.GENERAL,
    formats: DEFAULT_EXPORT_FORMATS,
    ...overrides,
  });

const signedInWithStored = (
  stored: string | undefined,
  overrides: Partial<Parameters<typeof resolveCopyCitationFormat>[0]> = {},
) =>
  resolveCopyCitationFormat({
    isAuthenticated: true,
    defaultExportFormatLabel: 'BibTeX',
    customFormats: [],
    appMode: AppMode.GENERAL,
    formats: DEFAULT_EXPORT_FORMATS,
    storedCopyCitationFormat: stored,
    ...overrides,
  });

describe('resolveCitationFormat', () => {
  describe('signed out — discipline defaults (criterion 4)', () => {
    test.each([
      { appMode: AppMode.ASTROPHYSICS, id: 'bibtex', name: 'BibTeX' },
      { appMode: AppMode.HELIOPHYSICS, id: 'agu', name: 'AGU' },
      { appMode: AppMode.PLANET_SCIENCE, id: 'icarus', name: 'Icarus' },
      { appMode: AppMode.EARTH_SCIENCE, id: 'agu', name: 'AGU' },
      { appMode: AppMode.GENERAL, id: 'agu', name: 'AGU' },
      { appMode: AppMode.BIO_PHYSICAL, id: 'apsj', name: 'APS Journals' },
    ])('$appMode resolves to $name', ({ appMode, id, name }) => {
      const resolved = resolve({ isAuthenticated: false, appMode });

      expect(resolved.id).toBe(id);
      expect(resolved.name).toBe(name);
    });

    test('ignores a saved export preference when not authenticated', () => {
      const resolved = resolve({
        isAuthenticated: false,
        appMode: AppMode.PLANET_SCIENCE,
        defaultExportFormatLabel: 'BibTeX',
        customFormats: SAVED,
      });

      expect(resolved.id).toBe('icarus');
    });
  });

  describe('signed in — defaultExportFormat (criterion 3)', () => {
    test('resolves a curated format by its stored label', () => {
      const resolved = resolve({ isAuthenticated: true, defaultExportFormatLabel: 'BibTeX' });

      expect(resolved.id).toBe('bibtex');
      expect(resolved.name).toBe('BibTeX');
      expect(resolved.customFormat).toBeUndefined();
    });

    test('honours a format outside MostUsedExportFormats rather than flooring it', () => {
      const resolved = resolve({ isAuthenticated: true, defaultExportFormatLabel: 'APS Journals' });

      expect(resolved.id).toBe('apsj');
      expect(resolved.name).toBe('APS Journals');
    });

    test('resolves the first saved custom format, carrying its template and id', () => {
      const resolved = resolve({
        isAuthenticated: true,
        defaultExportFormatLabel: 'custom',
        customFormats: SAVED,
      });

      expect(resolved.id).toBe('custom');
      expect(resolved.customFormat).toBe('%1H:%Y:%q');
      expect(resolved.customFormatId).toBe('format-aaaa');
    });

    test('names a custom format by the name the user gave it, not "custom"', () => {
      const resolved = resolve({
        isAuthenticated: true,
        defaultExportFormatLabel: 'custom',
        customFormats: SAVED,
      });

      expect(resolved.name).toBe('My Format');
    });

    test('takes the first saved format in array order, not alphabetical order', () => {
      const resolved = resolve({
        isAuthenticated: true,
        defaultExportFormatLabel: 'custom',
        customFormats: [SAVED[1], SAVED[0]],
      });

      expect(resolved.customFormatId).toBe('format-bbbb');
    });
  });

  describe('fallbacks resolve to the discipline default, never a hardcoded format', () => {
    test('falls back silently when the custom default has no saved formats', () => {
      const resolved = resolve({
        isAuthenticated: true,
        defaultExportFormatLabel: 'custom',
        customFormats: [],
        appMode: AppMode.PLANET_SCIENCE,
      });

      expect(resolved.id).toBe('icarus');
      expect(resolved.customFormat).toBeUndefined();
      expect(resolved.customFormatId).toBeUndefined();
    });

    test('falls back to the discipline default for an unrecognised stored label', () => {
      const resolved = resolve({
        isAuthenticated: true,
        defaultExportFormatLabel: 'Not A Real Format',
        appMode: AppMode.ASTROPHYSICS,
      });

      expect(resolved.id).toBe('bibtex');
    });

    test('does not floor a broken preference to AGU when the discipline default differs', () => {
      const resolved = resolve({
        isAuthenticated: true,
        defaultExportFormatLabel: 'custom',
        customFormats: [],
        appMode: AppMode.BIO_PHYSICAL,
      });

      expect(resolved.id).toBe('apsj');
      expect(resolved.id).not.toBe('agu');
    });
  });

  describe('derived flags', () => {
    test.each([
      { label: 'AGU', id: 'agu', asHtml: true },
      { label: 'IEEE', id: 'ieee', asHtml: true },
      { label: 'APS Journals', id: 'apsj', asHtml: true },
      { label: 'BibTeX', id: 'bibtex', asHtml: false },
      { label: 'Icarus', id: 'icarus', asHtml: false },
      { label: 'RIS', id: 'ris', asHtml: false },
    ])('derives asHtml=$asHtml for $label from the manifest type (criterion 9)', ({ label, id, asHtml }) => {
      const resolved = resolve({ isAuthenticated: true, defaultExportFormatLabel: label });

      expect(resolved.id).toBe(id);
      expect(resolved.asHtml).toBe(asHtml);
    });

    test('treats a custom template as plain text', () => {
      const resolved = resolve({
        isAuthenticated: true,
        defaultExportFormatLabel: 'custom',
        customFormats: SAVED,
      });

      expect(resolved.asHtml).toBe(false);
    });

    test.each([
      { label: 'BibTeX', isInModal: true },
      { label: 'AGU', isInModal: true },
      { label: 'Icarus', isInModal: true },
      { label: 'APS Journals', isInModal: false },
      { label: 'GSA', isInModal: false },
    ])('reports isInModal=$isInModal for $label (criteria 5 and 6)', ({ label, isInModal }) => {
      const resolved = resolve({ isAuthenticated: true, defaultExportFormatLabel: label });

      expect(resolved.isInModal).toBe(isInModal);
    });

    test('reports a custom default as outside the modal list', () => {
      const resolved = resolve({
        isAuthenticated: true,
        defaultExportFormatLabel: 'custom',
        customFormats: SAVED,
      });

      expect(resolved.isInModal).toBe(false);
    });
  });

  describe('the discipline map itself', () => {
    test('covers every AppMode', () => {
      const modes = Object.values(AppMode);

      expect(Object.keys(DISCIPLINE_CITATION_DEFAULTS).sort()).toEqual([...modes].sort());
    });

    test('maps BIO_PHYSICAL by its enum value, which is not "BIO_PHYSICAL"', () => {
      expect(AppMode.BIO_PHYSICAL).toBe('BIO_PHYSICAL_SCIENCE');
      expect(DISCIPLINE_CITATION_DEFAULTS['BIO_PHYSICAL_SCIENCE']).toBe('apsj');
    });

    test('only names ids that exist in the export manifest', () => {
      const manifestIds = DEFAULT_EXPORT_FORMATS.map((f) => f.route.substring(1));

      Object.values(DISCIPLINE_CITATION_DEFAULTS).forEach((id) => {
        expect(manifestIds).toContain(id);
      });
    });

    test('names exactly one id outside MostUsedExportFormats, so the deep link stays covered', () => {
      const outside = Object.values(DISCIPLINE_CITATION_DEFAULTS).filter(
        (id) => !MostUsedExportFormats.includes(id as never),
      );

      expect(outside).toEqual(['apsj']);
    });
  });

  describe('a manifest that lacks the resolved format', () => {
    test('falls back to AGU when the discipline default is absent from the manifest', () => {
      const resolved = resolve({
        isAuthenticated: false,
        appMode: AppMode.BIO_PHYSICAL,
        formats: DEFAULT_EXPORT_FORMATS.filter((f) => f.route !== '/apsj'),
      });

      expect(resolved.id).toBe('agu');
      expect(resolved.name).toBe('AGU');
    });

    test('returns the discipline id itself when neither it nor AGU is in the manifest', () => {
      const resolved = resolve({
        isAuthenticated: false,
        appMode: AppMode.BIO_PHYSICAL,
        formats: DEFAULT_EXPORT_FORMATS.filter((f) => f.route !== '/apsj' && f.route !== '/agu'),
      });

      expect(resolved.id).toBe('apsj');
      expect(resolved.name).toBe('apsj');
      expect(resolved.asHtml).toBe(false);
      expect(resolved.isInModal).toBe(false);
    });

    test('does not throw on an empty manifest', () => {
      expect(() => resolve({ isAuthenticated: false, formats: [] })).not.toThrow();
      expect(() => resolve({ isAuthenticated: true, defaultExportFormatLabel: 'BibTeX', formats: [] })).not.toThrow();
    });
  });
});

describe('disciplineCitationFormatId', () => {
  test.each([
    { mode: AppMode.ASTROPHYSICS, id: 'bibtex' },
    { mode: AppMode.HELIOPHYSICS, id: 'agu' },
    { mode: AppMode.PLANET_SCIENCE, id: 'icarus' },
    { mode: AppMode.EARTH_SCIENCE, id: 'agu' },
    { mode: AppMode.GENERAL, id: 'agu' },
    { mode: AppMode.BIO_PHYSICAL, id: 'apsj' },
  ])('maps $mode to $id', ({ mode, id }) => {
    expect(disciplineCitationFormatId(mode)).toBe(id);
  });

  test('accepts the raw cookie string for bio and physical sciences', () => {
    expect(disciplineCitationFormatId('BIO_PHYSICAL_SCIENCE')).toBe('apsj');
  });

  test.each([{ mode: undefined }, { mode: 'CHEMISTRY' }, { mode: 'nonsense' }])(
    'falls back to AGU for $mode',
    ({ mode }) => {
      expect(disciplineCitationFormatId(mode)).toBe('agu');
    },
  );
});

describe('resolveRouteFormat', () => {
  const availableIds = ['bibtex', 'agu', 'icarus', 'apsj', 'custom'];

  test('keeps a route format the manifest knows', () => {
    expect(resolveRouteFormat({ requested: 'icarus', availableIds, fallbackId: 'agu' })).toBe('icarus');
  });

  test.each([
    { label: 'an unknown format', requested: 'nonsense', ids: availableIds, fallbackId: 'apsj' },
    { label: 'a missing format', requested: undefined, ids: availableIds, fallbackId: 'icarus' },
    { label: 'an array of formats', requested: ['agu', 'bibtex'], ids: availableIds, fallbackId: 'icarus' },
    { label: 'an empty manifest', requested: 'bibtex', ids: [], fallbackId: 'agu' },
  ])('falls back to the caller’s id for $label', ({ requested, ids, fallbackId }) => {
    expect(resolveRouteFormat({ requested, availableIds: ids, fallbackId })).toBe(fallbackId);
  });

  test('does not hand back a fallback the manifest does not offer', () => {
    expect(resolveRouteFormat({ requested: 'nonsense', availableIds: ['bibtex', 'agu'], fallbackId: 'apsj' })).toBe(
      'agu',
    );
  });

  test('returns the caller’s id when neither it nor AGU is in the manifest', () => {
    expect(resolveRouteFormat({ requested: 'nonsense', availableIds: ['bibtex'], fallbackId: 'apsj' })).toBe('apsj');
  });
});

describe('a settings object with fields missing (panel finding 3)', () => {
  test('falls back to the discipline default when customFormats is absent entirely', () => {
    const resolved = resolveCitationFormat({
      isAuthenticated: true,
      defaultExportFormatLabel: 'custom',
      customFormats: undefined as unknown as typeof SAVED,
      appMode: AppMode.PLANET_SCIENCE,
      formats: DEFAULT_EXPORT_FORMATS,
    });

    expect(resolved.id).toBe('icarus');
  });
});

describe('a marked copy-citation override (copy-override criteria 7 and 10)', () => {
  const MANIFEST_IDS = DEFAULT_EXPORT_FORMATS.map((f) => f.route.substring(1));

  const BARE_LEGACY_VALUES = Array.from(new Set([...Object.values(ExportApiFormatKey), ...MANIFEST_IDS]));

  test('stores an override as the format id behind a "copy:" prefix', () => {
    expect(encodeCopyCitationOverride('ris')).toBe('copy:ris');
  });

  test('resolves the marked format rather than the saved export format', () => {
    const resolved = signedInWithStored(encodeCopyCitationOverride('ris'), {
      defaultExportFormatLabel: 'BibTeX',
    });

    expect(resolved.id).toBe('ris');
    expect(resolved.name).toBe('RIS');
  });

  test.each(BARE_LEGACY_VALUES)('a bare stored "%s" reads as linked, never as an override', (stored) => {
    const resolved = signedInWithStored(stored, {
      defaultExportFormatLabel: 'BibTeX',
      customFormats: SAVED,
    });

    expect(resolved.id).toBe('bibtex');
  });

  test('an absent field reads as linked rather than throwing', () => {
    const resolved = signedInWithStored(undefined, { defaultExportFormatLabel: 'RIS' });

    expect(resolved.id).toBe('ris');
  });

  test.each([
    { label: 'an empty field', stored: '' },
    { label: 'an absent field', stored: undefined },
    { label: 'the marker with no id behind it', stored: 'copy:' },
    { label: 'a bare format id', stored: 'agu' },
  ])('decodes $label to no override at all', ({ stored }) => {
    expect(decodeCopyCitationOverride(stored)).toBeNull();
  });

  test('decodes a marked value back to the id it was built from', () => {
    expect(decodeCopyCitationOverride(encodeCopyCitationOverride('ris'))).toBe('ris');
  });

  test('an override naming a format the manifest does not offer relinks to the export format', () => {
    const resolved = signedInWithStored(encodeCopyCitationOverride('zombie'), {
      defaultExportFormatLabel: 'RIS',
      appMode: AppMode.PLANET_SCIENCE,
    });

    expect(resolved.id).toBe('ris');
    expect(resolved.id).not.toBe('icarus');
  });

  test('an override of custom relinks even when a custom format is saved, since copy does not offer it', () => {
    const resolved = signedInWithStored(encodeCopyCitationOverride('custom'), {
      defaultExportFormatLabel: 'RIS',
      customFormats: SAVED,
    });

    expect(resolved.id).toBe('ris');
    expect(resolved.customFormat).toBeUndefined();
  });

  test.each(
    DEFAULT_EXPORT_FORMATS.map((f) => f.route.substring(1)).filter(
      (id) => !(MostUsedExportFormats as readonly string[]).includes(id),
    ),
  )('an override of "%s", which copy does not offer, relinks to the export format', (id) => {
    const resolved = signedInWithStored(encodeCopyCitationOverride(id), {
      defaultExportFormatLabel: 'RIS',
      customFormats: SAVED,
      appMode: AppMode.PLANET_SCIENCE,
    });

    expect(resolved.id).toBe('ris');
    expect(resolved.id).not.toBe('icarus');
  });

  test('ignores a marked override when the reader is not signed in', () => {
    const resolved = resolveCopyCitationFormat({
      isAuthenticated: false,
      defaultExportFormatLabel: 'BibTeX',
      customFormats: [],
      appMode: AppMode.PLANET_SCIENCE,
      formats: DEFAULT_EXPORT_FORMATS,
      storedCopyCitationFormat: encodeCopyCitationOverride('ris'),
    });

    expect(resolved.id).toBe('icarus');
  });

  test.each([
    { id: 'agu', asHtml: true },
    { id: 'ris', asHtml: false },
    { id: 'aastex', asHtml: false },
  ])('an override of $id carries the manifest flag asHtml=$asHtml', ({ id, asHtml }) => {
    const resolved = signedInWithStored(encodeCopyCitationOverride(id), { defaultExportFormatLabel: 'BibTeX' });

    expect(resolved.id).toBe(id);
    expect(resolved.asHtml).toBe(asHtml);
  });

  test('every format copy offers is one the quick-copy modal can show', () => {
    const offered = (MostUsedExportFormats as readonly string[]).filter((id) =>
      DEFAULT_EXPORT_FORMATS.some((f) => f.route.substring(1) === id),
    );

    expect(offered.length).toBeGreaterThan(0);

    offered.forEach((id) => {
      const resolved = signedInWithStored(encodeCopyCitationOverride(id), { defaultExportFormatLabel: 'BibTeX' });

      expect(resolved.id).toBe(id);
      expect(resolved.isInModal).toBe(true);
    });
  });
});
