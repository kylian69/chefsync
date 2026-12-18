import { defineConfig, devices } from '@playwright/test'

// Tests fonctionnels sur le build de production (service worker compris).
// CHROMIUM_PATH : navigateur déjà présent sur la machine, si la version ne correspond pas.
const executablePath = process.env.CHROMIUM_PATH || undefined
const PORT = 4187

export default defineConfig({
  testDir: 'tests/e2e',
  fullyParallel: false,
  workers: 1,
  timeout: 60_000,
  expect: { timeout: 5_000 },
  reporter: [['list']],
  use: {
    baseURL: `http://localhost:${PORT}`,
    trace: 'off',
    launchOptions: { executablePath },
    locale: 'fr-FR',
    timezoneId: 'Europe/Paris',
    // Maintien de l'écran allumé, accordé comme sur un téléphone (refusé par défaut sans écran).
    permissions: ['screen-wake-lock'],
  },
  webServer: {
    command: `npx vite preview --port ${PORT} --strictPort`,
    url: `http://localhost:${PORT}`,
    reuseExistingServer: false,
  },
  projects: [
    // Téléphone pliant déplié, tactile : parcours complets.
    { name: 'deplie', use: { viewport: { width: 820, height: 1000 }, hasTouch: true, isMobile: true, deviceScaleFactor: 1 } },
    // Téléphone fermé, portrait et paysage : affichage.
    { name: 'portrait', use: { ...devices['iPhone 13'], defaultBrowserType: 'chromium' }, grep: /@affichage/ },
    { name: 'paysage', use: { ...devices['iPhone 13 landscape'], defaultBrowserType: 'chromium' }, grep: /@affichage/ },
  ],
})
