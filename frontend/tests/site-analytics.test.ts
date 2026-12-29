// tests/site-analytics.test.ts
// Mesure d'audience Google Analytics 4 des pages publiques : INACTIVE sans identifiant, accord du visiteur avant tout script, règles de sécurité
// limitées aux pages publiques, jamais dans les écrans connectés, politique de confidentialité vraie dans les deux cas.
// Voir lib/site/analytics.ts et docs/ANALYTICS.md.
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { describe, expect, it } from "vitest";
import {
  ANALYTICS_CSP,
  CONSENT_STORAGE_KEY,
  GA_MEASUREMENT_ID,
  OPEN_SETTINGS_EVENT,
  analyticsCspSources,
  cookieDomains,
  expireAnalyticsCookies,
  gtagInitScript,
  gtagSrc,
  isAnalyticsCookieName,
  normaliseMeasurementId,
  readConsent,
  writeConsent,
} from "@/lib/site/analytics";
import { dropInactiveBlocks } from "@/lib/site/conditionalBlocks";
import { isPublicPath, splitLangPrefix } from "@/lib/site/paths";

const ROOT = path.resolve(__dirname, "..");
const read = (file: string) => fs.readFileSync(path.join(ROOT, file), "utf8");
const LANGS = ["fr", "en", "es"] as const;
const ID = "G-ABCDE12345";

/** Tous les textes d'un bloc de contenu, à plat. */
function textOf(node: unknown): string {
  if (typeof node === "string") return node;
  if (Array.isArray(node)) return node.map(textOf).join(" ");
  if (node && typeof node === "object") return Object.values(node as Record<string, unknown>).map(textOf).join(" ");
  return "";
}

