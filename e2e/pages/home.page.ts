import { Page, BrowserContext, Locator } from '@playwright/test';
import { BasePage } from './base.page';

export class HomePage extends BasePage {
  protected readonly path = '/';

  constructor(page: Page, context: BrowserContext, baseUrl: string) {
    super(page, context, baseUrl);
  }

  get searchInput(): Locator {
    return this.page.getByTestId('search-input');
  }

  get searchSubmit(): Locator {
    return this.page.getByTestId('search-submit');
  }

  get activeTab(): Locator {
    return this.page.getByTestId('active-tab');
  }

  get modernFormTab(): Locator {
    return this.page.locator('[data-tour="modern-form-tab"]');
  }

  get classicFormTab(): Locator {
    return this.page.locator('[data-tour="classic-form-tab"]');
  }

  get earthScienceBackdrop(): Locator {
    return this.page.getByAltText('Zoomed out Earth');
  }

  async activeTabValue(): Promise<string | null> {
    return this.activeTab.getAttribute('value');
  }

  async search(query: string): Promise<void> {
    await this.searchInput.fill(query);
    await this.searchSubmit.click();
  }

  get searchModeDropdown(): Locator {
    return this.page.locator('[data-tour="search-mode-dropdown"]');
  }

  async selectSearchMode(name: RegExp): Promise<void> {
    await this.searchModeDropdown.click();
    await this.page.getByRole('menuitem').filter({ hasText: name }).click();
  }

  async searchAndSubmit(query: string): Promise<void> {
    await this.searchInput.fill(query);
    await this.page.keyboard.press('Escape');
    await this.searchSubmit.click();
    await this.page.waitForURL(/\/search/);
  }
}
