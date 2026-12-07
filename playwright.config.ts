import { defineConfig, devices } from '@playwright/test';

/* O teste ponta a ponta roda no build de produção (com a política de
   conteúdo), servido pelo vite preview, e com o Supabase simulado
   (e2e/mock.ts): sem rede, sem banco e sempre na mesma sexta, 4/12/2026. */
export default defineConfig({
  testDir: 'e2e',
  outputDir: 'test-results',
  timeout: 30_000,
  expect: { timeout: 7_000 },
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [['list'], ['html', { open: 'never', outputFolder: 'playwright-report' }]] : 'list',
  use: {
    baseURL: 'http://localhost:5181',
    locale: 'pt-BR',
    timezoneId: 'America/Sao_Paulo',
    trace: 'off',
  },
  webServer: {
    command: 'npx vite build --logLevel warn && npx vite preview --port 5181 --strictPort',
    url: 'http://localhost:5181',
    reuseExistingServer: !process.env.CI,
    timeout: 180_000,
  },
  projects: [
    { name: 'desktop', use: { ...devices['Desktop Chrome'], viewport: { width: 1440, height: 900 } }, testIgnore: /celular/ },
    { name: 'celular', use: { ...devices['Pixel 7'] }, testMatch: /celular/ },
  ],
});
