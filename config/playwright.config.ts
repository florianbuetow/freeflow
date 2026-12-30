import { defineConfig } from '@playwright/test'

export default defineConfig({
  testDir: '../e2e',
  use: {
    baseURL: 'http://127.0.0.1:4173',
  },
  webServer: {
    env: {
      FREEFLOW_DATA_DIR: ':memory:',
      FREEFLOW_BILLING_MODE: 'local',
      FREEFLOW_PUBLIC_URL: 'http://127.0.0.1:4173',
      FREEFLOW_SMTP_URL: '',
      FREEFLOW_MAIL_SPOOL_DIR: '',
      FREEFLOW_GITHUB_TOKEN: '',
      FREEFLOW_GITHUB_CLIENT_ID: '',
      FREEFLOW_GITHUB_CLIENT_SECRET: '',
    },
    command:
      'npm run build && npm run preview -- --host 127.0.0.1 --port 4173 --strictPort --bypass-lock',
    url: 'http://127.0.0.1:4173',
    reuseExistingServer: false,
    timeout: 180_000,
  },
})
