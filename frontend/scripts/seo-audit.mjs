#!/usr/bin/env node
// scripts/seo-audit.mjs — audit SEO technique d'un site Inovexa ERP déjà lancé (npm run build puis npm start), sans dépendance.
//
//   npm run seo:audit -- --base http://localhost:3000 --out ../docs/seo-rapports/data --label avant
//
// Il lit /robots.txt et /sitemap.xml, charge chaque adresse du plan du site (sans suivre les redirections), analyse le HTML renvoyé par
// le serveur (ce que voit un robot qui n'exécute pas le JavaScript), vérifie titres, descriptions, adresses canoniques, hreflang
// (auto-référence et réciprocité), titres H1–H3, images, liens internes (cassés, redirigés, orphelins, profondeur), données structurées,
// Open Graph / Twitter, contenu mince et ressemblance entre pages, puis sonde des adresses particulières (404, redirections, pages privées,
// redirection de langue). Rien n'est modifié : il écrit seulement <out>/audit-<label>-pages.csv, -issues.csv et -summary.json.
// Les fonctions d'analyse sont dans seo-audit-core.mjs (testées par tests/seo-audit-core.test.ts).
import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";
import {
  classifyPath,
  crawlDepth,
  csvCell,
  detectLanguage,
  duplicatesBy,
  internalPath,
  jaccard,
  parseHtml,
  parseSitemap,
  shingles,
  validateJsonLd,
} from "./seo-audit-core.mjs";

const args = Object.fromEntries(
  process.argv.slice(2).reduce((acc, a, i, all) => {
    if (a.startsWith("--")) acc.push([a.slice(2), all[i + 1] && !all[i + 1].startsWith("--") ? all[i + 1] : "true"]);
    return acc;
  }, []),
);
const BASE = (args.base ?? "http://localhost:3000").replace(/\/$/, "");
const SITE = (args.site ?? "https://www.inovexa-erp.com").replace(/\/$/, "");
const OUT = path.resolve(args.out ?? "../docs/seo-rapports/data");
const LABEL = args.label ?? "local";
const RENDER = args.render === "true";
const UA = "InovexaSeoAudit/1.0 (+local)";
const GOOGLEBOT = "Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)";

const THIN = { home: 300, products: 400, sector: 400, market: 400, post: 600, about: 200, contact: 100 };
const issues = [];
const note = (severity, code, p, detail = "") => issues.push({ severity, code, path: p, detail });

/** Charge une adresse sans suivre les redirections. */
async function get(url, headers = {}) {
  const started = performance.now();
  const res = await fetch(url, { redirect: "manual", headers: { "user-agent": UA, ...headers }, signal: AbortSignal.timeout(30000) });
  const ttfb = Math.round(performance.now() - started);
  const buffer = Buffer.from(await res.arrayBuffer());
  const type = res.headers.get("content-type") ?? "";
  return {
    status: res.status,
    location: res.headers.get("location"),
    headers: Object.fromEntries(res.headers.entries()),
    ttfb,
    bytes: buffer.length,
    type,
    body: /text|json|xml|javascript/.test(type) ? buffer.toString("utf8") : "",
  };
}

async function pool(items, worker, size = 8) {
  const results = new Array(items.length);
  let next = 0;
  await Promise.all(
    Array.from({ length: Math.min(size, items.length) }, async () => {
      while (next < items.length) {
        const i = next++;
        results[i] = await worker(items[i], i);
      }
    }),
  );
  return results;
}

function robotsRules(text) {
  const groups = [];
  let current = null;
  const sitemaps = [];
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.replace(/#.*/, "").trim();
    if (!line) continue;
    const [k, ...rest] = line.split(":");
    const key = k.trim().toLowerCase();
    const value = rest.join(":").trim();
    if (key === "user-agent") {
      if (!current || current.rules.length) groups.push((current = { agents: [], rules: [] }));
      current.agents.push(value.toLowerCase());
    } else if (key === "allow" || key === "disallow") current?.rules.push({ type: key, value });
    else if (key === "sitemap") sitemaps.push(value);
  }
  return { groups, sitemaps };
}

