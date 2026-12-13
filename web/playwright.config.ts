import { defineConfig, devices } from '@playwright/test'
import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

// Runs against the production build. Proof-page sharing state goes to a throwaway folder, so tests never
// approve anything in the real workspace. No Olostep credentials are set: live research must refuse.
const dataDir = process.env.E2E_DATA_DIR ?? mkdtempSync(join(tmpdir(), 'ss-e2e-'))
const chrome = process.env.PLAYWRIGHT_CHROME ?? '/usr/bin/google-chrome'

export default defineConfig({
  testDir: './e2e',
  timeout: 30_000,
  fullyParallel: false,
  workers: 1,
  reporter: [['list']],
  use: { baseURL: 'http://localhost:3100', trace: 'off' },
  projects: [
    { name: 'desktop', use: { ...devices['Desktop Chrome'], viewport: { width: 1440, height: 900 }, launchOptions: { executablePath: chrome } } },
  ],
  webServer: {
    command: 'npx next start --port 3100',
    url: 'http://localhost:3100/switchboard',
    reuseExistingServer: false,
    timeout: 60_000,
    env: { SWITCHSIGNAL_WEB_DATA_DIR: dataDir, SWITCHSIGNAL_DATA_DIR: join(dataDir, 'live'), SWITCHSIGNAL_STORE: '', OLOSTEP_API_KEY: '', SWITCHSIGNAL_MODE: '', SWITCHSIGNAL_OPERATOR_TOKEN: '', SWITCHSIGNAL_CONSOLE_PASSWORD: '' },
  },
})