describe("identifiant de mesure", () => {
  it("accepte « G- » + lettres majuscules et chiffres ; espaces et minuscules corrigés", () => {
    expect(normaliseMeasurementId("G-ABCDE12345")).toBe("G-ABCDE12345");
    expect(normaliseMeasurementId("  g-abcde12345  ")).toBe("G-ABCDE12345");
    expect(normaliseMeasurementId("G-A1B2C3")).toBe("G-A1B2C3");
  });

  it("refuse tout le reste : vide, absent, ancien identifiant « UA- », adresse, code, trop court ou trop long", () => {
    for (const bad of [undefined, null, "", "   ", "G-", "G-ABC", "UA-12345678-1", "GTM-ABCDEF", "ABCDE12345", "G-ABCDE 12345", "G-ABCDE12345;alert(1)",
      "G-ABCDE12345\"+alert(1)+\"", "G-<script>", "https://www.googletagmanager.com/gtag/js?id=G-ABCDE12345", "G-ABCDE-12345", "G-" + "A".repeat(21)]) {
      expect(normaliseMeasurementId(bad as string | null | undefined), String(bad)).toBeNull();
    }
  });

  it("l'identifiant de ce déploiement vient de NEXT_PUBLIC_GA_MEASUREMENT_ID, rien n'est écrit en dur dans le code", () => {
    expect(GA_MEASUREMENT_ID).toBe(normaliseMeasurementId(process.env.NEXT_PUBLIC_GA_MEASUREMENT_ID));
    for (const file of ["lib/site/analytics.ts", "components/site/AnalyticsConsent.tsx", "components/site/SiteAnalytics.tsx", "proxy.ts"]) {
      expect(read(file), file).not.toMatch(/["'`]G-[A-Z0-9]{6,}["'`]/);
    }
  });
});

describe("règles de sécurité (CSP)", () => {
  it("sans mesure active (pas d'identifiant, ou page non publique), rien n'est ajouté à la politique", () => {
    expect(analyticsCspSources(false)).toEqual({ script: [], img: [], connect: [] });
  });

  it("avec la mesure, exactement les origines du guide CSP de Google pour Google Analytics sans publicité", () => {
    const sources = analyticsCspSources(true);
    expect(sources.script).toEqual(["https://www.googletagmanager.com"]);
    expect(sources.img).toEqual(["https://www.googletagmanager.com", "https://*.google-analytics.com"]);
    expect(sources.connect).toEqual(["https://www.googletagmanager.com", "https://*.google-analytics.com", "https://*.google.com"]);
    // une copie à chaque appel : le proxy ne peut pas modifier la constante
    sources.script.push("https://exemple.test");
    expect(ANALYTICS_CSP.script).toEqual(["https://www.googletagmanager.com"]);
  });

  it("origines en https, jamais de joker à droite du nom d'hôte, aucune origine publicitaire, aucun « unsafe »", () => {
    for (const origin of [...ANALYTICS_CSP.script, ...ANALYTICS_CSP.img, ...ANALYTICS_CSP.connect]) {
      expect(origin).toMatch(/^https:\/\/(\*\.)?[a-z0-9-]+(\.[a-z0-9-]+)+$/);
      expect(origin).not.toMatch(/doubleclick|googlesyndication|googleadservices|unsafe|\*$/);
    }
  });

  it("le proxy ne les ajoute que pour une page publique, et seulement si un identifiant existe", () => {
    const proxy = read("proxy.ts");
    expect(proxy).toContain("analyticsCspSources(Boolean(GA_MEASUREMENT_ID) && isPublicPath(splitLangPrefix(request.nextUrl.pathname).path))");
    // pages publiques : avec ou sans préfixe de langue ; écrans connectés : jamais
    for (const url of ["/", "/en", "/es", "/products", "/en/products", "/es/blog/mon-article-es", "/sectors/commerce", "/markets/gulf", "/privacy", "/terms"]) {
      expect(isPublicPath(splitLangPrefix(url).path), url).toBe(true);
    }
    for (const url of ["/dashboard", "/dashboard/sales", "/auth/login", "/auth/register", "/setup", "/account", "/admin", "/transporteur/dashboard", "/reset-password", "/api/ai/chat"]) {
      expect(isPublicPath(splitLangPrefix(url).path), url).toBe(false);
    }
  });
});

describe("balise Google (gtag.js)", () => {
  it("l'adresse du script est celle de Google, avec l'identifiant encodé", () => {
    expect(gtagSrc(ID)).toBe("https://www.googletagmanager.com/gtag/js?id=G-ABCDE12345");
  });

  it("le script d'initialisation : mesure seule (publicité refusée, signaux Google et personnalisation coupés), identifiant entre guillemets, rien d'autre", () => {
    const script = gtagInitScript(ID);
    expect(script).toContain(`gtag('config',"${ID}",{allow_google_signals:false,allow_ad_personalization_signals:false})`);
    expect(script).toContain("ad_storage:'denied'");
    expect(script).toContain("ad_user_data:'denied'");
    expect(script).toContain("ad_personalization:'denied'");
    expect(script).not.toMatch(/<\/?script|document\.write|eval\(|innerHTML/i);
    expect(script.split(ID).length - 1).toBe(2); // le drapeau « ga-disable-<id> » et la configuration
  });

  it("exécuté dans un bac à sable : définit gtag, empile consentement, date et configuration, et lève le drapeau « ga-disable »", () => {
    const sandbox: Record<string, any> = {};
    sandbox.window = sandbox;
    vm.runInNewContext(gtagInitScript(ID), sandbox);
    expect(typeof sandbox.gtag).toBe("function");
    expect(sandbox["ga-disable-" + ID]).toBe(false);
    const queue = (sandbox.dataLayer as ArrayLike<unknown>[]).map((entry) => Array.from(entry));
    expect(queue.map((entry) => entry[0])).toEqual(["consent", "js", "config"]);
    expect(queue[0][1]).toBe("default");
    expect(queue[0][2]).toEqual({ analytics_storage: "granted", ad_storage: "denied", ad_user_data: "denied", ad_personalization: "denied" });
    expect(queue[2][1]).toBe(ID);
    expect(queue[2][2]).toEqual({ allow_google_signals: false, allow_ad_personalization_signals: false });
  });
});

describe("choix du visiteur", () => {
  const storage = (initial: Record<string, string> = {}) => {
    const data = { ...initial };
    return { data, getItem: (k: string) => data[k] ?? null, setItem: (k: string, v: string) => void (data[k] = v) };
  };

  it("lit « granted » et « denied » ; toute autre valeur, un stockage absent ou bloqué = pas de choix (la bannière s'affiche)", () => {
    expect(readConsent(storage({ [CONSENT_STORAGE_KEY]: "granted" }))).toBe("granted");
    expect(readConsent(storage({ [CONSENT_STORAGE_KEY]: "denied" }))).toBe("denied");
    expect(readConsent(storage({ [CONSENT_STORAGE_KEY]: "oui" }))).toBeNull();
    expect(readConsent(storage())).toBeNull();
    expect(readConsent(null)).toBeNull();
    expect(readConsent(undefined)).toBeNull();
    expect(readConsent({ getItem: () => { throw new Error("SecurityError"); } })).toBeNull();
  });

  it("mémorise le choix ; rend « false » (sans erreur) quand le navigateur refuse", () => {
    const s = storage();
    expect(writeConsent(s, "granted")).toBe(true);
    expect(s.data[CONSENT_STORAGE_KEY]).toBe("granted");
    expect(writeConsent(s, "denied")).toBe(true);
    expect(readConsent(s)).toBe("denied");
    expect(writeConsent(null, "granted")).toBe(false);
    expect(writeConsent({ setItem: () => { throw new Error("QuotaExceededError"); } }, "granted")).toBe(false);
  });

  it("le lien « Gérer les cookies » et la bannière parlent par le même événement du navigateur", () => {
    expect(OPEN_SETTINGS_EVENT).toBe("inovexa:open-cookie-settings");
    expect(read("components/site/CookieSettingsButton.tsx")).toContain("OPEN_SETTINGS_EVENT");
    expect(read("components/site/AnalyticsConsent.tsx")).toContain("OPEN_SETTINGS_EVENT");
  });
});

describe("cookies de mesure", () => {
  it("seuls « _ga » et « _ga_<identifiant sans G-> » sont des cookies de mesure", () => {
    expect(isAnalyticsCookieName("_ga", ID)).toBe(true);
    expect(isAnalyticsCookieName(" _ga_ABCDE12345", ID)).toBe(true);
    for (const other of ["_ga_AUTRE12345", "lang", "theme", "_gid", "session", "ga", "_gat"]) expect(isAnalyticsCookieName(other, ID), other).toBe(false);
  });

  it("domaines où Google a pu les déposer : l'hôte et ses domaines parents (jamais « .com » seul)", () => {
    expect(cookieDomains("www.inovexa-erp.com").sort()).toEqual([".inovexa-erp.com", ".www.inovexa-erp.com", "www.inovexa-erp.com"]);
    expect(cookieDomains("localhost")).toEqual([]);
  });

  it("refuser efface les cookies de mesure (hôte et domaines parents) et ne touche à aucun autre cookie", () => {
    const written: string[] = [];
    const doc = {} as Pick<Document, "cookie">;
    Object.defineProperty(doc, "cookie", { get: () => "_ga=GA1.1.123; _ga_ABCDE12345=GS1.1.456; lang=fr; theme=light; _gid=x", set: (v: string) => void written.push(v) });
    expireAnalyticsCookies(doc, "www.inovexa-erp.com", ID);
    const names = [...new Set(written.map((w) => w.split("=")[0]))].sort();
    expect(names).toEqual(["_ga", "_ga_ABCDE12345"]);
    expect(written.every((w) => w.includes("expires=Thu, 01 Jan 1970 00:00:00 GMT"))).toBe(true);
    expect(written.some((w) => w.includes("domain=.inovexa-erp.com"))).toBe(true);
    expect(written.some((w) => !w.includes("domain="))).toBe(true);
    expect(written.some((w) => /lang|theme|_gid/.test(w))).toBe(false);
  });

  it("des cookies illisibles ne font pas échouer le refus", () => {
    const doc = {} as Pick<Document, "cookie">;
    Object.defineProperty(doc, "cookie", { get: () => { throw new Error("SecurityError"); }, set: () => undefined });
    expect(() => expireAnalyticsCookies(doc, "www.inovexa-erp.com", ID)).not.toThrow();
  });
});

describe("blocs de contenu conditionnels", () => {
  const blocks = [
    { t: "p", c: ["toujours"] },
    { t: "p", c: ["seulement avec la mesure"], only: "analytics" },
    { t: "section", id: "cookies", blocks: [{ t: "p", c: ["a"] }, { t: "p", c: ["b"], only: "analytics" }, { t: "ul", items: [] }] },
  ];

  it("retire les blocs réservés à une fonction inactive, à tous les niveaux", () => {
    const out = dropInactiveBlocks(blocks, { analytics: false });
    expect(out).toHaveLength(2);
    expect(textOf(out)).not.toContain("seulement avec la mesure");
    expect(out[1].blocks).toHaveLength(2);
    expect(textOf(out)).not.toContain("b");
  });

  it("garde tout quand la fonction est active, sans modifier l'original", () => {
    const copy = JSON.parse(JSON.stringify(blocks));
    expect(dropInactiveBlocks(blocks, { analytics: true })).toEqual(blocks);
    dropInactiveBlocks(blocks, { analytics: false });
    expect(blocks).toEqual(copy);
  });

  it("une fonction inconnue est traitée comme inactive", () => {
    expect(dropInactiveBlocks([{ t: "p", c: ["x"], only: "autre" }], { analytics: true })).toEqual([]);
  });
});

describe("politique de confidentialité : vraie avec et sans mesure", () => {
  for (const lang of LANGS) {
    const page = JSON.parse(read(`content/site/pages/privacy.${lang}.json`)) as { blocks: Array<{ t: string; [key: string]: any }> };
    const cookies = page.blocks.find((b) => b.id === "cookies");

    it(`(${lang}) un seul paragraphe sur Google Analytics, dans la section des cookies, réservé à la mesure active`, () => {
      expect(cookies, "section cookies").toBeTruthy();
      const reserved = cookies!.blocks.filter((b: Record<string, any>) => b.only === "analytics");
      expect(reserved).toHaveLength(1);
      expect(page.blocks.filter((b) => b.only === "analytics")).toHaveLength(0);
      const text = textOf(reserved[0]);
      expect(text).toMatch(/Google Analytics 4/);
      expect(text).toMatch(/_ga/);
      expect(text).not.toMatch(/G-[A-Z0-9]{6,}/);
    });

    it(`(${lang}) sans mesure, la page ne parle d'aucun service de Google Analytics ; avec la mesure, elle en parle`, () => {
      const off = dropInactiveBlocks(page.blocks, { analytics: false });
      const on = dropInactiveBlocks(page.blocks, { analytics: true });
      expect(textOf(off)).not.toMatch(/Google Analytics/i);
      expect(textOf(on)).toMatch(/Google Analytics/i);
    });

    it(`(${lang}) la page dit que le pays de l'accueil n'est pas enregistré`, () => {
      expect(textOf(cookies)).toMatch(/IP/);
      expect(textOf(cookies)).toMatch(lang === "fr" ? /ne l'enregistrons pas/ : lang === "en" ? /do not record it/ : /no lo registramos/);
    });
  }
});

describe("textes de la bannière", () => {
  const dicts = Object.fromEntries(LANGS.map((lang) => [lang, JSON.parse(read(`content/site/i18n/${lang}.json`))]));

  it("les sept textes existent dans les trois langues ; « Accepter » et « Refuser » sont des mots différents", () => {
    for (const lang of LANGS) {
      const a = dicts[lang].analytics;
      for (const key of ["title", "text", "accept", "refuse", "learnMore", "region", "manage"]) {
        expect(typeof a[key], `${lang}.${key}`).toBe("string");
        expect(a[key].length, `${lang}.${key}`).toBeGreaterThan(3);
      }
      expect(a.accept).not.toBe(a.refuse);
    }
  });

  it("le texte promet ce que le code fait : aucune mesure sans accord", () => {
    expect(dicts.fr.analytics.text).toMatch(/Sans votre accord, aucune mesure/);
    expect(dicts.en.analytics.text).toMatch(/Without your consent, no measurement/);
    expect(dicts.es.analytics.text).toMatch(/Sin tu consentimiento, no se realiza ninguna medición/);
  });

  it("le pied de page de l'accueil a son libellé « Gérer les cookies » dans les trois langues", async () => {
    const { HOME_TEXTS } = await import("@/components/home/homeTexts");
    expect(HOME_TEXTS.fr.footer.cookies).toBe(dicts.fr.analytics.manage);
    expect(HOME_TEXTS.en.footer.cookies).toBe(dicts.en.analytics.manage);
    expect(HOME_TEXTS.es.footer.cookies).toBe(dicts.es.analytics.manage);
  });
});

describe("où la mesure est branchée (contrôles du code source)", () => {
  /** Le code sans ses commentaires (les commentaires parlent de <Script> et de « granted » sans en être). */
  const withoutComments = (source: string) => source.replace(/\/\*[\s\S]*?\*\//g, "").replace(/^\s*\/\/.*$/gm, "");
  const component = withoutComments(read("components/site/AnalyticsConsent.tsx"));

  it("aucun script de Google avant l'accord : les <Script> ne sont rendus que pour le choix « granted »", () => {
    const grantedAt = component.indexOf('choice === "granted"');
    expect(grantedAt).toBeGreaterThan(0);
    const firstScript = component.indexOf("<Script");
    expect(firstScript).toBeGreaterThan(grantedAt);
    expect(component.match(/<Script\b/g)).toHaveLength(2);
    // l'adresse de Google ne s'écrit que dans lib/site/analytics.ts
    expect(component).not.toContain("googletagmanager.com");
    expect(component).not.toContain("google-analytics.com");
  });

  it("le composant serveur ne rend rien sans identifiant et lit le nonce de la requête", () => {
    const wrapper = read("components/site/SiteAnalytics.tsx");
    expect(wrapper).toMatch(/if \(!GA_MEASUREMENT_ID\) return null;/);
    expect(wrapper).toContain('get("x-nonce")');
  });

  it("monté dans les pages publiques et dans l'accueil, nulle part ailleurs (jamais dans les écrans connectés)", () => {
    const users: string[] = [];
    const walk = (dir: string) => {
      for (const entry of fs.readdirSync(path.join(ROOT, dir), { withFileTypes: true })) {
        const rel = `${dir}/${entry.name}`;
        if (entry.isDirectory()) {
          if (entry.name !== "node_modules" && entry.name !== ".next") walk(rel);
        } else if (/\.(tsx?|jsx?)$/.test(entry.name) && /<SiteAnalytics\b|<AnalyticsConsent\b/.test(read(rel))) users.push(rel);
      }
    };
    for (const dir of ["app", "components"]) walk(dir);
    expect(users.sort()).toEqual(["app/(site)/layout.tsx", "app/page.tsx", "components/site/SiteAnalytics.tsx"]);
  });

  it("le lien « Gérer les cookies » n'apparaît que si la mesure est active, dans les deux pieds de page", () => {
    expect(read("components/site/SiteFooter.tsx")).toContain("GA_MEASUREMENT_ID ? <CookieSettingsButton");
    expect(read("components/home/HomePage.tsx")).toContain("GA_MEASUREMENT_ID ? <CookieSettingsButton");
  });

  it("pas de style en ligne ajouté (cliquet de qualité) et pas de stockage sans try/catch", () => {
    for (const file of ["components/site/AnalyticsConsent.tsx", "components/site/CookieSettingsButton.tsx", "components/site/SiteAnalytics.tsx"]) {
      expect(read(file), file).not.toMatch(/style=\{\{/);
    }
    expect(component).not.toMatch(/localStorage\.(get|set)Item/);
  });
});
