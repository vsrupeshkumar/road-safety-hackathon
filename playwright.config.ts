import { defineConfig } from '@playwright/test'
export default defineConfig({
  testDir: 'tests',
  testMatch: '*.spec.ts',
  workers: 2,
  timeout: 35000,
  use: {
    baseURL: 'http://127.0.0.1:4199',
    launchOptions: { executablePath: process.env.CHROMIUM_PATH },
  },
  webServer: {
    command: 'node server.mjs',
    env: { PORT: '4199', DATA_DIR: '.data/test' },
    url: 'http://127.0.0.1:4199',
    reuseExistingServer: false,
  },
})
