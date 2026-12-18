import { render, renderHook } from '@/test-utils';
import { beforeAll, beforeEach, describe, expect, test, vi } from 'vitest';

import { DEFAULT_USER_DATA } from '@/api/user/models';
import { CustomFormat, IADSApiUserDataResponse } from '@/api/user/types';
import { DEFAULT_EXPORT_FORMATS } from '@/components/CitationExporter/models';
import { encodeCopyCitationOverride } from '@/lib/citationFormat';
import { ExportFormatOption, useExportFormats } from '@/lib/useExportFormats';

import { GeneralTabPanel } from './GeneralTabPanel';

const mocks = vi.hoisted(() => ({
  useSettings: vi.fn(),
  useGetExportCitation: vi.fn(() => ({ data: { export: 'SAMPLE CITATION' }, isLoading: false })),
  useGetExportFormats: vi.fn(() => ({ data: [] })),
}));

vi.mock('@/lib/useSettings', () => ({ useSettings: mocks.useSettings }));

vi.mock('@/api/export/export', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/api/export/export')>();
  return {
    ...actual,
    useGetExportCitation: mocks.useGetExportCitation,
    useGetExportFormats: mocks.useGetExportFormats,
  };
});

const SAMPLE_BIB = '2004ApJ...613..898T';
const CHECKBOX = 'Use a different format for Copy Citation';
const COPY_SELECTOR = 'copy-citation-format-selector';
const CUSTOM_FORMAT: CustomFormat = { id: 'format-abc', name: 'My Format', code: '%1H:%Y:%q' };

const dispatch = vi.fn();

let getFormatOptionByLabel: (label: string) => ExportFormatOption;

beforeAll(() => {
  mocks.useGetExportFormats.mockReturnValue({ data: DEFAULT_EXPORT_FORMATS });
  const { result } = renderHook(() => useExportFormats());
  getFormatOptionByLabel = result.current.getFormatOptionByLabel;
});

interface PanelOptions {
  exportLabel?: string;
  stored?: string;
  customFormats?: CustomFormat[];
}

const settingsFor = ({ exportLabel = 'BibTeX', stored = '', customFormats = [] }: PanelOptions) => ({
  settings: {
    ...DEFAULT_USER_DATA,
    defaultExportFormat: exportLabel,
    defaultCitationFormat: stored,
    customFormats,
  } as IADSApiUserDataResponse,
  updateSettings: vi.fn(),
  updateSettingsState: { isPending: false },
  getSettingsState: { isPlaceholderData: false },
});

const panelFor = (exportLabel: string) => (
  <GeneralTabPanel sampleBib={SAMPLE_BIB} selectedOption={getFormatOptionByLabel(exportLabel)} dispatch={dispatch} />
);

const renderPanel = (options: PanelOptions = {}) => {
  const { exportLabel = 'BibTeX' } = options;
  mocks.useSettings.mockReturnValue(settingsFor(options));

  const result = render(panelFor(exportLabel));

  return {
    ...result,
    checkbox: () => result.getByRole('checkbox', { name: CHECKBOX }),
    toggle: () => result.user.click(result.getByRole('checkbox', { name: CHECKBOX })),
    copySelectorValue: () => result.getByTestId(COPY_SELECTOR).getAttribute('value'),
    chooseCopyFormat: async (name: string) => {
      await result.user.click(result.getByRole('combobox', { name: 'Copy Citation Format' }));
      await result.user.click(await result.findByRole('option', { name }));
    },
    changeExportTo: (nextLabel: string) => {
      mocks.useSettings.mockReturnValue(settingsFor({ ...options, exportLabel: nextLabel }));
      result.rerender(panelFor(nextLabel));
    },
  };
};

const dispatchedTypes = (): string[] =>
  (dispatch.mock.calls as Array<[{ type: string; payload: string }]>).map(([event]) => event.type);

const copyFormatPayloads = (): string[] =>
  (dispatch.mock.calls as Array<[{ type: string; payload: string }]>)
    .map(([event]) => event)
    .filter((event) => event.type === 'SET_COPY_CITATION_FORMAT')
    .map((event) => event.payload);

const sampleFormats = (): string[] =>
  (mocks.useGetExportCitation.mock.calls as unknown as Array<[{ format: string }]>).map(([params]) => params.format);