function isAllowed(robots, p, agent = "*") {
  const group = robots.groups.find((g) => g.agents.includes(agent)) ?? robots.groups.find((g) => g.agents.includes("*"));
  if (!group) return true;
  let best = { len: -1, allow: true };
  for (const r of group.rules) {
    if (!r.value) continue;
    if (p.startsWith(r.value) && r.value.length > best.len) best = { len: r.value.length, allow: r.type === "allow" };
  }
  return best.allow;
}

const t0 = Date.now();
console.log(`Audit SEO (${LABEL}) — serveur ${BASE}, adresse publique ${SITE}`);

// ───────── robots.txt et plan du site ─────────
const robotsRes = await get(`${BASE}/robots.txt`);
const robots = robotsRules(robotsRes.body);
const sitemapRes = await get(`${BASE}/sitemap.xml`);
const sitemap = parseSitemap(sitemapRes.body);
const entries = sitemap.entries.map((e) => ({ ...e, path: internalPath(e.loc, SITE) }));
console.log(`robots.txt : ${robotsRes.status}, ${robots.sitemaps.length} plan(s) du site déclaré(s) ; sitemap.xml : ${sitemapRes.status}, ${entries.length} adresses (${sitemap.kind})`);
if (sitemap.kind !== "urlset") note("info", "sitemap-index", "/sitemap.xml", `${entries.length} plans enfants`);
if (!robots.sitemaps.some((s) => s === `${SITE}/sitemap.xml`)) note("important", "robots-sans-sitemap", "/robots.txt", "la ligne Sitemap: ne désigne pas le plan du site public");

const seenLoc = new Set();
for (const e of entries) {
  if (!e.path) note("important", "sitemap-adresse-externe", e.loc, "adresse hors du site public");
  if (seenLoc.has(e.loc)) note("important", "sitemap-doublon", e.path ?? e.loc);
  seenLoc.add(e.loc);
  if (e.lastmod && !/^\d{4}-\d{2}-\d{2}(T[\d:.+Z-]+)?$/.test(e.lastmod)) note("mineur", "sitemap-lastmod-invalide", e.path, e.lastmod);
  if (!e.lastmod) note("info", "sitemap-sans-lastmod", e.path);
  if (e.path && !isAllowed(robots, e.path)) note("critique", "sitemap-bloque-par-robots", e.path);
}

// ───────── pages du plan du site ─────────
const sitemapPaths = entries.map((e) => e.path).filter(Boolean);
const pages = new Map();
await pool(sitemapPaths, async (p) => {
  const res = await get(`${BASE}${p}`);
  const meta = classifyPath(p);
  const page = { path: p, ...meta, res, doc: null };
  if (res.status === 200 && /html/.test(res.type)) page.doc = parseHtml(res.body, { site: SITE });
  pages.set(p, page);
});

const sitemapAlternates = new Map(entries.filter((e) => e.path).map((e) => [e.path, e.alternates]));

