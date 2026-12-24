import { defineConfig, devices } from '@playwright/test';

// By default this starts the API and a production build of the frontend.
// Point BASE_URL at a running stack instead, e.g. BASE_URL=http://localhost:8080 for docker compose.
const external = process.env.BASE_URL;
const baseURL = external || 'http://localhost:4173';

export default defineConfig({
  testDir: './tests',
  fullyParallel: false,
  workers: 1,
  retries: process.env.CI ? 1 : 0,
  timeout: 30_000,
  expect: { timeout: 7_000 },
  reporter: process.env.CI ? [['github'], ['html', { open: 'never' }]] : 'list',
  use: {
    baseURL,
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
  },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
  webServer: external ? undefined : [
    {
      command: 'npm start',
      cwd: '../backend',
      url: 'http://localhost:5001/api/health',
      reuseExistingServer: !process.env.CI,
      env: {
        PORT: '5001',
        MONGO_URI: process.env.MONGO_URI || 'mongodb://127.0.0.1:27017/todo-collab-e2e',
        REDIS_URL: process.env.REDIS_URL || '',
        JWT_SECRET: 'e2e-secret',
        AUTH_RATE_LIMIT: '1000',
        LOG_LEVEL: 'warn',
      },
    },
    {
      command: 'npm run build && npx vite preview --port 4173 --strictPort',
      cwd: '../frontend',
      url: 'http://localhost:4173',
      reuseExistingServer: !process.env.CI,
      timeout: 120_000,
    },
  ],
});