beforeEach(() => {
  dispatch.mockClear();
  mocks.useGetExportCitation.mockClear();
  mocks.useGetExportCitation.mockReturnValue({ data: { export: 'SAMPLE CITATION' }, isLoading: false });
});

describe('the Copy Citation group starts linked (copy-override criterion 1)', () => {
  test.each([
    { label: 'a legacy era-1 choice', stored: 'agu' },
    { label: 'a legacy era-2 mirror write', stored: 'bibtex' },
    { label: 'a legacy value that differs from the export format', stored: 'ris' },
    { label: 'an empty field', stored: '' },
  ])('$label leaves the box unchecked and the selector absent', ({ stored }) => {
    const { checkbox, queryByTestId } = renderPanel({ exportLabel: 'BibTeX', stored });

    expect(checkbox()).not.toBeChecked();
    expect(queryByTestId(COPY_SELECTOR)).not.toBeInTheDocument();
  });

  test('a marked override starts checked, with the selector showing that format', () => {
    const { checkbox, copySelectorValue } = renderPanel({
      exportLabel: 'BibTeX',
      stored: encodeCopyCitationOverride('aastex'),
    });

    expect(checkbox()).toBeChecked();
    expect(copySelectorValue()).toBe('aastex');
  });

  test('a marked override naming a format the manifest does not offer reads as linked', () => {
    const { checkbox, queryByTestId, getByText } = renderPanel({
      exportLabel: 'RIS',
      stored: encodeCopyCitationOverride('zombie'),
    });

    expect(checkbox()).not.toBeChecked();
    expect(queryByTestId(COPY_SELECTOR)).not.toBeInTheDocument();
    expect(getByText('Uses RIS, matching your default export format.')).toBeInTheDocument();
  });

  test('a marked override of custom with no saved format reads as linked', () => {
    const { checkbox, queryByTestId } = renderPanel({
      exportLabel: 'RIS',
      stored: encodeCopyCitationOverride('custom'),
      customFormats: [],
    });

    expect(checkbox()).not.toBeChecked();
    expect(queryByTestId(COPY_SELECTOR)).not.toBeInTheDocument();
  });

  test('a marked override of custom reads as linked, since copy does not offer custom formats', () => {
    const { checkbox, queryByTestId } = renderPanel({
      exportLabel: 'RIS',
      stored: encodeCopyCitationOverride('custom'),
      customFormats: [CUSTOM_FORMAT],
    });

    expect(checkbox()).not.toBeChecked();
    expect(queryByTestId(COPY_SELECTOR)).not.toBeInTheDocument();
  });

  test.each([
    { exportLabel: 'BibTeX', helper: 'Uses BibTeX, matching your default export format.' },
    { exportLabel: 'RIS', helper: 'Uses RIS, matching your default export format.' },
    { exportLabel: 'APS Journals', helper: 'Uses APS Journals, matching your default export format.' },
  ])('the linked helper names the live export format $exportLabel', ({ exportLabel, helper }) => {
    const { getByText } = renderPanel({ exportLabel });

    expect(getByText(helper)).toBeInTheDocument();
  });

  test('names the group so it reads against the abstract-page action', () => {
    const { getByText } = renderPanel();

    expect(getByText('Copy Citation')).toBeInTheDocument();
  });
});

