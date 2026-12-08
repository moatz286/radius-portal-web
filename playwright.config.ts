import { defineConfig } from '@playwright/test';
import { globSync } from 'node:fs';

/**
 * Real-browser tests of the owner and provider flows. They need a running API (with its Postgres, empty or not) and
 * this portal: see e2e/README.md. Not part of `npm test`.
 */
const chromium = process.env.E2E_CHROMIUM ?? globSync(`${process.env.HOME}/.cache/ms-playwright/chromium-*/chrome-linux*/chrome`)[0];
export default defineConfig({
  testDir: 'e2e',
  testMatch: '*.spec.ts',
  globalSetup: './e2e/global-setup.ts',
  fullyParallel: false,
  workers: 1,
  retries: 0,
  timeout: 60_000,
  reporter: [['list']],
  use: {
    baseURL: process.env.E2E_PORTAL_URL ?? 'http://localhost:3200',
    viewport: { width: 1360, height: 1000 },
    locale: 'en',
    launchOptions: { executablePath: chromium, args: ['--no-sandbox'] },
  },
});
