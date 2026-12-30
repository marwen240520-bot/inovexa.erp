import { expect, request as playwrightRequest, test, type APIRequestContext, type BrowserContext, type Page } from "@playwright/test";

/**
 * Référencement du site public (sans compte, aucune donnée écrite) : adresses par langue, redirections, vrais statuts HTTP, balises et
 * données structurées lues dans les pages réellement servies. Voir docs/SEO.md.
 *   - une adresse par langue : français sans préfixe, /en/… et /es/… ; <html lang>, titre, canonical et hreflang de chaque version ;
 *   - la langue vient de l'adresse ; le cookie « lang » et la langue du navigateur ne servent qu'aux adresses sans préfixe (307), jamais aux robots ;
 *   - le sélecteur de langue du pied de page : vrais liens, navigation complète, cookie mémorisé ;
 *   - anciennes adresses d'articles : 308 vers l'adresse de leur langue ; édition ou article inconnu : vrai statut 404 (jamais « 200 ») ;
 *   - écrans privés : « noindex » dans l'en-tête ; pages publiques : indexables ; en-têtes de cache des images et vidéos ;
 *   - données structurées : JSON-LD valide, types attendus, aucune note ni avis inventé ;
 *   - plan du site et robots.txt cohérents avec les adresses.
 * Les requêtes d'en-têtes ne suivent aucune redirection (maxRedirects: 0) pour lire le vrai statut.
 */
const SITE = (process.env.E2E_BASE_URL || "http://localhost:3000").replace(/\/+$/, "");
type Lang = "fr" | "en" | "es";
const LANGS: Lang[] = ["fr", "en", "es"];
const PREFIX: Record<Lang, string> = { fr: "", en: "/en", es: "/es" };
const CHROME = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0 Safari/537.36";
const GOOGLEBOT = "Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)";

/** Langue du navigateur de test : le français, langue par défaut du site. Avec la langue par défaut de Chromium (« en-US »), une adresse sans
 *  préfixe serait redirigée vers /en (307) : c'est le comportement voulu, que les tests de redirection vérifient à part, en-têtes à l'appui. */
test.use({ locale: "fr-FR" });

/** Le message d'accueil de Nero (fenêtre modale de l'accueil) est déjà fermé : il masque la page. */
test.beforeEach(async ({ context }) => {
  await context.addInitScript(() => { try { sessionStorage.setItem("inovexa:home-welcome-closed", "1"); } catch { /* ignoré */ } });
});

async function head(request: APIRequestContext, path: string, headers: Record<string, string> = {}) {
  const response = await request.get(path, { maxRedirects: 0, headers: { "user-agent": CHROME, ...headers } });
  return { status: response.status(), headers: response.headers(), response };
}

/** Cible d'une redirection, sous forme « chemin + paramètres » : Next.js émet un « Location » relatif (« /en ») pour une adresse du même site. */
function where(r: { headers: Record<string, string> }): string | null {
  const location = r.headers.location;
  if (!location) return null;
  const url = new URL(location, SITE);
  return url.pathname + url.search;
}

/** Oublie la langue mémorisée du visiteur (cookie « lang » et localStorage) : le cas suivant repart comme un premier visiteur. */
async function forgetLanguage(context: BrowserContext, page: Page) {
  await context.clearCookies();
  await page.evaluate(() => { try { localStorage.clear(); } catch { /* page vide : rien à effacer */ } });
}

async function jsonLd(page: Page): Promise<Array<Record<string, any>>> {
  const raw = await page.locator('script[type="application/ld+json"]').allTextContents();
  return raw.map((text) => JSON.parse(text));
}

function types(nodes: unknown): string[] {
  const out: string[] = [];
  const walk = (node: unknown) => {
    if (Array.isArray(node)) node.forEach(walk);
    else if (node && typeof node === "object") {
      const t = (node as Record<string, unknown>)["@type"];
      if (typeof t === "string") out.push(t);
      Object.values(node as Record<string, unknown>).forEach(walk);
    }
  };
  walk(nodes);
  return [...new Set(out)].sort();
}

async function readHead(page: Page) {
  return page.evaluate(() => {
    const meta = (selector: string) => document.querySelector(selector)?.getAttribute("content") ?? null;
    return {
      lang: document.documentElement.lang,
      title: document.title,
      description: meta('meta[name="description"]'),
      robots: meta('meta[name="robots"]'),
      canonical: document.querySelector('link[rel="canonical"]')?.getAttribute("href") ?? null,
      alternates: Object.fromEntries([...document.querySelectorAll('link[rel="alternate"][hreflang]')].map((link) => [link.getAttribute("hreflang"), link.getAttribute("href")])),
      ogUrl: meta('meta[property="og:url"]'),
      ogImage: meta('meta[property="og:image"]'),
      ogLocale: meta('meta[property="og:locale"]'),
      twitterCard: meta('meta[name="twitter:card"]'),
      h1: [...document.querySelectorAll("h1")].map((h) => h.textContent?.trim() ?? ""),
    };
  });
}

