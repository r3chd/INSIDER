import { defineConfig, devices } from '@playwright/test';

const baseURL = 'http://localhost:3100';

export default defineConfig({
  testDir: 'e2e',
  forbidOnly: Boolean(process.env.CI),
  use: { baseURL },
  projects: [{ name: 'phone', use: devices['Pixel 7'] }],
  webServer: {
    command: 'npm run build && npm start',
    url: `${baseURL}/health`,
    env: { PORT: '3100' },
  },
});
