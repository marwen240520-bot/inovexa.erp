import { defineConfig, devices } from "@playwright/test";

/**
 * Tests de bout en bout dans un vrai navigateur. Ils supposent l'API et le site déjà démarrés (voir e2e/README.md) :
 *   E2E_BASE_URL (défaut http://localhost:3000)  ·  E2E_API_URL (défaut http://localhost:3001)
 * Commande : npm run e2e
 *
 * Trois séries :
 *  - « parcours »  : les parcours qui passent eux-mêmes par l'écran d'inscription (dossier e2e/, un fichier par parcours) ;
 *  - « bureau »    : les parcours des modules du cœur (e2e/modules) dans un navigateur de bureau (1280 × 800) ;
 *  - « mobile »    : les parcours essentiels (affichage, clients, produits, caisse, RH, devis → facture → règlement, écrans du secteur, accueil, guide de démarrage) dans un
 *                    navigateur de téléphone (412 × 915, tactile).
 * Chaque série crée ses propres sociétés d'essai : jamais de données partagées entre appareils.
 */
const launchOptions = process.env.E2E_CHROME_PATH ? { executablePath: process.env.E2E_CHROME_PATH } : {};

export default defineConfig({
  testDir: "./e2e",
  timeout: 90_000,
  expect: { timeout: 10_000 },
  retries: process.env.CI ? 1 : 0,
  workers: 1,
  reporter: [["list"]],
  use: {
    baseURL: process.env.E2E_BASE_URL || "http://localhost:3000",
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
    launchOptions,
  },
  projects: [
    { name: "parcours", testIgnore: "modules/**" },
    // `mobile-pages.spec.ts` mesure une centaine de pages sur téléphone : il ne tourne que dans le projet « mobile ».
    { name: "bureau", testMatch: "modules/**/*.spec.ts", testIgnore: "modules/mobile-pages.spec.ts", use: { viewport: { width: 1280, height: 800 } } },
    {
      name: "mobile",
      testMatch: [
        "modules/affichage.spec.ts", "modules/clients.spec.ts", "modules/produits.spec.ts", "modules/caisse.spec.ts", "modules/rh.spec.ts",
        "modules/devis-facture-reglement.spec.ts", "modules/secteur.spec.ts", "modules/accueil-bureau.spec.ts", "modules/accueil-graphiques.spec.ts", "modules/accueil-presentation.spec.ts", "modules/guide-demarrage.spec.ts", "modules/reglages-drapeau.spec.ts", "modules/mobile-pages.spec.ts",
      ],
      use: { ...devices["Pixel 7"] },
    },
  ],
});
