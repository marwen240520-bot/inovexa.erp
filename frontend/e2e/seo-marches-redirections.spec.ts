import { expect, test, type APIRequestContext } from "@playwright/test";

/**
 * Référencement, version 16 (sans compte, aucune donnée écrite) : pages « marché », anciennes adresses « .html », articles écrits en français
 * seulement et maillage interne du blog. Voir docs/SEO.md et docs/SEO-MARCHES.md.
 *   - /markets et /markets/<région> : une page par langue (<html lang>, canonical, hreflang), vrai 404 pour une région inconnue ;
 *   - anciennes adresses « .html » de l'ancien site : 301 en une étape vers la page actuelle ; le fichier de vérification de la Search Console
 *     reste servi tel quel (200, jamais redirigé) ; une adresse « .html » inconnue reste un 404 ;
 *   - un article écrit seulement en français : hreflang « fr » et « x-default » (pas d'adresse anglaise inventée), listé dans le blog français
 *     seulement, adresse d'une autre langue renvoyée (308) vers la bonne ;
 *   - chaque article se termine par « Pour aller plus loin » : deux pays ou régions et deux secteurs, dans sa langue.
 * Les requêtes d'en-têtes ne suivent aucune redirection (maxRedirects: 0) pour lire le vrai statut.
 */
const SITE = (process.env.E2E_BASE_URL || "http://localhost:3000").replace(/\/+$/, "");
type Lang = "fr" | "en" | "es";
const LANGS: Lang[] = ["fr", "en", "es"];
const PREFIX: Record<Lang, string> = { fr: "", en: "/en", es: "/es" };
const MARKETS = ["tunisia", "north-africa", "gulf", "middle-east", "europe", "south-america"];
const CHROME = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0 Safari/537.36";
const ORIGIN = "https://www.inovexa-erp.com";
const VERIFICATION = "/googleac117bf8beba79a1.html";

test.use({ locale: "fr-FR" });

test.beforeEach(async ({ context }) => {
  await context.addInitScript(() => { try { sessionStorage.setItem("inovexa:home-welcome-closed", "1"); } catch { /* ignoré */ } });
});

async function head(request: APIRequestContext, path: string) {
  const response = await request.get(path, { maxRedirects: 0, headers: { "user-agent": CHROME } });
  return { status: response.status(), headers: response.headers(), response };
}

function where(r: { headers: Record<string, string> }): string | null {
  const location = r.headers.location;
  if (!location) return null;
  const url = new URL(location, SITE);
  return url.pathname + url.search;
}

// ───────────────────────── Pages « marché » ─────────────────────────

for (const lang of LANGS) {
  test(`pages marché (${lang}) : une page par région, langue, canonical et hreflang`, async ({ page }) => {
    for (const code of MARKETS) {
      const path = `${PREFIX[lang]}/markets/${code}`;
      const response = await page.goto(path);
      expect(response?.status(), path).toBe(200);
      const info = await page.evaluate(() => ({
        lang: document.documentElement.lang,
        canonical: document.querySelector('link[rel="canonical"]')?.getAttribute("href") ?? null,
        alternates: Object.fromEntries([...document.querySelectorAll('link[rel="alternate"][hreflang]')].map((link) => [link.getAttribute("hreflang"), link.getAttribute("href")])),
        robots: document.querySelector('meta[name="robots"]')?.getAttribute("content") ?? null,
        h1: [...document.querySelectorAll("h1")].map((h) => h.textContent?.trim() ?? ""),
      }));
      expect(info.lang, path).toBe(lang);
      expect(info.canonical, path).toBe(`${ORIGIN}${path}`);
      expect(info.alternates, path).toEqual({ fr: `${ORIGIN}/markets/${code}`, en: `${ORIGIN}/en/markets/${code}`, es: `${ORIGIN}/es/markets/${code}`, "x-default": `${ORIGIN}/en/markets/${code}` });
      expect(info.robots ?? "", path).not.toMatch(/noindex/);
      expect(info.h1, path).toHaveLength(1);
      expect(info.h1[0].length, path).toBeGreaterThan(10);
    }
  });

  test(`page des régions (${lang}) : six régions, chacune avec son lien`, async ({ page }) => {
    const path = `${PREFIX[lang]}/markets`;
    expect((await page.goto(path))?.status()).toBe(200);
    for (const code of MARKETS) {
      await expect(page.locator(`main a[href="${PREFIX[lang]}/markets/${code}"]`).first(), `${path} → ${code}`).toBeVisible();
    }
  });
}

test("région inconnue : vrai statut 404, jamais « 200 »", async ({ request }) => {
  for (const path of ["/markets/xyz", "/en/markets/xyz", "/es/markets/xyz", "/markets/Tunisia", "/markets/tunisia/extra"]) {
    expect((await head(request, path)).status, path).toBe(404);
  }
});

// ───────────────────────── Anciennes adresses « .html » ─────────────────────────