// ───────── contrôles page par page ─────────
const ogKeys = ["title", "description", "image", "url", "type", "locale", "site_name"];
for (const page of pages.values()) {
  const { path: p, res, doc, lang, type } = page;
  if (res.status !== 200) {
    note("critique", "statut-non-200", p, String(res.status));
    continue;
  }
  if (!doc) {
    note("critique", "pas-de-html", p, res.type);
    continue;
  }
  const expectedUrl = `${SITE}${p === "/" ? "/" : p}`;
  // La racine peut s'écrire avec ou sans barre finale (« https://www.inovexa-erp.com » ou « …/ ») : les deux adresses sont équivalentes.
  const expectedUrlNoSlash = p === "/" ? SITE : `${SITE}${p}`;
  if (!doc.title) note("critique", "titre-absent", p);
  else {
    if (doc.title.length > 60) note("important", "titre-long", p, `${doc.title.length} caractères`);
    if (doc.title.length < 25) note("mineur", "titre-court", p, `${doc.title.length} caractères`);
  }
  if (!doc.description) note("critique", "description-absente", p);
  else {
    if (doc.description.length > 160) note("important", "description-longue", p, `${doc.description.length} caractères`);
    if (doc.description.length < 70) note("mineur", "description-courte", p, `${doc.description.length} caractères`);
  }
  if (!doc.canonical) note("critique", "canonical-absent", p);
  else if (doc.canonical !== expectedUrlNoSlash && doc.canonical !== expectedUrl) note("critique", "canonical-different", p, doc.canonical);
  const robotsTag = `${doc.robots ?? ""} ${res.headers["x-robots-tag"] ?? ""}`.toLowerCase();
  if (/noindex/.test(robotsTag)) note("critique", "noindex-dans-le-plan-du-site", p, robotsTag.trim());
  if (!doc.viewport) note("important", "viewport-absent", p);
  if (doc.lang !== lang) note("important", "lang-html-incorrect", p, `attendu ${lang}, trouvé ${doc.lang}`);
  // Langue réelle du texte : un titre ou un corps écrit dans une autre langue que celle de l'adresse est un défaut de traduction.
  // On ne signale que si l'autre langue l'emporte nettement (écart de 2 points de mots-outils), pour ne pas réagir à un nom de marque.
  const metaLang = detectLanguage(`${doc.title} ${doc.description ?? ""} ${doc.h1.join(" ")}`);
  if (metaLang.lang && metaLang.lang !== lang && metaLang.scores[metaLang.lang] - metaLang.scores[lang] >= 0.02) note("important", "langue-titre-description", p, `attendu ${lang}, détecté ${metaLang.lang}`);
  const bodyLang = detectLanguage(doc.mainText.split(/\s+/).slice(0, 400).join(" "));
  page.detectedLang = bodyLang.lang ?? "";
  if (bodyLang.lang && bodyLang.lang !== lang && bodyLang.scores[bodyLang.lang] - bodyLang.scores[lang] >= 0.02) note("important", "langue-du-contenu", p, `attendu ${lang}, détecté ${bodyLang.lang}`);
  if (doc.og.locale && doc.og.locale.slice(0, 2).toLowerCase() !== lang) note("mineur", "og-locale-incoherent", p, `attendu ${lang}, trouvé ${doc.og.locale}`);
  if (doc.h1.length === 0) note("critique", "h1-absent", p);
  else if (doc.h1.length > 1) note("important", "h1-multiple", p, `${doc.h1.length} balises h1`);
  let previous = 0;
  for (const h of doc.headings) {
    if (previous && h.level > previous + 1) {
      note("mineur", "hierarchie-titres", p, `h${previous} suivi de h${h.level} (« ${h.text.slice(0, 40)} »)`);
      break;
    }
    if (!h.text) note("mineur", "titre-vide", p, `h${h.level} vide`);
    previous = h.level;
  }
  for (const key of ogKeys) if (!doc.og[key]) note("mineur", "og-incomplet", p, `og:${key} absent`);
  if (!doc.twitter.card) note("mineur", "twitter-incomplet", p, "twitter:card absent");
  const noAlt = doc.images.filter((i) => !i.hasAlt);
  if (noAlt.length) note("important", "image-sans-attribut-alt", p, `${noAlt.length} image(s) : ${noAlt.slice(0, 2).map((i) => i.src.slice(0, 60)).join(" ; ")}`);
  const noSize = doc.images.filter((i) => !i.width || !i.height);
  if (noSize.length) note("info", "image-sans-dimensions", p, `${noSize.length}/${doc.images.length}`);
  const ld = validateJsonLd(doc.jsonld);
  page.ldTypes = [...new Set(ld.types)];
  for (const problem of ld.problems) note(problem.code === "avis-ou-note" ? "critique" : "important", `jsonld-${problem.code}`, p, problem.detail);
  if (doc.jsonld.length === 0) note(type === "register" ? "info" : "important", "jsonld-absent", p);
  const thin = THIN[type];
  if (thin && doc.words < thin) note("important", "contenu-mince", p, `${doc.words} mots dans <main> (seuil ${thin})`);
  const internalMain = doc.links.filter((l) => l.path && l.inMain);
  if (["sector", "market", "post", "products"].includes(type) && new Set(internalMain.map((l) => l.path)).size < 3) note("important", "peu-de-liens-internes", p, `${new Set(internalMain.map((l) => l.path)).size} lien(s) interne(s) dans le contenu`);

  // hreflang : auto-référence, x-default, codes valides, correspondance avec le plan du site
  const codes = doc.alternates.map((a) => a.hreflang);
  if (doc.alternates.length === 0 && !["register"].includes(type)) note("important", "hreflang-absent", p);
  if (doc.alternates.length) {
    if (!doc.alternates.some((a) => internalPath(a.href, SITE) === p)) note("important", "hreflang-sans-auto-reference", p);
    if (!codes.includes("x-default")) note("important", "hreflang-sans-x-default", p);
    for (const c of codes) if (!/^(x-default|[a-z]{2}(-[A-Z]{2})?)$/.test(c)) note("important", "hreflang-code-invalide", p, c);
    const fromSitemap = (sitemapAlternates.get(p) ?? []).map((a) => `${a.hreflang}=${internalPath(a.href, SITE)}`).sort().join("|");
    const fromPage = doc.alternates.map((a) => `${a.hreflang}=${internalPath(a.href, SITE)}`).sort().join("|");
    if (fromSitemap && fromSitemap !== fromPage) note("important", "hreflang-page-et-plan-differents", p, `plan : ${fromSitemap} / page : ${fromPage}`);
    if (!fromSitemap) note("mineur", "hreflang-absent-du-plan", p);
  }
}

