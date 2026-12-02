import { defineConfig } from "@playwright/test";

/**
 * Tests de bout en bout dans un vrai navigateur. Ils supposent l'API et le site déjà démarrés (voir e2e/README.md) :
 *   E2E_BASE_URL (défaut http://localhost:3000)  ·  E2E_API_URL (défaut http://localhost:3001)
 * Commande : npm run e2e
 */
export default defineConfig({
  testDir: "./e2e",
  timeout: 90_000,
  retries: process.env.CI ? 1 : 0,
  workers: 1,
  reporter: [["list"]],
  use: {
    baseURL: process.env.E2E_BASE_URL || "http://localhost:3000",
    trace: "retain-on-failure",
    launchOptions: process.env.E2E_CHROME_PATH ? { executablePath: process.env.E2E_CHROME_PATH } : {},
  },
});
