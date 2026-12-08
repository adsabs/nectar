import { defineConfig, devices } from '@playwright/test';

export default defineConfig({
  testDir: './tests',
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  grepInvert: process.env.CI ? /@wip/ : undefined,
  retries: 0,
  workers: process.env.CI ? 1 : '50%',
  reporter: 'list',
  timeout: process.env.CI ? 60000 : 30000,

  use: {
    baseURL: process.env.BASE_URL || 'http://127.0.0.1:8000',
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
    video: 'retain-on-failure',
  },

  projects: [
    {
      name: 'chromium',
      use: {
        ...devices['Desktop Chrome'],
        launchOptions: {
          args: ['--use-gl=egl'],
        },
      },
    },
    {
      name: 'firefox',
      testMatch: /search\/ads-compat-mode\.spec\.ts$/,
      use: {
        ...devices['Desktop Firefox'],
      },
    },
  ],
});