// réciprocité hreflang
for (const page of pages.values()) {
  if (!page.doc) continue;
  for (const alt of page.doc.alternates) {
    const target = internalPath(alt.href, SITE);
    if (!target || target === page.path) continue;
    const other = pages.get(target);
    if (!other) note("important", "hreflang-cible-hors-plan-du-site", page.path, `${alt.hreflang} → ${target}`);
    else if (!other.doc) note("critique", "hreflang-cible-en-erreur", page.path, `${alt.hreflang} → ${target} (${other.res.status})`);
    else if (!other.doc.alternates.some((a) => internalPath(a.href, SITE) === page.path)) note("critique", "hreflang-non-reciproque", page.path, `${target} ne renvoie pas vers cette page`);
  }
}

// doublons
const okPages = [...pages.values()].filter((pg) => pg.doc);
for (const d of duplicatesBy(okPages.map((pg) => ({ path: pg.path, title: pg.doc.title })), "title")) note("important", "titre-double", d.urls[0], `${d.urls.length} pages : ${d.urls.slice(0, 4).join(", ")}`);
for (const d of duplicatesBy(okPages.map((pg) => ({ path: pg.path, description: pg.doc.description })), "description")) note("important", "description-double", d.urls[0], `${d.urls.length} pages : ${d.urls.slice(0, 4).join(", ")}`);
// Un même titre H1 dans des langues différentes n'est pas un doublon (« Inovexa ERP Textile », « E-commerce », « General » s'écrivent pareil) :
// on compare langue par langue.
for (const d of duplicatesBy(okPages.map((pg) => ({ path: pg.path, h1: pg.doc.h1[0] ? `${pg.lang}|${pg.doc.h1[0]}` : "" })), "h1")) note("mineur", "h1-double", d.urls[0], `${d.urls.length} pages : ${d.urls.slice(0, 4).join(", ")}`);

