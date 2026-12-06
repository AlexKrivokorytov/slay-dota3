import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir: './tests/browser',
  workers: 1,
  use: { baseURL: 'http://localhost:3101', channel: process.platform === 'win32' ? 'msedge' : undefined, headless: true },
  webServer: {
    command: 'npm run dev -- --port 3101',
    url: 'http://localhost:3101/auth',
    reuseExistingServer: false,
    env: {
      BROWSER_TEST: '1', APP_URL: 'http://localhost:3101',
      MONGODB_URI: 'mongodb://127.0.0.1:27019/dota3_browser_test?directConnection=true',
      BOT_API_KEY: 'playwright-only', DISCORD_GUILD_ID: '72345678901234567',
    },
  },
});
