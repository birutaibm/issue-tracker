import { defineConfig, devices } from '@playwright/test';

export default defineConfig({
  testDir: './e2e',
  fullyParallel: false,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 2 : 0,
  workers: 1,
  reporter: 'html',
  use: {
    baseURL: 'http://localhost:3000',
    trace: 'on-first-retry',
  },
  projects: [
    {
      name: 'chromium',
      use: { ...devices['Desktop Chrome'] },
    },
  ],
  webServer: {
    command: 'rm -f "$HOME/issue-tracker/.data/database.sqlite" dist/db/migrations/*.d.ts dist/db/migrations/*.d.ts.map dist/db/migrations/20261208000004_create_attachments.* dist/db/migrations/20261211000005_create_attachments.* && npx knex migrate:latest --knexfile knexfile.e2e.cjs && npm run start',
    url: 'http://localhost:3000',
    reuseExistingServer: !process.env.CI,
    timeout: 120000,
  },
});