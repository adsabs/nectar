import { APIRequestContext } from '@playwright/test';
import { test, expect } from '../../fixtures/nectar.fixture';

const STUB_URL = process.env.STUB_URL || 'http://127.0.0.1:18080';

const storedCitationFormat = async (request: APIRequestContext): Promise<string> => {
  const response = await request.get(`${STUB_URL}/vault/user-data`);
  const settings = (await response.json()) as { defaultCitationFormat?: string };
  return settings.defaultCitationFormat ?? '';
};

const expectStored = async (request: APIRequestContext, value: string): Promise<void> => {
  await expect.poll(() => storedCitationFormat(request), { timeout: 10000 }).toBe(value);
};

test.describe('Copy Citation format override persistence', () => {
  test.describe.configure({ mode: 'serial' });

  test.beforeEach(async ({ exportSettingsPage, searchPage, request }) => {
    await exportSettingsPage.clearCookies();
    await request.post(`${STUB_URL}/__test__/reset-user-data`);
    await exportSettingsPage.addSessionCookie('authenticated-session');
    await exportSettingsPage.setScenarioHeader('bootstrap-authenticated');
    await searchPage.goto();
  });

  test('opts into a separate format and keeps it across a reload', async ({ exportSettingsPage, request }) => {
    await exportSettingsPage.goto();

    await expect(exportSettingsPage.copyCitationCheckbox).not.toBeChecked();
    await expect(exportSettingsPage.linkedHelper('BibTeX')).toBeVisible();

    await exportSettingsPage.toggleCopyCitation();
    await exportSettingsPage.chooseCopyCitationFormat('AASTeX');
    await expectStored(request, 'copy:aastex');

    await exportSettingsPage.goto();

    await expect(exportSettingsPage.copyCitationCheckbox).toBeChecked();
    await expect(exportSettingsPage.copyCitationFormatValue).toHaveValue('aastex');
    await expect(exportSettingsPage.independentHelper).toBeVisible();
  });

  test('stores the override behind the copy marker, never as a bare format id', async ({
    exportSettingsPage,
    request,
  }) => {
    await exportSettingsPage.goto();

    await exportSettingsPage.toggleCopyCitation();
    await expectStored(request, 'copy:bibtex');

    await exportSettingsPage.chooseCopyCitationFormat('AASTeX');
    await expectStored(request, 'copy:aastex');
  });

  test('relinks on uncheck and keeps that across a reload', async ({ exportSettingsPage, request }) => {
    await exportSettingsPage.goto();
    await exportSettingsPage.toggleCopyCitation();
    await exportSettingsPage.chooseCopyCitationFormat('AASTeX');
    await expectStored(request, 'copy:aastex');

    await exportSettingsPage.toggleCopyCitation();
    await expectStored(request, '');
    await expect(exportSettingsPage.linkedHelper('BibTeX')).toBeVisible();

    await exportSettingsPage.goto();

    await expect(exportSettingsPage.copyCitationCheckbox).not.toBeChecked();
    await expect(exportSettingsPage.linkedHelper('BibTeX')).toBeVisible();
  });

  test('an active override survives a later export format change across a reload', async ({
    exportSettingsPage,
    request,
  }) => {
    await exportSettingsPage.goto();
    await exportSettingsPage.toggleCopyCitation();
    await exportSettingsPage.chooseCopyCitationFormat('AASTeX');
    await expectStored(request, 'copy:aastex');

    await exportSettingsPage.chooseExportFormat('RIS');
    await expect(exportSettingsPage.linkedHelper('RIS')).toHaveCount(0);

    await exportSettingsPage.goto();

    await expect(exportSettingsPage.copyCitationCheckbox).toBeChecked();
    await expect(exportSettingsPage.copyCitationFormatValue).toHaveValue('aastex');
    await expectStored(request, 'copy:aastex');
  });

  test('a legacy bare value left on the account reads as linked', async ({ exportSettingsPage, request }) => {
    await request.post(`${STUB_URL}/vault/user-data`, { data: { defaultCitationFormat: 'agu' } });

    await exportSettingsPage.goto();

    await expect(exportSettingsPage.copyCitationCheckbox).not.toBeChecked();
    await expect(exportSettingsPage.linkedHelper('BibTeX')).toBeVisible();
    expect(await storedCitationFormat(request)).toBe('agu');
  });
});