describe('checking reveals a selector initialised to the export format (copy-override criterion 2)', () => {
  test('the selector is absent before the check and present after it', async () => {
    const { queryByTestId, getByTestId, toggle } = renderPanel({ exportLabel: 'BibTeX' });

    expect(queryByTestId(COPY_SELECTOR)).not.toBeInTheDocument();

    await toggle();

    expect(getByTestId(COPY_SELECTOR)).toBeInTheDocument();
  });

  test.each([
    { exportLabel: 'RIS', id: 'ris' },
    { exportLabel: 'AASTeX', id: 'aastex' },
  ])('the revealed selector opens on the current export format $exportLabel', async ({ exportLabel, id }) => {
    const { toggle, copySelectorValue } = renderPanel({ exportLabel });

    await toggle();

    expect(copySelectorValue()).toBe(id);
  });

  test.each([{ exportLabel: 'APS Journals' }, { exportLabel: 'custom' }])(
    'opens on BibTeX when the export format $exportLabel is not one copy offers',
    async ({ exportLabel }) => {
      const { toggle, copySelectorValue } = renderPanel({ exportLabel, customFormats: [CUSTOM_FORMAT] });

      await toggle();

      expect(copySelectorValue()).toBe('bibtex');
    },
  );

  test('offers only formats the quick-copy modal can show, so Custom Format is absent', async () => {
    const panel = renderPanel({ exportLabel: 'BibTeX', customFormats: [CUSTOM_FORMAT] });

    await panel.toggle();
    await panel.user.click(panel.getByRole('combobox', { name: 'Copy Citation Format' }));

    expect(panel.queryByRole('option', { name: 'custom' })).not.toBeInTheDocument();
    expect(panel.getByRole('option', { name: 'AASTeX' })).toBeInTheDocument();
  });

  test('the first opt-in stores the export format, so the effective format does not change', async () => {
    const { toggle } = renderPanel({ exportLabel: 'RIS' });

    await toggle();

    expect(copyFormatPayloads()).toEqual([encodeCopyCitationOverride('ris')]);
  });

  test('stays checked while both formats read the same, since equality is not independence', async () => {
    const panel = renderPanel({ exportLabel: 'BibTeX' });

    await panel.toggle();

    expect(panel.copySelectorValue()).toBe('bibtex');
    expect(panel.checkbox()).toBeChecked();
    expect(panel.getByText('This format is independent of your default export format.')).toBeInTheDocument();
  });

  test('reads a stored override equal to the export format as independent, not as linked', () => {
    const panel = renderPanel({ exportLabel: 'BibTeX', stored: encodeCopyCitationOverride('bibtex') });

    expect(panel.checkbox()).toBeChecked();
    expect(panel.copySelectorValue()).toBe('bibtex');
  });

  test('swaps the linked helper for the independence helper once checked', async () => {
    const { toggle, getByText, queryByText } = renderPanel({ exportLabel: 'BibTeX' });

    expect(getByText('Uses BibTeX, matching your default export format.')).toBeInTheDocument();

    await toggle();

    expect(queryByText('Uses BibTeX, matching your default export format.')).not.toBeInTheDocument();
    expect(getByText('This format is independent of your default export format.')).toBeInTheDocument();
  });

  test('labels the revealed field', async () => {
    const { toggle, getByText } = renderPanel();

    await toggle();

    expect(getByText('Copy Citation Format')).toBeInTheDocument();
  });
});

describe('the two preferences stay independent while checked (copy-override criterion 3)', () => {
  test('changing the export format leaves an active override alone', async () => {
    const panel = renderPanel({ exportLabel: 'BibTeX' });

    await panel.toggle();
    await panel.chooseCopyFormat('AASTeX');
    dispatch.mockClear();

    panel.changeExportTo('RIS');

    expect(panel.copySelectorValue()).toBe('aastex');
    expect(panel.checkbox()).toBeChecked();
    expect(dispatchedTypes()).not.toContain('SET_COPY_CITATION_FORMAT');
  });

  test('changing the copy format never writes the export preference', async () => {
    const panel = renderPanel({ exportLabel: 'BibTeX' });

    await panel.toggle();
    await panel.chooseCopyFormat('AASTeX');

    expect(copyFormatPayloads().at(-1)).toBe(encodeCopyCitationOverride('aastex'));
    expect(dispatchedTypes()).not.toContain('SET_DEFAULT_EXPORT_FORMAT');
  });

  test('changing the copy format never re-requests the Default Export Sample in that format', async () => {
    const panel = renderPanel({ exportLabel: 'BibTeX' });

    await panel.toggle();
    await panel.chooseCopyFormat('AASTeX');

    expect(sampleFormats()).not.toContain('aastex');
    expect(sampleFormats()).toContain('bibtex');
  });
});