// ───────────────────────── Une adresse par langue ─────────────────────────

for (const lang of LANGS) {
  test(`accueil et pages publiques (${lang}) : langue, titre, canonical, hreflang, Open Graph`, async ({ page }) => {
    const base = PREFIX[lang];
    const seen = new Set<string>();
    for (const path of ["", "/products", "/sectors", "/blog", "/about", "/contact", "/privacy", "/terms", "/sectors/commerce"]) {
      const url = `${base}${path}` || "/";
      const response = await page.goto(url);
      expect(response?.status(), url).toBe(200);
      const info = await readHead(page);
      expect(info.lang, url).toBe(lang);
      expect(info.title.length, `${url} : « ${info.title} »`).toBeGreaterThan(10);
      expect(info.title.length, `${url} : « ${info.title} »`).toBeLessThanOrEqual(60);
      expect((info.description ?? "").length, url).toBeGreaterThanOrEqual(100);
      expect((info.description ?? "").length, url).toBeLessThanOrEqual(160);
      // Adresse canonique = l'adresse de la page, sur l'hôte du site ; chaque version annonce les trois langues et x-default (l'anglais)
      expect(info.canonical, url).toMatch(/^https:\/\/www\.inovexa-erp\.com(\/|$)/);
      expect(new URL(info.canonical!).pathname.replace(/\/$/, "") || "/", url).toBe((url.replace(/\/$/, "") || "/"));
      expect(Object.keys(info.alternates).sort(), url).toEqual(["en", "es", "fr", "x-default"]);
      expect(info.alternates[lang], url).toBe(info.canonical);
      expect(info.alternates["x-default"], url).toBe(info.alternates.en);
      expect(info.ogUrl, url).toBe(info.canonical);
      expect(info.ogImage, url).toBe(`https://www.inovexa-erp.com/images/og/inovexa-erp-${lang}.png`);
      expect(info.ogLocale, url).toBe({ fr: "fr_FR", en: "en_US", es: "es_ES" }[lang]);
      expect(info.twitterCard, url).toBe("summary_large_image");
      expect(info.robots, url).toBeNull(); // indexable
      expect(info.h1, url).toHaveLength(1);
      // un titre différent pour chaque page d'une langue
      expect(seen.has(info.title), `titre en double : ${info.title}`).toBe(false);
      seen.add(info.title);
    }
  });
}

