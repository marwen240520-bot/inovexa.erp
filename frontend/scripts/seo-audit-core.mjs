// scripts/seo-audit-core.mjs — fonctions pures de l'audit SEO : analyse d'un document HTML, du plan du site et des données structurées.
// Aucune dépendance : des expressions régulières suffisent pour le HTML rendu côté serveur par Next.js. Testé par tests/seo-audit-core.test.ts ;
// utilisé par scripts/seo-audit.mjs (explore un serveur lancé et écrit les rapports de docs/seo-rapports/data).

const ENTITIES = { "&amp;": "&", "&quot;": '"', "&#x27;": "'", "&#39;": "'", "&lt;": "<", "&gt;": ">", "&nbsp;": " " };

/** Remplace les entités HTML courantes par leur caractère. */
export function decodeEntities(text) {
  return String(text).replace(/&(?:amp|quot|lt|gt|nbsp|#x27|#39);/g, (m) => ENTITIES[m] ?? m);
}

/** Attributs d'une balise ouvrante : { nom en minuscules: valeur }. Un attribut sans valeur vaut "". */
export function parseAttributes(tag) {
  const out = {};
  const inner = String(tag).replace(/^<\s*[a-zA-Z][\w:-]*/, "").replace(/\/?>$/, "");
  for (const m of inner.matchAll(/([^\s"'<>/=]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+)))?/g)) {
    out[m[1].toLowerCase()] = decodeEntities(m[2] ?? m[3] ?? m[4] ?? "");
  }
  return out;
}

/** Texte visible d'un fragment HTML (sans scripts, styles, SVG ni commentaires). */
export function visibleText(fragment) {
  return decodeEntities(
    String(fragment)
      .replace(/<!--[\s\S]*?-->/g, " ")
      .replace(/<(script|style|noscript|svg|template)\b[\s\S]*?<\/\1>/gi, " ")
      .replace(/<[^>]+>/g, " "),
  )
    .replace(/\s+/g, " ")
    .trim();
}

/** Nombre de mots (suites contenant une lettre ou un chiffre). */
export function countWords(text) {
  return String(text)
    .split(/\s+/)
    .filter((w) => /[\p{L}\p{N}]/u.test(w)).length;
}

/** Normalise une adresse du site : sans hôte, sans ancre, sans barre finale (sauf la racine). Renvoie null pour une adresse externe ou sans lien. */
export function internalPath(href, site) {
  if (!href) return null;
  let h = String(href).trim();
  if (/^(mailto:|tel:|javascript:|data:|#)/i.test(h)) return null;
  if (site && h.startsWith(site)) h = h.slice(site.length) || "/";
  else if (/^[a-z][a-z0-9+.-]*:\/\//i.test(h) || h.startsWith("//")) return null;
  h = h.split("#")[0];
  if (!h.startsWith("/")) return null;
  if (h.length > 1) h = h.replace(/\/+(?=\?|$)/, "");
  return h || "/";
}

/** Analyse un document HTML complet. */
export function parseHtml(html, { site } = {}) {
  const source = String(html);
  const htmlTag = source.match(/<html\b[^>]*>/i)?.[0] ?? "";
  const lang = parseAttributes(htmlTag).lang ?? null;
  const title = decodeEntities(source.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1] ?? "").trim();

  const meta = {};
  const og = {};
  const twitter = {};
  for (const m of source.matchAll(/<meta\b[^>]*>/gi)) {
    const a = parseAttributes(m[0]);
    const key = (a.name ?? a.property ?? "").toLowerCase();
    if (!key || a.content === undefined) continue;
    if (key.startsWith("og:")) og[key.slice(3)] = a.content;
    else if (key.startsWith("twitter:")) twitter[key.slice(8)] = a.content;
    else meta[key] = a.content;
  }

  let canonical = null;
  const alternates = [];
  for (const m of source.matchAll(/<link\b[^>]*>/gi)) {
    const a = parseAttributes(m[0]);
    const rel = (a.rel ?? "").toLowerCase();
    if (rel === "canonical") canonical = a.href ?? null;
    if (rel === "alternate" && a.hreflang) alternates.push({ hreflang: a.hreflang, href: a.href ?? "" });
  }

  const jsonld = [];
  for (const m of source.matchAll(/<script\b[^>]*type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi)) {
    try {
      jsonld.push({ data: JSON.parse(m[1]), error: null });
    } catch (e) {
      jsonld.push({ data: null, error: String(e.message ?? e) });
    }
  }

  const mainStart = source.search(/<main\b/i);
  const mainEnd = source.search(/<\/main>/i);
  const hasMain = mainStart >= 0 && mainEnd > mainStart;
  const mainHtml = hasMain ? source.slice(mainStart, mainEnd) : (source.match(/<body\b[\s\S]*<\/body>/i)?.[0] ?? source);
  const inMain = (index) => hasMain && index >= mainStart && index <= mainEnd;

  const headings = [];
  for (const m of mainHtml.matchAll(/<h([1-6])\b[^>]*>([\s\S]*?)<\/h\1>/gi)) headings.push({ level: Number(m[1]), text: visibleText(m[2]) });

  const images = [];
  for (const m of source.matchAll(/<img\b[^>]*>/gi)) {
    const a = parseAttributes(m[0]);
    images.push({ src: a.src ?? "", hasAlt: "alt" in a, alt: a.alt ?? "", width: a.width ?? null, height: a.height ?? null, loading: a.loading ?? null });
  }

  const links = [];
  for (const m of source.matchAll(/<a\b([^>]*)>([\s\S]*?)<\/a>/gi)) {
    const a = parseAttributes(`<a ${m[1]}>`);
    if (a.href === undefined) continue;
    const imgAlt = m[2].match(/<img\b[^>]*\balt=["']([^"']+)["']/i)?.[1] ?? "";
    const text = visibleText(m[2]) || a["aria-label"] || a.title || imgAlt || "";
    links.push({ href: a.href, text, rel: a.rel ?? "", inMain: inMain(m.index ?? 0), path: internalPath(a.href, site) });
  }

  const allText = visibleText(source.match(/<body\b[\s\S]*<\/body>/i)?.[0] ?? source);
  const mainText = visibleText(mainHtml);
  return {
    lang,
    title,
    description: meta.description ?? null,
    robots: meta.robots ?? null,
    viewport: meta.viewport ?? null,
    canonical,
    alternates,
    og,
    twitter,
    jsonld,
    headings,
    h1: headings.filter((h) => h.level === 1).map((h) => h.text),
    images,
    links,
    hasMain,
    words: countWords(mainText),
    wordsAll: countWords(allText),
    mainText,
  };
}

/** Plan du site : { kind: "urlset" | "index", entries: [{ loc, lastmod, alternates: [{ hreflang, href }], videos }] }. */
export function parseSitemap(xml) {
  const source = String(xml);
  if (/<sitemapindex\b/i.test(source)) {
    return { kind: "index", entries: [...source.matchAll(/<sitemap>([\s\S]*?)<\/sitemap>/gi)].map((m) => ({ loc: m[1].match(/<loc>([\s\S]*?)<\/loc>/i)?.[1]?.trim() ?? "", lastmod: m[1].match(/<lastmod>([\s\S]*?)<\/lastmod>/i)?.[1]?.trim() ?? null, alternates: [], videos: 0 })) };
  }
  const entries = [];
  for (const m of source.matchAll(/<url>([\s\S]*?)<\/url>/gi)) {
    const block = m[1];
    entries.push({
      loc: decodeEntities(block.match(/<loc>([\s\S]*?)<\/loc>/i)?.[1]?.trim() ?? ""),
      lastmod: block.match(/<lastmod>([\s\S]*?)<\/lastmod>/i)?.[1]?.trim() ?? null,
      alternates: [...block.matchAll(/<xhtml:link\b[^>]*>/gi)].map((l) => {
        const a = parseAttributes(l[0]);
        return { hreflang: a.hreflang ?? "", href: a.href ?? "" };
      }),
      videos: (block.match(/<video:video>/gi) ?? []).length,
    });
  }
  return { kind: "urlset", entries };
}

/** Type de page et langue d'après l'adresse (français sans préfixe, /en, /es). */
export function classifyPath(path) {
  const m = path.match(/^\/(en|es)(?=\/|$)/);
  const lang = m ? m[1] : "fr";
  const rest = m ? path.slice(m[0].length) || "/" : path;
  const seg = rest.split("/").filter(Boolean);
  let type = "other";
  if (rest === "/") type = "home";
  else if (["products", "about", "contact", "privacy", "terms"].includes(seg[0]) && seg.length === 1) type = seg[0];
  else if (seg[0] === "blog") type = seg.length === 1 ? "blog-index" : "post";
  else if (seg[0] === "sectors") type = seg.length === 1 ? "sectors-index" : "sector";
  else if (seg[0] === "markets") type = seg.length === 1 ? "markets-index" : "market";
  else if (seg[0] === "auth" || seg[0] === "register") type = "register";
  return { lang, type, rest };
}

/** Empreintes de 5 mots consécutifs (pour comparer deux textes). */
export function shingles(text, k = 5) {
  const words = String(text).toLowerCase().split(/[^\p{L}\p{N}]+/u).filter(Boolean);
  const set = new Set();
  for (let i = 0; i + k <= words.length; i++) set.add(words.slice(i, i + k).join(" "));
  return set;
}

/** Indice de Jaccard entre deux ensembles (0 : rien en commun, 1 : identiques). */
export function jaccard(a, b) {
  if (a.size === 0 || b.size === 0) return 0;
  let common = 0;
  for (const x of a) if (b.has(x)) common++;
  return common / (a.size + b.size - common);
}

const REQUIRED = {
  Organization: ["name", "url"],
  WebSite: ["name", "url"],
  WebPage: ["url"],
  AboutPage: ["url"],
  ContactPage: ["url"],
  CollectionPage: ["url"],
  Blog: ["url"],
  BreadcrumbList: ["itemListElement"],
  ListItem: ["position", "name"],
  SoftwareApplication: ["name", "applicationCategory"],
  FAQPage: ["mainEntity"],
  Question: ["name", "acceptedAnswer"],
  BlogPosting: ["headline", "datePublished", "author"],
  Article: ["headline", "datePublished", "author"],
  VideoObject: ["name", "description", "thumbnailUrl", "uploadDate"],
  ItemList: ["itemListElement"],
};

function nodesOf(data) {
  const out = [];
  const visit = (n) => {
    if (Array.isArray(n)) return n.forEach(visit);
    if (!n || typeof n !== "object") return;
    if (n["@type"]) out.push(n);
    for (const v of Object.values(n)) if (v && typeof v === "object") visit(v);
  };
  visit(data);
  return out;
}

/** Contrôle des données structurées d'une page : types trouvés, propriétés obligatoires manquantes, avis ou notes (interdits sans avis réels). */
export function validateJsonLd(blocks) {
  const types = [];
  const problems = [];
  for (const block of blocks) {
    if (block.error) {
      problems.push({ code: "jsonld-invalide", detail: block.error });
      continue;
    }
    for (const node of nodesOf(block.data)) {
      // Un nœud qui ne porte que « @type » et « @id » est une simple référence à un nœud défini ailleurs dans le graphe
      // (ex. mainEntityOfPage d'un article vers la page) : ses propriétés se contrôlent sur le nœud référencé.
      if (Object.keys(node).every((k) => k === "@id" || k === "@type" || k === "@context")) continue;
      const nodeTypes = Array.isArray(node["@type"]) ? node["@type"] : [node["@type"]];
      for (const t of nodeTypes) {
        types.push(t);
        const missing = (REQUIRED[t] ?? []).filter((p) => node[p] === undefined || node[p] === null || node[p] === "");
        if (missing.length) problems.push({ code: "propriete-manquante", detail: `${t} : ${missing.join(", ")}` });
        if (t === "BreadcrumbList" && Array.isArray(node.itemListElement)) {
          node.itemListElement.forEach((li, i) => {
            if (li.position !== i + 1) problems.push({ code: "fil-ariane-position", detail: `élément ${i + 1} : position ${li.position}` });
          });
        }
      }
      for (const forbidden of ["aggregateRating", "review"]) {
        if (node[forbidden] !== undefined) problems.push({ code: "avis-ou-note", detail: `${nodeTypes.join("/")} contient ${forbidden}` });
      }
    }
  }
  return { types, problems };
}

/** Regroupe les valeurs identiques : renvoie seulement les groupes de 2 éléments ou plus. */
export function duplicatesBy(rows, key) {
  const groups = new Map();
  for (const row of rows) {
    const v = typeof key === "function" ? key(row) : row[key];
    if (!v) continue;
    if (!groups.has(v)) groups.set(v, []);
    groups.get(v).push(row);
  }
  return [...groups.entries()].filter(([, list]) => list.length > 1).map(([value, list]) => ({ value, urls: list.map((r) => r.path) }));
}

/** Profondeur de clic depuis des adresses de départ : Map(adresse → profondeur). `graph` : Map(adresse → Set d'adresses liées). */
export function crawlDepth(graph, starts) {
  const depth = new Map();
  let frontier = starts.filter((s) => graph.has(s));
  for (const s of frontier) depth.set(s, 0);
  let d = 0;
  while (frontier.length) {
    d++;
    const next = [];
    for (const page of frontier) {
      for (const target of graph.get(page) ?? []) {
        if (!depth.has(target) && graph.has(target)) {
          depth.set(target, d);
          next.push(target);
        }
      }
    }
    frontier = next;
  }
  return depth;
}

// Mots-outils les plus fréquents de chaque langue du site : assez pour dire dans quelle langue un texte est écrit, pas pour juger sa qualité.
const STOPWORDS = {
  fr: new Set("le la les des du de un une et en est que qui pour dans sur avec au aux ce cette vos votre nous vous sont pas plus par ou comme ne se sa son ses leur vers entre aussi mais sans être avoir cela peut tout tous".split(" ")),
  en: new Set("the and of to in is for with your you are that this on as be by or an from it at not can its their which more most all into than also but have has will".split(" ")),
  es: new Set("el la los las de del un una y en es que para con por su sus se como más al lo este esta son o no pero también sin sobre entre puede todo todos ser tiene cada".split(" ")),
};

/**
 * Langue probable d'un texte (fr, en ou es) d'après la part de mots-outils de chaque langue.
 * Renvoie { lang, scores, words } ; lang vaut null si le texte compte moins de `minWords` mots ou aucun mot-outil reconnu.
 */
export function detectLanguage(text, { minWords = 8 } = {}) {
  const words = String(text).toLowerCase().match(/[\p{L}']+/gu) ?? [];
  const scores = { fr: 0, en: 0, es: 0 };
  if (words.length === 0) return { lang: null, scores, words: 0 };
  for (const [lang, set] of Object.entries(STOPWORDS)) scores[lang] = words.filter((w) => set.has(w)).length / words.length;
  const best = Object.keys(scores).reduce((a, b) => (scores[b] > scores[a] ? b : a));
  if (words.length < minWords || scores[best] === 0) return { lang: null, scores, words: words.length };
  return { lang: best, scores, words: words.length };
}

/** Échappe une cellule CSV. */
export function csvCell(value) {
  const s = value === null || value === undefined ? "" : String(value);
  return /[",\n;]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}