// ressemblance entre pages d'un même type et d'une même langue (cannibalisation, contenu dupliqué)
const similarity = [];
const groups = new Map();
for (const pg of okPages) {
  if (!["sector", "market", "post"].includes(pg.type)) continue;
  const key = `${pg.lang}|${pg.type}`;
  if (!groups.has(key)) groups.set(key, []);
  groups.get(key).push({ path: pg.path, sh: shingles(pg.doc.mainText) });
}
for (const [key, list] of groups) {
  let maxPair = { a: "", b: "", j: 0 };
  let over = 0;
  for (let i = 0; i < list.length; i++)
    for (let j = i + 1; j < list.length; j++) {
      const score = jaccard(list[i].sh, list[j].sh);
      if (score > maxPair.j) maxPair = { a: list[i].path, b: list[j].path, j: score };
      if (score >= 0.35) {
        over++;
        note(score >= 0.5 ? "important" : "mineur", "contenu-tres-semblable", list[i].path, `${list[j].path} : ${(score * 100).toFixed(0)} % de séquences de 5 mots communes`);
      }
    }
  similarity.push({ group: key, pages: list.length, maxSimilarity: Number(maxPair.j.toFixed(3)), pair: [maxPair.a, maxPair.b], pairsOver35: over });
}

// ───────── liens internes ─────────
const graph = new Map();
const inlinks = new Map();
const inlinksMain = new Map();
const linkTargets = new Set();
for (const pg of okPages) {
  const targets = new Set();
  for (const l of pg.doc.links) {
    if (!l.path) continue;
    const target = l.path.split("?")[0];
    linkTargets.add(target);
    if (target === pg.path) continue;
    targets.add(target);
    inlinks.set(target, (inlinks.get(target) ?? new Set()).add(pg.path));
    if (l.inMain) inlinksMain.set(target, (inlinksMain.get(target) ?? new Set()).add(pg.path));
  }
  graph.set(pg.path, targets);
}
const depth = crawlDepth(graph, ["/"]);
for (const pg of okPages) {
  if (!(inlinks.get(pg.path)?.size > 0) && pg.path !== "/") note("important", "page-orpheline", pg.path, "aucun lien interne vers cette page");
  else if (pg.path !== "/" && !(inlinksMain.get(pg.path)?.size > 0)) note("mineur", "sans-lien-contextuel", pg.path, "liée seulement depuis le menu ou le pied de page");
  const d = depth.get(pg.path);
  if (d === undefined && pg.path !== "/") note("important", "inaccessible-depuis-l-accueil", pg.path);
  else if (d > 3) note("mineur", "profondeur-superieure-a-3", pg.path, `${d} clics`);
}

// cibles des liens qui ne sont pas dans le plan du site : statut réel
const unknownTargets = [...linkTargets].filter((t) => !pages.has(t) && !/\.(png|jpg|jpeg|webp|svg|ico|mp4|pdf|xml|txt|webmanifest|zip)$/i.test(t));
const linkStatus = new Map();
await pool(unknownTargets, async (t) => {
  const r = await get(`${BASE}${t}`);
  linkStatus.set(t, { status: r.status, location: r.location, robots: r.headers["x-robots-tag"] ?? "" });
});
for (const [target, info] of linkStatus) {
  const from = [...(inlinks.get(target) ?? [])];
  if (info.status >= 400) note("critique", "lien-interne-casse", target, `${info.status} — depuis ${from.slice(0, 3).join(", ")}`);
  else if (info.status >= 300) note("important", "lien-interne-redirige", target, `${info.status} → ${info.location} — depuis ${from.slice(0, 3).join(", ")}`);
}
const nonSitemapOk = [...linkStatus].filter(([, i]) => i.status === 200).map(([t, i]) => ({ path: t, noindex: /noindex/i.test(i.robots) }));