describe('unchecking relinks to the current export format (copy-override criterion 4)', () => {
  test('hides the selector and clears the stored override', async () => {
    const panel = renderPanel({ exportLabel: 'RIS', stored: encodeCopyCitationOverride('aastex') });

    await panel.toggle();

    expect(panel.checkbox()).not.toBeChecked();
    expect(panel.queryByTestId(COPY_SELECTOR)).not.toBeInTheDocument();
    expect(copyFormatPayloads().at(-1)).toBe('');
  });

  test('relinks to the export format in force now, not the one the override was made against', async () => {
    const panel = renderPanel({ exportLabel: 'BibTeX', stored: encodeCopyCitationOverride('aastex') });

    panel.changeExportTo('RIS');
    await panel.toggle();

    expect(panel.getByText('Uses RIS, matching your default export format.')).toBeInTheDocument();
  });

  test('asks for no confirmation', async () => {
    const panel = renderPanel({ exportLabel: 'RIS', stored: encodeCopyCitationOverride('aastex') });

    await panel.toggle();

    expect(panel.queryByRole('alertdialog')).not.toBeInTheDocument();
    expect(panel.queryByRole('dialog')).not.toBeInTheDocument();
  });
});

describe('the last separate selection survives an accidental toggle (copy-override criterion 5)', () => {
  test('rechecking within the visit restores the selection rather than the export format', async () => {
    const panel = renderPanel({ exportLabel: 'BibTeX' });

    await panel.toggle();
    await panel.chooseCopyFormat('AASTeX');
    await panel.toggle();
    dispatch.mockClear();

    await panel.toggle();

    expect(panel.copySelectorValue()).toBe('aastex');
    expect(copyFormatPayloads()).toEqual([encodeCopyCitationOverride('aastex')]);
  });

  test('a fresh visit forgets it and opens the first opt-in on the export format', async () => {
    const first = renderPanel({ exportLabel: 'BibTeX' });

    await first.toggle();
    await first.chooseCopyFormat('AASTeX');
    await first.toggle();
    first.unmount();
    dispatch.mockClear();

    const second = renderPanel({ exportLabel: 'BibTeX' });
    await second.toggle();

    expect(second.copySelectorValue()).toBe('bibtex');
    expect(copyFormatPayloads()).toEqual([encodeCopyCitationOverride('bibtex')]);
  });
});

describe('the disclosure is wired for assistive tech (copy-override criterion 8)', () => {
  const REGION = 'copy-citation-format-field';

  test('the control is a native checkbox carrying its label as its accessible name', () => {
    const panel = renderPanel();

    expect(panel.checkbox().tagName).toBe('INPUT');
    expect(panel.checkbox()).toHaveAttribute('type', 'checkbox');
  });

  test('the checkbox names the region it controls and reports it collapsed', () => {
    const panel = renderPanel();

    expect(panel.checkbox()).toHaveAttribute('aria-controls', REGION);
    expect(panel.checkbox()).toHaveAttribute('aria-expanded', 'false');
  });

  test('the controlled region is absent while collapsed and present once expanded', async () => {
    const panel = renderPanel();

    expect(document.getElementById(REGION)).toBeNull();

    await panel.toggle();

    expect(document.getElementById(REGION)).not.toBeNull();
    expect(panel.checkbox()).toHaveAttribute('aria-expanded', 'true');
  });

  test('the selector is out of the accessibility tree while collapsed', () => {
    const panel = renderPanel();

    expect(panel.queryByRole('combobox', { name: 'Copy Citation Format' })).not.toBeInTheDocument();
  });

  test('focus stays on the checkbox when the field appears', async () => {
    const panel = renderPanel();

    await panel.toggle();

    expect(panel.checkbox()).toHaveFocus();
  });

  test('the next Tab reaches the newly revealed selector', async () => {
    const panel = renderPanel();

    await panel.toggle();
    await panel.user.tab();

    expect(panel.getByRole('combobox', { name: 'Copy Citation Format' })).toHaveFocus();
  });
});

describe('a reset landing in the settings cache (copy-override criterion 6)', () => {
  test('unchecks the box and hides the selector', () => {
    const panel = renderPanel({ exportLabel: 'BibTeX', stored: encodeCopyCitationOverride('aastex') });

    expect(panel.checkbox()).toBeChecked();
    expect(panel.getByTestId(COPY_SELECTOR)).toBeInTheDocument();

    mocks.useSettings.mockReturnValue(settingsFor({ exportLabel: 'BibTeX', stored: '' }));
    panel.rerender(panelFor('BibTeX'));

    expect(panel.checkbox()).not.toBeChecked();
    expect(panel.queryByTestId(COPY_SELECTOR)).not.toBeInTheDocument();
  });
});
