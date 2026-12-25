import { defineConfig } from '@playwright/test'

// E2E_PORT lets several shards run side by side, each with its own server and data.
const port = process.env.E2E_PORT ?? '4199'
export default defineConfig({
  testDir: 'tests',
  testMatch: '*.spec.ts',
  workers: 2,
  timeout: 35000,
  use: {
    baseURL: `http://127.0.0.1:${port}`,
    launchOptions: { executablePath: process.env.CHROMIUM_PATH },
  },
  webServer: {
    command: 'node server.mjs',
    env: { PORT: port, DATA_DIR: `.data/test${port === '4199' ? '' : `-${port}`}` },
    url: `http://127.0.0.1:${port}`,
    reuseExistingServer: false,
  },
})