// ───────── sondes particulières ─────────
const probes = [];
async function probe(name, url, headers, expect) {
  const r = await get(`${BASE}${url}`, headers);
  const verdict = expect(r);
  probes.push({ name, url, status: r.status, location: r.location, ok: verdict.ok, detail: verdict.detail ?? "", robots: r.headers["x-robots-tag"] ?? "" });
  if (!verdict.ok) note(verdict.severity ?? "important", `sonde-${name}`, url, `${r.status}${r.location ? ` → ${r.location}` : ""} ${verdict.detail ?? ""}`.trim());
  return r;
}
const is = (status, location) => (r) => ({ ok: r.status === status && (location === undefined || (r.location ?? "").replace(SITE, "") === location), detail: `attendu ${status}${location ? ` → ${location}` : ""}` });
await probe("404-page-inconnue", "/zz-inconnu-123", {}, is(404));
await probe("404-secteur-inconnu", "/en/sectors/zz-inconnu", {}, is(404));
await probe("404-marche-inconnu", "/markets/zz-inconnu", {}, is(404));
await probe("404-article-inconnu", "/blog/zz-inconnu", {}, is(404));
await probe("404-es-inconnu", "/es/zz-inconnu", {}, is(404));
await probe("barre-finale", "/products/", {}, (r) => ({ ok: [301, 308].includes(r.status) && (r.location ?? "").replace(SITE, "") === "/products", detail: "attendu 308 vers /products" }));
await probe("ancienne-adresse-index-html", "/index.html", {}, is(301, "/"));
await probe("ancienne-adresse-products-html", "/products.html", {}, is(301, "/en/products"));
await probe("verification-search-console", "/googleac117bf8beba79a1.html", {}, is(200));
await probe("image-partage-fr", "/images/og/inovexa-erp-fr.png", {}, is(200));
await probe("logo", "/images/logo.png", {}, is(200));
await probe("manifest", "/manifest.webmanifest", {}, is(200));
await probe("favicon", "/favicon.ico", {}, is(200));
const query = await get(`${BASE}/products?utm_source=audit`);
const queryDoc = query.status === 200 ? parseHtml(query.body, { site: SITE }) : null;
probes.push({ name: "parametre-utm", url: "/products?utm_source=audit", status: query.status, ok: queryDoc?.canonical === `${SITE}/products`, detail: `canonical ${queryDoc?.canonical}` });
if (queryDoc?.canonical !== `${SITE}/products`) note("important", "sonde-parametre-utm", "/products?utm_source=audit", `canonical ${queryDoc?.canonical}`);

// pages privées : jamais indexables. Exception voulue : /auth/register (inscription gratuite) reste indexable et figure au plan du site
// (décision de la v15, test e2e « inscription et pages publiques indexables ») : elle n'est donc pas dans cette liste.
for (const p of ["/auth/login", "/auth/forgot-password", "/reset-password", "/setup", "/dashboard", "/admin", "/transporteur", "/account"]) {
  const r = await get(`${BASE}${p}`);
  const doc = r.status === 200 ? parseHtml(r.body, { site: SITE }) : null;
  const noindex = /noindex/i.test(`${doc?.robots ?? ""} ${r.headers["x-robots-tag"] ?? ""}`);
  const disallowed = !isAllowed(robots, p);
  probes.push({ name: "page-privee", url: p, status: r.status, location: r.location, ok: r.status !== 200 || noindex || disallowed, detail: `noindex=${noindex} robots.txt=${disallowed ? "bloquée" : "autorisée"}`, robots: r.headers["x-robots-tag"] ?? "" });
  if (r.status === 200 && !noindex && !disallowed) note("critique", "page-privee-indexable", p, `${r.status}`);
}

// redirection automatique de langue : depuis la v17, seule la racine « / » est redirigée d'après le navigateur ou le cookie (jamais pour un robot) ;
// les pages profondes restent à leur adresse. Les sondes ci-dessous consignent le comportement réel du serveur audité.
const EN = { "accept-language": "en-US,en;q=0.9" };
const langProbes = [
  ["accueil-navigateur-anglais", "/", EN],
  ["accueil-navigateur-espagnol", "/", { "accept-language": "es-ES,es;q=0.9" }],
  ["accueil-navigateur-francais", "/", { "accept-language": "fr-FR,fr;q=0.9" }],
  ["accueil-googlebot", "/", { ...EN, "user-agent": GOOGLEBOT }],
  ["accueil-cookie-fr", "/", { ...EN, cookie: "lang=fr" }],
  ["produits-navigateur-anglais", "/products", EN],
  ["produits-navigateur-espagnol", "/products", { "accept-language": "es-ES,es;q=0.9" }],
  ["produits-cookie-en", "/products", { cookie: "lang=en" }],
  ["marche-tunisie-navigateur-anglais", "/markets/tunisia", EN],
  ["article-fr-navigateur-anglais", "/blog/top-erp-tunisia-fr", EN],
];
const langResults = [];
for (const [name, url, headers] of langProbes) {
  const r = await get(`${BASE}${url}`, headers);
  langResults.push({ name, url, status: r.status, location: (r.location ?? "").replace(SITE, ""), vary: r.headers.vary ?? "" });
}

