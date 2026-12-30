import { Page, BrowserContext, Locator } from '@playwright/test';
import { BasePage } from './base.page';

export class ClassicFormPage extends BasePage {
  protected readonly path = '/classic-form';

  constructor(page: Page, context: BrowserContext, baseUrl: string) {
    super(page, context, baseUrl);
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

  get authorInput(): Locator {
    return this.page.locator('textarea[name="author"]');
  }

  get titleInput(): Locator {
    return this.page.locator('input[name="title"]');
  }

  get submitButton(): Locator {
    return this.page.getByTestId('classic-form-actions').getByRole('button', { name: /search/i });
  }

  async activeTabValue(): Promise<string | null> {
    return this.activeTab.getAttribute('value');
  }
}
