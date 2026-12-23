import { BrowserContext, Locator, Page } from '@playwright/test';
import { BasePage } from './base.page';

export class ExportSettingsPage extends BasePage {
  protected readonly path = '/user/settings/export';

  constructor(page: Page, context: BrowserContext, baseUrl: string) {
    super(page, context, baseUrl);
  }

  get copyCitationCheckbox(): Locator {
    return this.page.getByRole('checkbox', { name: 'Use a different format for Copy Citation' });
  }

  get copyCitationCheckboxLabel(): Locator {
    return this.page.getByText('Use a different format for Copy Citation', { exact: true });
  }

  async toggleCopyCitation(): Promise<void> {
    await this.copyCitationCheckboxLabel.click();
  }

  get copyCitationFormatValue(): Locator {
    return this.page.getByTestId('copy-citation-format-selector');
  }

  get copyCitationFormatSelect(): Locator {
    return this.page.getByRole('combobox', { name: 'Copy Citation Format' });
  }

  get exportFormatSelect(): Locator {
    return this.page.getByRole('combobox', { name: /Default Export Format/ });
  }

  linkedHelper(formatLabel: string): Locator {
    return this.page.getByText(`Uses ${formatLabel}, matching your default export format.`);
  }

  get independentHelper(): Locator {
    return this.page.getByText('This format is independent of your default export format.');
  }

  private async chooseFromSelect(containerId: string, label: string): Promise<void> {
    await this.page.locator(`#${containerId}`).click();
    await this.page.getByRole('option', { name: label, exact: true }).click();
  }

  async chooseCopyCitationFormat(label: string): Promise<void> {
    await this.chooseFromSelect('copy-citation-format-selector', label);
  }

  async chooseExportFormat(label: string): Promise<void> {
    await this.chooseFromSelect('default-export-format-selector', label);
  }
}