// ───────── rendu navigateur (échantillon) ─────────
const rendered = [];
if (RENDER) {
  const chrome = process.env.CHROME_PATH ?? "/usr/bin/google-chrome";
  for (const p of ["/", "/en", "/products", "/en/sectors/commerce", "/markets/tunisia", "/en/blog/best-open-source-erp"]) {
    const run = spawnSync(chrome, ["--headless=new", "--no-sandbox", "--disable-gpu", "--virtual-time-budget=8000", "--dump-dom", `${BASE}${p}`], { encoding: "utf8", maxBuffer: 64 * 1024 * 1024, timeout: 60000 });
    const dom = parseHtml(run.stdout ?? "", { site: SITE });
    const raw = pages.get(p)?.doc;
    rendered.push({
      path: p,
      rawTitle: raw?.title, domTitle: dom.title, sameTitle: raw?.title === dom.title,
      rawH1: raw?.h1[0], domH1: dom.h1[0], sameH1: raw?.h1[0] === dom.h1[0],
      rawCanonical: raw?.canonical, domCanonical: dom.canonical, sameCanonical: raw?.canonical === dom.canonical,
      rawWords: raw?.words, domWords: dom.words, rawLinks: raw?.links.length, domLinks: dom.links.length,
    });
  }
}

// ───────── sorties ─────────
const bySeverity = { critique: 0, important: 0, mineur: 0, info: 0 };
for (const i of issues) bySeverity[i.severity]++;
const byCode = {};
for (const i of issues) byCode[i.code] = (byCode[i.code] ?? 0) + 1;

const counts = (list, key) => list.reduce((acc, x) => ((acc[x[key]] = (acc[x[key]] ?? 0) + 1), acc), {});
const rows = [...pages.values()].map((pg) => {
  const d = pg.doc;
  return {
    path: pg.path, langue: pg.lang, lang_html: d?.lang ?? "", lang_detectee: pg.detectedLang ?? "", type: pg.type, statut: pg.res.status,
    titre: d?.title ?? "", longueur_titre: d?.title.length ?? "", longueur_description: d?.description?.length ?? "",
    // Même règle que le contrôle « canonical-different » : la racine est acceptée avec ou sans barre finale.
    canonical_ok: d ? (pg.path === "/" ? d.canonical === SITE || d.canonical === `${SITE}/` : d.canonical === `${SITE}${pg.path}`) : "",
    robots: d?.robots ?? "", hreflang: d?.alternates.length ?? "", h1: d?.h1.length ?? "", h2: d?.headings.filter((h) => h.level === 2).length ?? "",
    mots: d?.words ?? "", images: d?.images.length ?? "", images_sans_alt: d?.images.filter((i) => !i.hasAlt).length ?? "",
    liens_internes: d ? new Set(d.links.filter((l) => l.path).map((l) => l.path)).size : "", liens_contextuels: d ? new Set(d.links.filter((l) => l.path && l.inMain).map((l) => l.path)).size : "",
    liens_entrants: inlinks.get(pg.path)?.size ?? 0, liens_entrants_contextuels: inlinksMain.get(pg.path)?.size ?? 0, profondeur: depth.get(pg.path) ?? "",
    donnees_structurees: (pg.ldTypes ?? []).join(" "), ttfb_ms: pg.res.ttfb, octets_html: pg.res.bytes, cache_control: pg.res.headers["cache-control"] ?? "",
  };
});
const header = Object.keys(rows[0]);
const csvPages = [header.join(","), ...rows.sort((a, b) => a.path.localeCompare(b.path)).map((r) => header.map((h) => csvCell(r[h])).join(","))].join("\n");
const sevOrder = { critique: 0, important: 1, mineur: 2, info: 3 };
issues.sort((a, b) => sevOrder[a.severity] - sevOrder[b.severity] || a.code.localeCompare(b.code) || a.path.localeCompare(b.path));
const csvIssues = ["gravite,code,adresse,detail", ...issues.map((i) => [i.severity, i.code, i.path, i.detail].map(csvCell).join(","))].join("\n");