test("aucune page publique ne renvoie vers une autre langue (hors sélecteur de langue du pied de page) sauf vers un article publié en anglais seulement, signalé par hreflang", async ({ page }) => {
  for (const lang of LANGS) {
    for (const path of ["", "/products", "/sectors", "/sectors/commerce", "/markets", "/markets/tunisia", "/about", "/contact", "/privacy", "/terms", "/blog"]) {
      await page.goto(`${PREFIX[lang]}${path}` || "/");
      const links = await page.locator("a[href^='/']:not(.st-footer-lang)").evaluateAll((anchors) =>
        anchors.map((a) => ({ href: a.getAttribute("href") ?? "", hreflang: a.getAttribute("hreflang") }))
      );
      const publicHref = /^\/(?:(en|es)(?:\/|$))?(?:$|products|about|contact|privacy|terms|blog|sectors|markets)/;
      for (const { href, hreflang } of links) {
        const match = publicHref.exec(href);
        if (!match) continue; // inscription, connexion… : pas de version par langue
        const target = (match[1] as Lang | undefined) ?? "fr";
        if (target === lang) continue;
        // Seule exception voulue : un article qui n'existe qu'en anglais (/en/blog/<titre>), lié depuis une page française ou espagnole avec hreflang="en".
        expect(/^\/en\/blog\/[^/?#]+$/.test(href) && hreflang === "en", `${lang}${path || "/"} → ${href}`).toBe(true);
      }
    }
  }
});

// ───────────────────────── Redirections par cookie et par langue du navigateur ─────────────────────────

test("racine sans préfixe : cookie « lang » puis langue du navigateur décident (307) ; pages profondes : l'adresse décide ; un robot n'est jamais redirigé", async ({ request }) => {
  // langue du navigateur
  let r = await head(request, "/", { "accept-language": "en-GB,en;q=0.8" });
  expect([r.status, where(r)]).toEqual([307, "/en"]);
  // pages profondes (v17) : l'adresse décide, le navigateur ne redirige pas (le résultat de recherche cliqué a déjà choisi la langue)
  expect((await head(request, "/products", { "accept-language": "es-ES,es;q=0.9" })).status).toBe(200);
  // français ou langue non gérée : aucune redirection
  expect((await head(request, "/", { "accept-language": "fr-FR,fr;q=0.9" })).status).toBe(200);
  expect((await head(request, "/", { "accept-language": "ja,zh;q=0.8" })).status).toBe(200);
  expect((await head(request, "/")).status).toBe(200);
  // le cookie l'emporte sur la langue du navigateur
  expect((await head(request, "/", { cookie: "lang=fr", "accept-language": "en" })).status).toBe(200);
  r = await head(request, "/", { cookie: "lang=en", "accept-language": "es" });
  expect([r.status, where(r)]).toEqual([307, "/en"]);
  expect((await head(request, "/about", { cookie: "lang=en", "accept-language": "es" })).status).toBe(200);
  // un robot voit toujours la page française, quelle que soit sa langue
  r = await head(request, "/", { "user-agent": GOOGLEBOT, "accept-language": "en" });
  expect(r.status).toBe(200);
  expect((await head(request, "/products", { "user-agent": GOOGLEBOT, cookie: "lang=es" })).status).toBe(200);
  // les adresses de langue ne dépendent ni du cookie ni du navigateur
  expect((await head(request, "/en", { cookie: "lang=fr", "accept-language": "es" })).status).toBe(200);
  // /fr/… n'existe pas : redirection définitive vers l'adresse sans préfixe
  r = await head(request, "/fr/products");
  expect([r.status, where(r)]).toEqual([308, "/products"]);
  r = await head(request, "/fr");
  expect([r.status, where(r)]).toEqual([308, "/"]);
  // un article, une page de connexion ou l'API ne sont jamais redirigés d'après la langue
  expect((await head(request, "/blog/erp-news-autonomous-enterprise-2026-fr", { "accept-language": "en" })).status).toBe(200);
  expect((await head(request, "/auth/login", { "accept-language": "en" })).status).toBe(200);
});

test("sélecteur de langue du pied de page : vrais liens, navigation complète, langue mémorisée", async ({ page, context }) => {
  await page.goto("/en/products");
  const footer = page.locator(".st-footer-langs");
  await expect(footer.locator('a[hreflang="fr"]')).toHaveAttribute("href", "/products");
  await expect(footer.locator('a[hreflang="es"]')).toHaveAttribute("href", "/es/products");
  await expect(footer.locator(".is-current")).toHaveText("English");
  // vers l'espagnol : l'adresse, la langue de la page et le cookie changent
  await footer.locator('a[hreflang="es"]').click();
  await page.waitForURL(`${SITE}/es/products`);
  expect((await readHead(page)).lang).toBe("es");
  expect((await context.cookies()).find((cookie) => cookie.name === "lang")?.value).toBe("es");
  // v17 : le cookie espagnol ne redirige que l'accueil sans préfixe (la personne qui revient sur « / » retrouve sa langue)…
  await page.goto("/");
  await page.waitForURL(`${SITE}/es`);
  // … tandis qu'une page profonde sans préfixe reste en français : l'adresse décide, le cookie ne la déplace plus
  await page.goto("/about");
  await expect(page).toHaveURL(`${SITE}/about`);
  expect((await readHead(page)).lang).toBe("fr");
  // retour au français depuis la page espagnole : adresse sans préfixe, cookie « fr », et plus aucune redirection à l'accueil
  await page.goto("/es/about");
  await page.locator('.st-footer-langs a[hreflang="fr"]').click();
  await page.waitForURL(`${SITE}/about`);
  expect((await readHead(page)).lang).toBe("fr");
  expect((await context.cookies()).find((cookie) => cookie.name === "lang")?.value).toBe("fr");
  await page.goto("/");
  await expect(page).toHaveURL(`${SITE}/`);
  await page.goto("/products");
  await expect(page).toHaveURL(`${SITE}/products`);
});

test("sélecteur de langue de l'en-tête : vrais liens vers la même page, l'adresse suit la langue choisie", async ({ page, context }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/");
  await page.locator(".st-lang .st-chip-btn").click();
  const menu = page.locator(".st-lang-menu");
  await expect(menu.locator('a[hreflang="en"]')).toHaveAttribute("href", "/en");
  await expect(menu.locator('a[hreflang="es"]')).toHaveAttribute("href", "/es");
  await menu.locator('a[hreflang="en"]').click();
  await page.waitForURL(`${SITE}/en`);
  expect((await readHead(page)).lang).toBe("en");
  expect((await context.cookies()).find((cookie) => cookie.name === "lang")?.value).toBe("en");
  // même page, autre langue, depuis une page de contenu
  await page.goto("/en/sectors/commerce");
  await page.locator(".st-lang .st-chip-btn").click();
  await expect(page.locator('.st-lang-menu a[hreflang="fr"]')).toHaveAttribute("href", "/sectors/commerce");
  await expect(page.locator('.st-lang-menu a[hreflang="es"]')).toHaveAttribute("href", "/es/sectors/commerce");
});

// ───────────────────────── Articles et pages introuvables ─────────────────────────

test("anciennes adresses des articles : 308 vers l'adresse de leur langue", async ({ request }) => {
  const moves: Array<[string, string]> = [
    ["/blog/best-erp-software", "/en/blog/best-erp-software"],
    ["/blog/erp-news-autonomous-enterprise-2026", "/en/blog/erp-news-autonomous-enterprise-2026"],
    ["/blog/erp-news-autonomous-enterprise-2026-es", "/es/blog/erp-news-autonomous-enterprise-2026-es"],
    ["/en/blog/erp-news-autonomous-enterprise-2026-fr", "/blog/erp-news-autonomous-enterprise-2026-fr"],
    ["/es/blog/best-erp-software", "/en/blog/best-erp-software"],
  ];
  for (const [from, to] of moves) {
    const r = await head(request, from);
    expect([r.status, where(r)], from).toEqual([308, to]);
  }
  for (const stay of ["/blog/erp-news-autonomous-enterprise-2026-fr", "/en/blog/best-erp-software", "/es/blog/erp-news-autonomous-enterprise-2026-es"]) {
    expect((await head(request, stay)).status, stay).toBe(200);
  }
});

test("page introuvable : vrai statut 404, « noindex », page 404 dans la langue de l'adresse avec des liens utiles", async ({ page, request, context }) => {
  const cases: Array<[string, Lang, RegExp]> = [
    ["/sectors/nope", "fr", /Page introuvable/],
    ["/en/sectors/nope", "en", /Page not found/],
    ["/es/sectors/nope", "es", /Página no encontrada/],
    ["/blog/does-not-exist", "fr", /Page introuvable/],
    ["/en/blog/does-not-exist", "en", /Page not found/],
    ["/es/blog/does-not-exist", "es", /Página no encontrada/],
    ["/en/unknown-page", "en", /Page not found/],
    ["/es/unknown-page", "es", /Página no encontrada/],
    ["/pagina-inconnue", "fr", /Page introuvable/],
  ];
  for (const [path, lang, text] of cases) {
    await forgetLanguage(context, page); // la langue mémorisée (posée en visitant /es/…) déciderait de la langue d'une adresse sans préfixe
    expect((await head(request, path)).status, path).toBe(404);
    expect((await head(request, path, { "user-agent": GOOGLEBOT })).status, `${path} (robot)`).toBe(404);
    const response = await page.goto(path);
    expect(response?.status(), path).toBe(404);
    const info = await readHead(page);
    expect(info.lang, path).toBe(lang);
    expect(info.robots, path).toContain("noindex");
    await expect(page.locator("main, body").first()).toContainText(text);
    // des liens pour repartir, dans la langue de la page
    const home = PREFIX[lang] || "/";
    await expect(page.locator(`main a[href="${home}"], a[href="${home}"]`).first()).toBeVisible();
  }
  // une adresse inconnue qui n'est pas une page du site n'indique aucune langue : langue mémorisée du visiteur (cookie « lang »), comme les écrans de l'application
  await forgetLanguage(context, page);
  await context.addCookies([{ name: "lang", value: "es", url: SITE }]);
  await page.goto("/pagina-inconnue");
  expect((await readHead(page)).lang).toBe("es");
  // les pages qui existent répondent toujours 200 (un client HTTP neuf par adresse : une réponse /es/… pose le cookie « lang », qui redirigerait la suivante)
  for (const path of ["/sectors/commerce", "/en/sectors/healthcare", "/es/sectors/other", "/sectors", "/blog", "/en/blog/best-erp-software"]) {
    const fresh = await playwrightRequest.newContext({ baseURL: SITE });
    try {
      const response = await fresh.get(path, { maxRedirects: 0, headers: { "user-agent": CHROME } });
      expect(response.status(), path).toBe(200);
    } finally {
      await fresh.dispose();
    }
  }
});

// ───────────────────────── Écrans privés, robots.txt, plan du site ─────────────────────────

test("écrans privés « noindex » ; inscription et pages publiques indexables", async ({ request }) => {
  for (const path of ["/auth/login", "/auth/forgot-password", "/auth/verify-email", "/reset-password", "/setup", "/account", "/dashboard", "/admin"]) {
    const r = await head(request, path);
    expect(r.status, path).toBe(200);
    expect(r.headers["x-robots-tag"], path).toBe("noindex, nofollow");
  }
  for (const path of ["/auth/register", "/", "/en", "/es/blog", "/sectors/commerce"]) {
    const r = await head(request, path);
    expect(r.headers["x-robots-tag"], path).toBeUndefined();
  }
});

test("robots.txt : pages publiques ouvertes, API et espaces connectés fermés, plan du site sur l'hôte du site", async ({ request }) => {
  const text = await (await request.get("/robots.txt")).text();
  expect(text).toContain("User-Agent: *");
  expect(text).toContain("Allow: /");
  for (const path of ["/api/", "/dashboard/", "/admin/", "/transporteur/"]) expect(text).toContain(`Disallow: ${path}`);
  // les écrans « noindex » doivent rester explorables : sans cela un moteur ne verrait jamais la balise
  for (const path of ["/auth/", "/account", "/setup", "/reset-password"]) expect(text).not.toContain(`Disallow: ${path}`);
  expect(text).toContain("Sitemap: https://www.inovexa-erp.com/sitemap.xml");
  expect(text).not.toMatch(/^Host:/m);
});

test("plan du site : 191 adresses, hreflang réciproques, vidéos, aucune adresse privée", async ({ request }) => {
  const response = await request.get("/sitemap.xml");
  expect(response.status()).toBe(200);
  expect(response.headers()["content-type"]).toContain("xml");
  const xml = await response.text();
  const urls = [...xml.matchAll(/<url>([\s\S]*?)<\/url>/g)].map((m) => m[1]);
  expect(urls).toHaveLength(191);
  const locs = urls.map((u) => /<loc>([^<]+)<\/loc>/.exec(u)![1]);
  expect(new Set(locs).size).toBe(locs.length);
  for (const loc of locs) {
    expect(loc, loc).toMatch(/^https:\/\/www\.inovexa-erp\.com(\/|$)/);
    expect(loc, loc).not.toMatch(/\/(dashboard|admin|transporteur|api|auth\/login|auth\/forgot|account|setup|reset-password)/);
  }
  // réciprocité : chaque version listée est elle-même dans le plan et annonce les mêmes versions
  const alternates = new Map<string, string>();
  urls.forEach((u, i) => alternates.set(locs[i], [...u.matchAll(/hreflang="([^"]+)"[^>]*href="([^"]+)"/g)].map((m) => `${m[1]}=${m[2]}`).sort().join("|")));
  for (const [loc, signature] of alternates) {
    if (!signature) continue;
    for (const pair of signature.split("|")) {
      const href = pair.slice(pair.indexOf("=") + 1);
      expect(alternates.has(href), `${loc} → ${href}`).toBe(true);
      expect(alternates.get(href), `${loc} ↔ ${href}`).toBe(signature);
    }
  }
  expect((xml.match(/<video:video>/g) ?? []).length).toBe(3);
  for (const lang of LANGS) {
    expect(xml).toContain(`https://www.inovexa-erp.com/images/video/inovexa-demo-${lang}.jpg`);
    expect(xml).toContain(`https://www.inovexa-erp.com/videos/inovexa-demo-${lang}.mp4`);
  }
});

// ───────────────────────── Données structurées ─────────────────────────

for (const lang of LANGS) {
  test(`données structurées (${lang}) : JSON-LD valide, types attendus, rien d'inventé`, async ({ page }) => {
    const base = PREFIX[lang];
    // accueil : organisation, site, page, application gratuite, vidéo
    await page.goto(base || "/");
    let blocks = await jsonLd(page);
    let found = types(blocks);
    for (const type of ["Organization", "WebSite", "WebPage", "SoftwareApplication", "VideoObject", "Offer", "PostalAddress", "ContactPoint"]) expect(found, `accueil ${lang}`).toContain(type);
    const flat = JSON.stringify(blocks);
    // pas de note, d'avis ni de témoignage : le site n'en publie aucun
    expect(flat).not.toMatch(/AggregateRating|"Review"|ratingValue|reviewCount/);
    const app = blocks.flatMap((b) => b["@graph"] ?? [b]).find((node: any) => node["@type"] === "SoftwareApplication");
    expect(app.offers.price).toBe("0");
    expect(app.isAccessibleForFree).toBe(true);
    const video = blocks.flatMap((b) => b["@graph"] ?? [b]).find((node: any) => node["@type"] === "VideoObject");
    expect(video.contentUrl).toBe(`https://www.inovexa-erp.com/videos/inovexa-demo-${lang}.mp4`);
    expect(video.thumbnailUrl[0]).toBe(`https://www.inovexa-erp.com/images/video/inovexa-demo-${lang}.jpg`);
    expect(video.duration).toBe("PT1M0S");

    // fiche secteur : fil d'Ariane, application, questions fréquentes
    await page.goto(`${base}/sectors/commerce`);
    blocks = await jsonLd(page);
    found = types(blocks);
    for (const type of ["BreadcrumbList", "SoftwareApplication", "FAQPage", "Question", "Answer"]) expect(found, `secteur ${lang}`).toContain(type);
    const crumbs = blocks.flatMap((b) => b["@graph"] ?? [b]).find((node: any) => node["@type"] === "BreadcrumbList");
    expect(crumbs.itemListElement.map((i: any) => i.position)).toEqual([1, 2, 3]);
    for (const item of crumbs.itemListElement) expect(item.item).toMatch(/^https:\/\/www\.inovexa-erp\.com/);

    // blog : liste
    await page.goto(`${base}/blog`);
    found = types(await jsonLd(page));
    for (const type of ["Blog", "ItemList"]) expect(found, `blog ${lang}`).toContain(type);
  });
}

test("article : BlogPosting signé par l'organisation (jamais une personne inventée), image et dates", async ({ page }) => {
  await page.goto("/en/blog/best-erp-software");
  const blocks = await jsonLd(page);
  const post: any = blocks.flatMap((b) => b["@graph"] ?? [b]).find((node: any) => node["@type"] === "BlogPosting");
  expect(post).toBeTruthy();
  expect(post.author["@type"]).toBe("Organization");
  expect(post.datePublished).toMatch(/^\d{4}-\d{2}-\d{2}/);
  expect(post.image[0]).toBe("https://www.inovexa-erp.com/images/og/inovexa-erp-en.png");
  expect(post.inLanguage).toBe("en");
  const info = await readHead(page);
  expect(info.canonical).toBe("https://www.inovexa-erp.com/en/blog/best-erp-software");
  expect(info.title.length).toBeLessThanOrEqual(60);
  await expect(page.locator("nav[aria-label] ol li").first()).toBeVisible(); // fil d'Ariane visible
});

test("fin d'article : l'inscription gratuite est proposée, même quand l'article se termine sur « Réserver un appel »", async ({ page }) => {
  // Ces trois articles (un par langue) n'avaient que « Réserver un appel » (/contact) comme appel à l'action.
  const cases: Array<[string, RegExp]> = [
    ["/en/blog/best-erp-software", /Get started free/],
    ["/blog/erp-hidden-costs-fr", /Commencer gratuitement/],
    ["/es/blog/erp-hidden-costs-es", /Empezar gratis/],
  ];
  for (const [path, label] of cases) {
    await page.goto(path);
    const band = page.locator(".st-cta-band");
    await expect(band.locator('a[href="/contact"], a[href$="/contact"]').first(), path).toBeVisible(); // l'appel d'origine est conservé
    const register = band.locator('a[href="/auth/register"]');
    await expect(register, path).toHaveCount(1);
    await expect(register, path).toHaveText(label);
  }
});

// ───────────────────────── Fichiers servis : images, vidéos, manifeste ─────────────────────────

test("image de fond de l'accueil légère (AVIF puis WebP), à largeur choisie par l'écran, avec dimensions réservées", async ({ page, context }) => {
  const heroRequests: Array<{ url: string; type: string; size: number }> = [];
  page.on("response", async (response) => {
    const url = response.url();
    if (url.includes("/images/hero/") || url.endsWith("/images/3.png")) heroRequests.push({ url: url.replace(SITE, ""), type: response.headers()["content-type"] ?? "", size: Number(response.headers()["content-length"] ?? 0) });
  });
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/");
  await expect(page.locator("picture img").first()).toHaveJSProperty("complete", true);
  const picture = await page.evaluate(() => {
    const img = document.querySelector("picture img") as HTMLImageElement;
    return { src: img.currentSrc.replace(location.origin, ""), width: img.getAttribute("width"), height: img.getAttribute("height"), natural: img.naturalWidth, fetchpriority: img.getAttribute("fetchpriority"), sources: [...document.querySelectorAll("picture source")].map((s) => s.getAttribute("type")) };
  });
  expect(picture.sources).toEqual(["image/avif", "image/webp"]);
  expect(picture.src).toMatch(/^\/images\/hero\/hero-1672-[0-9a-f]{10}\.avif$/);
  expect([picture.width, picture.height]).toEqual(["1672", "941"]);
  expect(picture.fetchpriority).toBe("high");
  expect(picture.natural).toBeGreaterThan(0);
  expect(heroRequests.some((request) => request.url.endsWith(".png"))).toBe(false); // le PNG de 1,2 Mo n'est plus chargé
  expect(heroRequests.length).toBeGreaterThan(0);
  for (const request of heroRequests) expect(request.size, request.url).toBeLessThan(80 * 1024);
  // téléphone : la version étroite
  const phone = await context.newPage();
  await phone.setViewportSize({ width: 390, height: 844 });
  await phone.addInitScript(() => { try { sessionStorage.setItem("inovexa:home-welcome-closed", "1"); } catch { /* ignoré */ } });
  await phone.goto("/en");
  await expect(phone.locator("picture img").first()).toHaveJSProperty("complete", true);
  expect(await phone.evaluate(() => (document.querySelector("picture img") as HTMLImageElement).currentSrc)).toMatch(/hero-640-[0-9a-f]{10}\.avif$/);
  // l'écran de chargement ne bloque plus la page plus de quelques secondes
  await expect(phone.locator(".hp-loader")).toHaveCount(0, { timeout: 6_000 });
  await phone.close();
});

test("en-têtes de cache : image de fond à empreinte (un an), vidéos (une semaine), manifeste, icônes", async ({ request, page }) => {
  await page.goto("/");
  const hero = await page.evaluate(() => (document.querySelector("picture img") as HTMLImageElement).currentSrc.replace(location.origin, ""));
  expect((await head(request, hero)).headers["cache-control"]).toBe("public, max-age=31536000, immutable");
  const video = await head(request, "/videos/inovexa-demo-fr.mp4");
  expect(video.headers["cache-control"]).toContain("max-age=604800");
  const manifest = await request.get("/manifest.webmanifest");
  expect(manifest.status()).toBe(200);
  const data = await manifest.json();
  expect(data).toMatchObject({ name: "Inovexa ERP", start_url: "/", display: "standalone" });
  for (const icon of data.icons) expect((await request.get(icon.src)).status(), icon.src).toBe(200);
  expect((await request.get("/images/icons/apple-touch-icon.png")).status()).toBe(200);
  // /favicon.ico : demandé par défaut par les navigateurs et plusieurs robots (404 avant la v17)
  const favicon = await head(request, "/favicon.ico");
  expect(favicon.status).toBe(200);
  expect(favicon.headers["content-type"]).toContain("image/");
  expect((await request.get("/images/icons/favicon-96.png")).status()).toBe(200);
  for (const lang of LANGS) {
    expect((await request.get(`/images/og/inovexa-erp-${lang}.png`)).status()).toBe(200);
    expect((await request.get(`/images/video/inovexa-demo-${lang}.jpg`)).status()).toBe(200);
  }
});

test("page d'accueil : liens vers les secteurs, le blog et les pages, dans la langue de la page ; aucune erreur dans la console", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("console", (message) => { if (message.type() === "error" && !/ERR_CONNECTION_REFUSED|Failed to load resource/.test(message.text())) errors.push(message.text()); });
  for (const lang of LANGS) {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto(PREFIX[lang] || "/");
    const nav = page.locator("header nav a[href]");
    const hrefs = await nav.evaluateAll((links) => links.map((a) => a.getAttribute("href")));
    for (const path of ["/products", "/sectors", "/blog", "/about", "/contact"]) expect(hrefs, `${lang} ${path}`).toContain(`${PREFIX[lang]}${path}`);
    // au moins un lien vers une fiche secteur
    expect((await page.locator(`a[href^="${PREFIX[lang]}/sectors/"]`).count()), lang).toBeGreaterThan(5);
  }
  expect(errors).toEqual([]);
});

/** Décode les entités que React met dans le HTML servi (apostrophes, esperluettes…). */
function decodeHtml(text: string): string {
  return text.replace(/&#x27;|&#39;/g, "'").replace(/&quot;/g, '"').replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&amp;/g, "&");
}

/** Titre, description, titres h1, adresse canonique, hreflang et langue du document, lus dans le HTML réellement servi. */
function readServedHead(html: string) {
  return {
    lang: /<html lang="([^"]+)"/.exec(html)?.[1] ?? null,
    title: decodeHtml(/<title>([^<]*)<\/title>/.exec(html)?.[1] ?? ""),
    description: decodeHtml(/<meta name="description" content="([^"]*)"/.exec(html)?.[1] ?? ""),
    h1: [...html.matchAll(/<h1[^>]*>([\s\S]*?)<\/h1>/g)].map((m) => decodeHtml(m[1].replace(/<[^>]+>/g, "").trim())),
    canonical: /<link rel="canonical" href="([^"]+)"/.exec(html)?.[1] ?? null,
    alternates: Object.fromEntries([...html.matchAll(/<link rel="alternate" hrefLang="([^"]+)" href="([^"]+)"/g)].map((m) => [m[1], m[2]])),
  };
}