test("anciennes adresses .html : 301 vers la page actuelle ; fichier de vérification de la Search Console servi tel quel", async ({ request }) => {
  const moves: Array<[string, string]> = [
    ["/index.html", "/"],
    ["/products.html", "/en/products"],
    ["/pricing.html", "/en"],
    ["/about.html", "/en/about"],
    ["/blog.html", "/en/blog"],
    ["/blog-best-erp-software.html", "/en/blog/best-erp-software"],
    ["/blog-top-erp-tunisia-fr.html", "/blog/top-erp-tunisia-fr"],
    ["/blog-top-erp-tunisia-es.html", "/es/blog/top-erp-tunisia-es"],
  ];
  for (const [from, to] of moves) {
    const r = await head(request, from);
    expect([r.status, where(r)], from).toEqual([301, to]);
  }
  const verification = await head(request, VERIFICATION);
  expect(verification.status).toBe(200);
  expect(verification.headers.location).toBeUndefined();
  expect(await verification.response.text()).toContain("google-site-verification: googleac117bf8beba79a1.html");
  // adresses jamais publiées : pas de redirection inventée
  for (const unknown of ["/page-inconnue.html", "/blog-prix-erp-tunisie-fr.html"]) expect((await head(request, unknown)).status, unknown).toBe(404);
});

// ───────────────────────── Articles écrits en français seulement ─────────────────────────

const FRENCH_ONLY = [
  "prix-erp-tunisie-fr",
  "comment-choisir-un-erp-pme-tunisie-fr",
  "el-fatoora-facture-electronique-erp-fr",
  "logiciel-gestion-de-stock-fr",
  "eviter-rupture-surstock-pme-fr",
  "gestion-achats-fournisseurs-fr",
  "erp-cloud-ou-sur-site-fr",
];

test("article seulement français : hreflang fr et x-default, canonique, BlogPosting, « Pour aller plus loin » avec deux régions et deux secteurs", async ({ page }) => {
  for (const slug of FRENCH_ONLY) {
    const path = `/blog/${slug}`;
    expect((await page.goto(path))?.status(), path).toBe(200);
    const info = await page.evaluate(() => ({
      lang: document.documentElement.lang,
      canonical: document.querySelector('link[rel="canonical"]')?.getAttribute("href") ?? null,
      alternates: Object.fromEntries([...document.querySelectorAll('link[rel="alternate"][hreflang]')].map((link) => [link.getAttribute("hreflang"), link.getAttribute("href")])),
      h1: [...document.querySelectorAll("h1")].map((h) => h.textContent?.trim() ?? ""),
      ld: [...document.querySelectorAll('script[type="application/ld+json"]')].map((node) => node.textContent ?? "").join(" "),
      nextHeading: document.querySelector("#post-next-steps")?.textContent?.trim() ?? null,
      nextLinks: [...document.querySelectorAll("section[aria-labelledby='post-next-steps'] h3 a")].map((a) => a.getAttribute("href")),
    }));
    expect(info.lang, path).toBe("fr");
    expect(info.canonical, path).toBe(`${ORIGIN}${path}`);
    expect(info.alternates, path).toEqual({ fr: `${ORIGIN}${path}`, "x-default": `${ORIGIN}${path}` });
    expect(info.h1, path).toHaveLength(1);
    expect(info.ld, path).toContain('"BlogPosting"');
    expect(info.nextHeading, path).toBe("Pour aller plus loin");
    expect(info.nextLinks, path).toHaveLength(4);
    expect(info.nextLinks.filter((href) => href?.startsWith("/markets/")), path).toHaveLength(2);
    expect(info.nextLinks.filter((href) => href?.startsWith("/sectors/")), path).toHaveLength(2);
  }
});

test("article seulement français : adresse d'une autre langue renvoyée (308), absent des listes anglaise et espagnole, présent dans la liste française", async ({ request, page }) => {
  for (const wrong of ["/en/blog/prix-erp-tunisie-fr", "/es/blog/prix-erp-tunisie-fr"]) {
    const r = await head(request, wrong);
    expect([r.status, where(r)], wrong).toEqual([308, "/blog/prix-erp-tunisie-fr"]);
  }
  await page.goto("/blog");
  for (const slug of FRENCH_ONLY) await expect(page.locator(`main a[href="/blog/${slug}"]`).first(), slug).toBeVisible();
  for (const list of ["/en/blog", "/es/blog"]) {
    await page.goto(list);
    expect(await page.locator("main a[href$='-fr']").count(), `${list} : aucun lien vers un article français`).toBe(0);
  }
});

test("article anglais : « Go further » en anglais, vers des pages anglaises", async ({ page }) => {
  await page.goto("/en/blog/top-erp-tunisia");
  await expect(page.locator("#post-next-steps")).toHaveText("Go further");
  const links = await page.locator("section[aria-labelledby='post-next-steps'] h3 a").evaluateAll((anchors) => anchors.map((a) => a.getAttribute("href")));
  expect(links).toHaveLength(4);
  for (const href of links) expect(href, String(href)).toMatch(/^\/en\/(markets|sectors)\//);
});

// ───────────────────────── Plan du site ─────────────────────────

test("plan du site : pages marché dans les trois langues, nouveaux articles français, aucune adresse .html", async ({ request }) => {
  const xml = await (await request.get("/sitemap.xml")).text();
  const locs = [...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]);
  for (const code of MARKETS) for (const lang of LANGS) expect(locs, `${lang} ${code}`).toContain(`${ORIGIN}${PREFIX[lang]}/markets/${code}`);
  for (const slug of FRENCH_ONLY) expect(locs, slug).toContain(`${ORIGIN}/blog/${slug}`);
  expect(locs.filter((loc) => loc.endsWith(".html"))).toEqual([]);
});
