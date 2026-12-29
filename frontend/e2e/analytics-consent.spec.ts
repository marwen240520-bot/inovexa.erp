import { expect, test, type BrowserContext, type ConsoleMessage, type Page } from "@playwright/test";

/**
 * Mesure d'audience Google Analytics 4 des pages publiques (voir lib/site/analytics.ts et docs/ANALYTICS.md). Sans compte, aucune donnée écrite.
 * La variable NEXT_PUBLIC_GA_MEASUREMENT_ID est figée dans le code au BUILD : ce fichier a donc deux séries, selon le site essayé.
 *   - site construit SANS identifiant (cas normal, E2E_GA_MEASUREMENT_ID absent) : aucune bannière, aucune requête vers Google, aucune règle de
 *     sécurité ajoutée, pas de lien « Gérer les cookies », la politique de confidentialité ne parle pas de Google Analytics ;
 *   - site construit AVEC un identifiant d'essai (E2E_GA_MEASUREMENT_ID=G-TEST123456, le même que celui du build) : accord avant tout script, requête
 *     vers Google seulement après « Accepter », choix mémorisé, « Gérer les cookies », refus qui coupe et efface, écrans connectés jamais mesurés,
 *     et AUCUNE violation de la politique de sécurité (le script de Google est remplacé par un faux fichier : aucune requête réelle vers Google).
 */
const GA_ID = (process.env.E2E_GA_MEASUREMENT_ID ?? "").trim();
const GOOGLE = /^https:\/\/(www\.googletagmanager\.com|[a-z0-9-]+\.google-analytics\.com|analytics\.google\.com)\//;

test.use({ locale: "fr-FR" });

/** Le message d'accueil de Nero (fenêtre modale de l'accueil) est déjà fermé : il masque la page et bloque son défilement. */
test.beforeEach(async ({ context }) => {
  await context.addInitScript(() => { try { sessionStorage.setItem("inovexa:home-welcome-closed", "1"); } catch { /* ignoré */ } });
});

/** Écoute les requêtes vers Google (le faux script de gtag.js répond à la place de Google) et les messages de la console sur la politique de sécurité. */
async function watch(context: BrowserContext, page: Page) {
  const googleRequests: string[] = [];
  const cspMessages: string[] = [];
  await context.route(GOOGLE, async (route) => {
    googleRequests.push(route.request().url());
    // faux gtag.js : ne fait que marquer qu'il a été exécuté
    await route.fulfill({ status: 200, contentType: "application/javascript", body: "window.__gtagStubRuns=(window.__gtagStubRuns||0)+1;" });
  });
  page.on("console", (message: ConsoleMessage) => {
    if (/Content Security Policy|Refused to (load|execute|connect)/i.test(message.text())) cspMessages.push(message.text());
  });
  return { googleRequests, cspMessages };
}

const BANNER = "Choix concernant la mesure d'audience";