const ttfb = rows.map((r) => r.ttfb_ms).sort((a, b) => a - b);
const words = (type) => rows.filter((r) => r.type === type && r.mots !== "").map((r) => r.mots);
const stats = (list) => (list.length ? { n: list.length, min: Math.min(...list), median: list.sort((a, b) => a - b)[Math.floor(list.length / 2)], max: Math.max(...list) } : null);
const summary = {
  label: LABEL, base: BASE, site: SITE, date: new Date().toISOString(), secondes: Math.round((Date.now() - t0) / 1000),
  robots: { status: robotsRes.status, sitemaps: robots.sitemaps, groupes: robots.groups.map((g) => ({ agents: g.agents, regles: g.rules.map((r) => `${r.type}: ${r.value}`) })) },
  sitemap: { status: sitemapRes.status, type: sitemap.kind, adresses: entries.length, parLangue: counts(rows, "langue"), parType: counts(rows, "type"), avecLastmod: entries.filter((e) => e.lastmod).length, avecVideo: entries.filter((e) => e.videos).length, avecHreflang: entries.filter((e) => e.alternates.length).length },
  pages: { total: rows.length, ok200: rows.filter((r) => r.statut === 200).length, canonicalOk: rows.filter((r) => r.canonical_ok === true).length, sansH1Unique: rows.filter((r) => r.h1 !== 1).length, titre: { min: Math.min(...rows.map((r) => r.longueur_titre).filter(Number.isFinite)), max: Math.max(...rows.map((r) => r.longueur_titre).filter(Number.isFinite)) }, description: { min: Math.min(...rows.map((r) => r.longueur_description).filter(Number.isFinite)), max: Math.max(...rows.map((r) => r.longueur_description).filter(Number.isFinite)) } },
  mots: { accueil: stats(words("home")), produits: stats(words("products")), secteurs: stats(words("sector")), marches: stats(words("market")), articles: stats(words("post")) },
  profondeur: counts(rows.filter((r) => r.profondeur !== ""), "profondeur"),
  ttfbLocal: { min: ttfb[0], mediane: ttfb[Math.floor(ttfb.length / 2)], max: ttfb[ttfb.length - 1] },
  problemes: { parGravite: bySeverity, parCode: byCode },
  ressemblance: similarity,
  liensHorsPlan: { sondes: linkStatus.size, ok200: nonSitemapOk.length, adresses200: nonSitemapOk.slice(0, 40) },
  sondes: probes,
  redirectionLangue: langResults,
  rendu: rendered,
};
fs.mkdirSync(OUT, { recursive: true });
fs.writeFileSync(path.join(OUT, `audit-${LABEL}-pages.csv`), `${csvPages}\n`);
fs.writeFileSync(path.join(OUT, `audit-${LABEL}-problemes.csv`), `${csvIssues}\n`);
fs.writeFileSync(path.join(OUT, `audit-${LABEL}-resume.json`), `${JSON.stringify(summary, null, 2)}\n`);

console.log(`\n${rows.length} pages analysées en ${summary.secondes} s — problèmes : ${bySeverity.critique} critique(s), ${bySeverity.important} important(s), ${bySeverity.mineur} mineur(s), ${bySeverity.info} info`);
for (const [code, n] of Object.entries(byCode).sort((a, b) => b[1] - a[1]).slice(0, 25)) console.log(`  ${String(n).padStart(4)}  ${code}`);
console.log(`Fichiers écrits dans ${OUT}`);