/** Pays de l'internaute → texte de l'accueil. L'en-tête « x-vercel-ip-country » est posé par Vercel à partir de l'adresse IP ; sans lui (ou pour un
 *  pays inconnu), le texte général s'affiche. Seuls le titre, la description et le h1 changent : adresse, langue, canonical et hreflang restent ceux de la langue. */
const HOME_BY_COUNTRY: Array<{ lang: Lang; country: string | null; title: RegExp; h1: RegExp }> = [
  { lang: "fr", country: "TN", title: /Tunisie.*centralisé/, h1: /^ERP gratuit pour la Tunisie : intelligent, efficace et centralisé$/ },
  { lang: "fr", country: "AE", title: /Golfe/, h1: /^ERP gratuit pour le Golfe : gérez toute l'entreprise, en équipe$/ },
  { lang: "fr", country: "ES", title: /Europe/, h1: /^ERP gratuit pour l'Europe/ },
  { lang: "fr", country: null, title: /^ERP gratuit en ligne \| Inovexa ERP/, h1: /^ERP gratuit en ligne : gérez toute votre entreprise$/ },
  { lang: "fr", country: "ZZ", title: /^ERP gratuit en ligne \| Inovexa ERP/, h1: /^ERP gratuit en ligne : gérez toute votre entreprise$/ },
  { lang: "en", country: "TN", title: /Tunisia.*centralized/, h1: /^Free ERP for Tunisia: intelligent, efficient and centralized$/ },
  { lang: "en", country: "SA", title: /Gulf/, h1: /^Free ERP for the Gulf: run your whole business as a team$/ },
  { lang: "en", country: null, title: /^Free Online ERP Software \| Inovexa ERP/, h1: /^Free online ERP to run your whole business$/ },
  { lang: "es", country: "TN", title: /Túnez.*centralizado/, h1: /^ERP gratuito para Túnez: inteligente, eficaz y centralizado$/ },
  { lang: "es", country: "CO", title: /Sudamérica/, h1: /^ERP gratuito para Sudamérica: pagos parciales y recordatorios$/ },
  { lang: "es", country: null, title: /^ERP gratuito en línea \| Inovexa ERP/, h1: /^ERP gratuito en línea para gestionar toda su empresa$/ },
];

test("accueil : titre, description et h1 suivent le pays de l'internaute ; adresse, langue, canonical et hreflang ne changent pas ; pas de point vert", async ({ request }) => {
  const get = async (lang: Lang, country: string | null) => {
    const response = await request.get(PREFIX[lang] || "/", {
      maxRedirects: 0,
      headers: { "user-agent": CHROME, "accept-language": { fr: "fr-FR,fr;q=0.9", en: "en-US,en;q=0.9", es: "es-ES,es;q=0.9" }[lang], ...(country ? { "x-vercel-ip-country": country } : {}) },
    });
    expect(response.status(), `${lang} ${country}`).toBe(200);
    const html = await response.text();
    return { head: readServedHead(html), html, cache: response.headers()["cache-control"] ?? "" };
  };
  for (const row of HOME_BY_COUNTRY) {
    const label = `${row.lang} · ${row.country ?? "sans en-tête"}`;
    const page = await get(row.lang, row.country);
    const general = await get(row.lang, null);
    expect(page.head.title, label).toMatch(row.title);
    expect(page.head.title.length, label).toBeLessThanOrEqual(60);
    expect(page.head.description.length, label).toBeGreaterThanOrEqual(110);
    expect(page.head.description.length, label).toBeLessThanOrEqual(160);
    expect(page.head.h1, label).toHaveLength(1);
    expect(page.head.h1[0], label).toMatch(row.h1);
    // ce qui ne dépend pas du pays : langue du document, adresse canonique, hreflang
    expect(page.head.lang, label).toBe(row.lang);
    expect(page.head.canonical, label).toBe(general.head.canonical);
    expect(page.head.alternates, label).toEqual(general.head.alternates);
    expect(Object.keys(page.head.alternates).sort(), label).toEqual(["en", "es", "fr", "x-default"]);
    // la page change selon le visiteur : aucun cache partagé ne doit la réutiliser pour un autre pays
    expect(page.cache, label).toMatch(/private|no-store/);
    // le point vert et son texte (ancien badge) ont disparu ; la section « marché » mène aux six pages de région
    expect(page.html, label).not.toMatch(/hp-live-dot|hp-badge|hpPing/);
    const marketLinks = new Set([...page.html.matchAll(/href="(?:\/en|\/es)?\/markets\/([a-z-]+)"/g)].map((m) => m[1]));
    expect([...marketLinks].sort(), label).toEqual(["europe", "gulf", "middle-east", "north-africa", "south-america", "tunisia"]);
  }
  // le français reste à la racine : /fr répond 308 vers /
  const fr = await head(request, "/fr");
  expect(fr.status).toBe(308);
  expect(where(fr)).toBe("/");
});

/** Contrôle de non-régression : les adresses internes que Next réécrit gardent leur adresse dans le navigateur. */
test("l'adresse affichée reste /en/products (réécriture interne), sans redirection visible", async ({ page }: { page: Page; context: BrowserContext }) => {
  const response = await page.goto("/en/products");
  expect(response?.status()).toBe(200);
  expect(response?.request().redirectedFrom()).toBeNull();
  await expect(page).toHaveURL(`${SITE}/en/products`);
});