if (!GA_ID) {
  test.describe("mesure d'audience INACTIVE (site construit sans identifiant)", () => {
    test("aucune bannière, aucune requête vers Google, aucune règle ajoutée à la politique de sécurité, aucun lien « Gérer les cookies »", async ({ page, context }) => {
      const seen = await watch(context, page);
      for (const url of ["/", "/en", "/es", "/products", "/en/sectors", "/es/markets", "/blog", "/privacy"]) {
        const response = await page.goto(url);
        expect(response?.status(), url).toBe(200);
        await page.waitForTimeout(400);
        await expect(page.getByRole("region", { name: /mesure d'audience|Audience measurement|Medición de audiencia/i }), url).toHaveCount(0);
        await expect(page.getByRole("button", { name: /Gérer les cookies|Cookie settings|Gestionar cookies/ }), url).toHaveCount(0);
        const csp = response?.headers()["content-security-policy"] ?? "";
        expect(csp, url).not.toMatch(/googletagmanager|google-analytics|\*\.google\.com/);
      }
      expect(seen.googleRequests).toEqual([]);
      expect(seen.cspMessages).toEqual([]);
    });

    test("la politique de confidentialité ne parle pas de Google Analytics, puisqu'il n'est pas utilisé", async ({ page }) => {
      for (const url of ["/privacy", "/en/privacy", "/es/privacy"]) {
        await page.goto(url);
        expect(await page.locator("main").innerText(), url).not.toMatch(/Google Analytics/i);
      }
    });
  });
} else {
  test.describe(`mesure d'audience ACTIVE (site construit avec ${GA_ID})`, () => {
    test("avant l'accord : bannière visible, AUCUNE requête vers Google, aucun cookie de mesure ; la politique de sécurité n'ouvre Google qu'aux pages publiques", async ({ page, context }) => {
      const seen = await watch(context, page);
      const response = await page.goto("/products");
      expect(response?.status()).toBe(200);
      const banner = page.getByRole("region", { name: BANNER });
      await expect(banner).toBeVisible();
      await expect(banner.getByRole("button", { name: "Accepter" })).toBeVisible();
      await expect(banner.getByRole("button", { name: "Refuser" })).toBeVisible();
      await expect(banner.getByRole("link", { name: "En savoir plus" })).toHaveAttribute("href", "/privacy#cookies");
      await page.waitForTimeout(1200);
      expect(seen.googleRequests, "aucune requête avant l'accord").toEqual([]);
      expect(await page.evaluate(() => document.cookie)).not.toMatch(/_ga/);
      expect(await page.evaluate(() => typeof (window as unknown as { gtag?: unknown }).gtag)).toBe("undefined");
      // politique de sécurité : les origines de Google Analytics sont ouvertes sur cette page publique…
      const csp = response?.headers()["content-security-policy"] ?? "";
      expect(csp).toMatch(/script-src [^;]*https:\/\/www\.googletagmanager\.com/);
      expect(csp).toMatch(/img-src [^;]*https:\/\/\*\.google-analytics\.com/);
      expect(csp).toMatch(/connect-src [^;]*https:\/\/\*\.google-analytics\.com [^;]*https:\/\/\*\.google\.com/);
      // … et fermées sur les écrans connectés et d'authentification
      for (const url of ["/auth/login", "/auth/register"]) {
        const privateResponse = await page.goto(url);
        const privateCsp = privateResponse?.headers()["content-security-policy"] ?? "";
        expect(privateCsp, url).not.toMatch(/googletagmanager|google-analytics|\*\.google\.com/);
        await expect(page.getByRole("region", { name: BANNER }), url).toHaveCount(0);
      }
      expect(seen.cspMessages).toEqual([]);
    });

    test("« Accepter » : le script de Google se charge (sans violation de la politique de sécurité), le choix est mémorisé, la bannière disparaît", async ({ page, context }) => {
      const seen = await watch(context, page);
      await page.goto("/products");
      await page.getByRole("button", { name: "Accepter" }).click();
      await expect(page.getByRole("region", { name: BANNER })).toHaveCount(0);
      await expect.poll(() => seen.googleRequests.length, { timeout: 10_000 }).toBeGreaterThan(0);
      expect(seen.googleRequests[0]).toBe(`https://www.googletagmanager.com/gtag/js?id=${GA_ID}`);
      // le faux script a bien été exécuté : le navigateur l'a autorisé (nonce + strict-dynamic), et le script d'initialisation en ligne aussi
      await expect.poll(() => page.evaluate(() => (window as unknown as { __gtagStubRuns?: number }).__gtagStubRuns ?? 0), { timeout: 10_000 }).toBe(1);
      const state = await page.evaluate((id) => {
        const w = window as unknown as { dataLayer?: ArrayLike<unknown>[]; gtag?: unknown } & Record<string, unknown>;
        return {
          hasGtag: typeof w.gtag === "function",
          queue: Array.from(w.dataLayer ?? [], (entry) => String(Array.from(entry as ArrayLike<unknown>)[0])),
          disabled: w["ga-disable-" + id],
          stored: localStorage.getItem("inovexa:analytics-consent"),
        };
      }, GA_ID);
      expect(state.hasGtag).toBe(true);
      expect(state.queue).toEqual(["consent", "js", "config"]);
      expect(state.disabled).toBe(false);
      expect(state.stored).toBe("granted");
      expect(seen.cspMessages, "aucune violation de la politique de sécurité").toEqual([]);
      // page suivante du même site : la balise se recharge d'elle-même, sans nouvelle bannière
      seen.googleRequests.length = 0;
      await page.goto("/en/products");
      await expect(page.getByRole("region", { name: /Audience measurement/ })).toHaveCount(0);
      await expect.poll(() => seen.googleRequests.length, { timeout: 10_000 }).toBeGreaterThan(0);
      expect(seen.cspMessages).toEqual([]);
    });

    test("« Refuser » : aucune requête vers Google, ni maintenant ni aux visites suivantes ; le choix est mémorisé", async ({ page, context }) => {
      const seen = await watch(context, page);
      await page.goto("/");
      await page.getByRole("button", { name: "Refuser" }).click();
      await expect(page.getByRole("region", { name: BANNER })).toHaveCount(0);
      expect(await page.evaluate(() => localStorage.getItem("inovexa:analytics-consent"))).toBe("denied");
      for (const url of ["/", "/products", "/es", "/blog"]) {
        await page.goto(url);
        await page.waitForTimeout(600);
        await expect(page.getByRole("region", { name: /mesure d'audience|Audience measurement|Medición de audiencia/i }), url).toHaveCount(0);
      }
      expect(seen.googleRequests).toEqual([]);
      expect(seen.cspMessages).toEqual([]);
    });

    test("« Gérer les cookies » rouvre la bannière ; changer d'avis vers « Refuser » coupe la mesure et efface les cookies de mesure", async ({ page, context }) => {
      const seen = await watch(context, page);
      await page.goto("/products");
      await page.getByRole("button", { name: "Accepter" }).click();
      await expect.poll(() => seen.googleRequests.length, { timeout: 10_000 }).toBeGreaterThan(0);
      // Google dépose ses cookies : ici, des cookies de même nom posés à la main
      await page.evaluate((id) => { document.cookie = "_ga=GA1.1.1.1; path=/"; document.cookie = `_ga_${id.replace("G-", "")}=GS1.1.1; path=/`; document.cookie = "autre=1; path=/"; }, GA_ID);
      // le lien du pied de page (toutes les pages publiques en ont un)
      await page.getByRole("button", { name: "Gérer les cookies" }).click();
      const banner = page.getByRole("region", { name: BANNER });
      await expect(banner).toBeVisible();
      await expect(banner).toBeFocused();
      await banner.getByRole("button", { name: "Refuser" }).click();
      await expect(banner).toHaveCount(0);
      const state = await page.evaluate((id) => ({
        stored: localStorage.getItem("inovexa:analytics-consent"),
        disabled: (window as unknown as Record<string, unknown>)["ga-disable-" + id],
        cookie: document.cookie,
      }), GA_ID);
      expect(state.stored).toBe("denied");
      expect(state.disabled).toBe(true);
      expect(state.cookie).not.toMatch(/_ga/);
      expect(state.cookie).toContain("autre=1");
      // aux visites suivantes : plus de requête
      seen.googleRequests.length = 0;
      await page.goto("/products");
      await page.waitForTimeout(800);
      expect(seen.googleRequests).toEqual([]);
      // et le visiteur peut encore redonner son accord
      await page.getByRole("button", { name: "Gérer les cookies" }).click();
      await page.getByRole("region", { name: BANNER }).getByRole("button", { name: "Accepter" }).click();
      await expect.poll(() => seen.googleRequests.length, { timeout: 10_000 }).toBeGreaterThan(0);
      expect(seen.cspMessages).toEqual([]);
    });

    test("accueil : « Gérer les cookies » dans le pied de page, bannière dans la langue de la page", async ({ page, context }) => {
      const seen = await watch(context, page);
      await page.goto("/en");
      const banner = page.getByRole("region", { name: "Audience measurement choice" });
      await expect(banner).toBeVisible();
      await expect(banner.getByRole("button", { name: "Accept" })).toBeVisible();
      await expect(banner.getByRole("button", { name: "Decline" })).toBeVisible();
      await expect(banner.getByRole("link", { name: "Learn more" })).toHaveAttribute("href", "/en/privacy#cookies");
      await banner.getByRole("button", { name: "Decline" }).click();
      await expect(page.locator("footer").getByRole("button", { name: "Cookie settings" })).toBeVisible();
      await page.goto("/es");
      await expect(page.locator("footer").getByRole("button", { name: "Gestionar cookies" })).toBeVisible();
      expect(seen.googleRequests).toEqual([]);
    });

    test("la politique de confidentialité décrit la mesure d'audience, dans les trois langues", async ({ page }) => {
      for (const [url, pattern] of [["/privacy", /Mesure d'audience \(Google Analytics 4\)/], ["/en/privacy", /Audience measurement \(Google Analytics 4\)/], ["/es/privacy", /Medición de audiencia \(Google Analytics 4\)/]] as const) {
        await page.goto(url);
        expect(await page.locator("main").innerText(), url).toMatch(pattern);
      }
    });

    test("un navigateur qui bloque le stockage : le choix vaut pour la page, la bannière ne reste pas affichée", async ({ page, context }) => {
      await context.addInitScript(() => {
        Object.defineProperty(window, "localStorage", { get() { throw new DOMException("blocked", "SecurityError"); } });
      });
      const seen = await watch(context, page);
      await page.goto("/products");
      await page.getByRole("button", { name: "Refuser" }).click();
      await expect(page.getByRole("region", { name: BANNER })).toHaveCount(0);
      expect(seen.googleRequests).toEqual([]);
    });
  });
}
