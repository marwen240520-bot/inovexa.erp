import { expect, test, type BrowserContext, type Page } from "@playwright/test";

/**
 * Page d'accueil publique, en français, anglais et espagnol (sans compte, aucune donnée écrite) :
 *  1. les quatre cartes de modules (« Vente et relation client », « Pilotage et intelligence », « Achats, stock et livraison »,
 *     « Finance, équipes et projets ») ont exactement la même taille quand elles sont côte à côte (2 × 2, de 861 px de large à
 *     un grand écran) ; en une colonne (860 px et moins) elles ont la même largeur et s'empilent dans l'ordre, sans déborder ;
 *  2. la vidéo de démonstration est lue sans sous-titres : aucun élément <track>, aucune piste de texte, aucune demande de
 *     fichier .vtt, et plus d'affiche (poster) qui n'existe pas ; les fichiers de /videos ne répondent jamais en erreur.
 * Les largeurs sont obtenues avec setViewportSize : la mise en page ne dépend que du CSS, sans rechargement.
 */
const SITE = (process.env.E2E_BASE_URL || "http://localhost:3000").replace(/\/+$/, "");
type Lang = "fr" | "en" | "es";
const LANGS: Lang[] = ["fr", "en", "es"];
/** Les cartes sont en deux colonnes : de très grand écran jusqu'à 861 px (le palier d'une colonne commence à 860 px). */
const WIDTHS_SIDE_BY_SIDE = [1440, 1280, 1100, 1024, 900, 861];
/** Les cartes sont empilées : 860 px, tablette portrait, grands et petits téléphones. */
const WIDTHS_STACKED = [860, 768, 560, 412, 390, 360];
/** Ordre de lecture : colonne de gauche (commercial, insights) puis colonne de droite (supply, finance). */
const GROUP_ORDER = ["commercial", "insights", "supply", "finance"];

interface Box { id: string; x: number; y: number; w: number; h: number; right: number; overflow: boolean }

test.beforeEach(async ({ context }) => {
  // Le message d'accueil de Nero (fenêtre modale de l'accueil) est déjà fermé : il masque la page et bloque son défilement.
  await context.addInitScript(() => { try { sessionStorage.setItem("inovexa:home-welcome-closed", "1"); } catch { /* ignoré */ } });
});

/** Le site se rend dans la langue du cookie « lang ». */
async function setLang(context: BrowserContext, lang: Lang): Promise<void> {
  await context.addCookies([{ name: "lang", value: lang, url: `${SITE}/` }]);
}

/** Position et taille de chacune des cartes de groupe, dans l'ordre du document (coordonnées de la page). */
async function groupBoxes(page: Page): Promise<Box[]> {
  return page.locator(".hp-groups > .hp-group").evaluateAll((els) =>
    els.map((el) => {
      const r = el.getBoundingClientRect();
      return {
        id: el.getAttribute("data-group") ?? "",
        x: r.left + window.scrollX, y: r.top + window.scrollY, w: r.width, h: r.height, right: r.right,
        // Le contenu tient dans la carte (rien ne dépasse du bas).
        overflow: el.scrollHeight > el.clientHeight + 1,
      };
    }));
}

async function openHome(page: Page, context: BrowserContext, lang: Lang): Promise<void> {
  await setLang(context, lang);
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto("/");
  const cards = page.locator(".hp-groups > .hp-group");
  await expect(cards).toHaveCount(4);
  // Le contenu de la page est envoyé dans un bloc « hidden » (écran de chargement de la route) que Next affiche par un petit script : les cartes sont
  // déjà dans le document mais sans largeur (display: none) tant que ce script n'a pas tourné, surtout sur une machine chargée. On ne mesure donc
  // qu'une fois les quatre cartes réellement affichées.
  for (let i = 0; i < 4; i += 1) await expect(cards.nth(i)).toBeVisible();
}

for (const lang of LANGS) {
  test(`accueil (${lang}) : les quatre cartes de modules ont la même largeur et la même hauteur, côte à côte`, async ({ page, context }) => {
    await openHome(page, context, lang);
    for (const width of WIDTHS_SIDE_BY_SIDE) {
      await page.setViewportSize({ width, height: 900 });
      const boxes = await groupBoxes(page);
      const at = `${lang} · ${width} px`;
      expect(boxes.map((b) => b.id), `${at} : ordre des cartes dans le document`).toEqual(GROUP_ORDER);
      for (const b of boxes) {
        expect(b.w, `${at} : « ${b.id} » a une vraie largeur`).toBeGreaterThan(300);
        expect(b.h, `${at} : « ${b.id} » a une vraie hauteur`).toBeGreaterThan(250);
        expect(Math.abs(b.w - boxes[0].w), `${at} : largeur de « ${b.id} » (${b.w}) = celle de « ${boxes[0].id} » (${boxes[0].w})`).toBeLessThanOrEqual(1);
        expect(Math.abs(b.h - boxes[0].h), `${at} : hauteur de « ${b.id} » (${b.h}) = celle de « ${boxes[0].id} » (${boxes[0].h})`).toBeLessThanOrEqual(1);
        expect(b.overflow, `${at} : le contenu de « ${b.id} » tient dans sa carte`).toBe(false);
        expect(b.x, `${at} : « ${b.id} » ne sort pas de l'écran à gauche`).toBeGreaterThanOrEqual(0);
        expect(b.right, `${at} : « ${b.id} » ne sort pas de l'écran à droite`).toBeLessThanOrEqual(width + 1);
      }
      // Deux colonnes × deux rangées : commercial en haut à gauche, insights dessous ; supply en haut à droite, finance dessous.
      const [commercial, insights, supply, finance] = boxes;
      expect(Math.abs(commercial.x - insights.x), `${at} : commercial et insights dans la même colonne`).toBeLessThanOrEqual(1);
      expect(Math.abs(supply.x - finance.x), `${at} : supply et finance dans la même colonne`).toBeLessThanOrEqual(1);
      expect(supply.x, `${at} : supply à droite de commercial`).toBeGreaterThan(commercial.x + commercial.w - 1);
      expect(Math.abs(commercial.y - supply.y), `${at} : commercial et supply sur la même rangée`).toBeLessThanOrEqual(1);
      expect(Math.abs(insights.y - finance.y), `${at} : insights et finance sur la même rangée`).toBeLessThanOrEqual(1);
      expect(insights.y, `${at} : insights sous commercial`).toBeGreaterThan(commercial.y + commercial.h - 1);
    }
  });

  test(`accueil (${lang}) : en une colonne, les cartes ont la même largeur et s'empilent dans l'ordre sans déborder`, async ({ page, context }) => {
    await openHome(page, context, lang);
    for (const width of WIDTHS_STACKED) {
      await page.setViewportSize({ width, height: 900 });
      const boxes = await groupBoxes(page);
      const at = `${lang} · ${width} px`;
      expect(boxes.map((b) => b.id), `${at} : ordre des cartes dans le document`).toEqual(GROUP_ORDER);
      for (let i = 0; i < boxes.length; i += 1) {
        const b = boxes[i];
        expect(Math.abs(b.w - boxes[0].w), `${at} : largeur de « ${b.id} » (${b.w}) = celle de « ${boxes[0].id} » (${boxes[0].w})`).toBeLessThanOrEqual(1);
        expect(Math.abs(b.x - boxes[0].x), `${at} : « ${b.id} » alignée sur « ${boxes[0].id} »`).toBeLessThanOrEqual(1);
        expect(b.w, `${at} : « ${b.id} » occupe la largeur de la page`).toBeGreaterThan(width * 0.8);
        expect(b.overflow, `${at} : le contenu de « ${b.id} » tient dans sa carte`).toBe(false);
        expect(b.right, `${at} : « ${b.id} » ne sort pas de l'écran à droite`).toBeLessThanOrEqual(width + 1);
        if (i > 0) expect(b.y, `${at} : « ${b.id} » sous « ${boxes[i - 1].id} », sans chevauchement`).toBeGreaterThanOrEqual(boxes[i - 1].y + boxes[i - 1].h - 1);
      }
    }
  });

  test(`accueil (${lang}) : la vidéo de démonstration est lue sans sous-titres et sans affiche manquante`, async ({ page, context }) => {
    await setLang(context, lang);
    const videoUrls: string[] = [];
    const failed: string[] = [];
    page.on("response", (res) => {
      const url = res.url();
      if (!url.includes("/videos/")) return;
      videoUrls.push(url);
      if (res.status() >= 400) failed.push(`${res.status()} ${url}`);
    });
    await page.goto("/");
    const video = page.locator("video.hp-demo-video");
    await expect(video).toHaveCount(1);
    await video.scrollIntoViewIfNeeded();

    const info = await video.evaluate((v: HTMLVideoElement) => ({
      tracks: v.querySelectorAll("track").length,
      textTracks: v.textTracks.length,
      poster: v.getAttribute("poster"),
      controls: v.controls,
      src: v.querySelector("source")?.getAttribute("src") ?? "",
      canPlayMp4: v.canPlayType("video/mp4") !== "",
    }));
    expect(info.tracks, "aucun élément <track> (sous-titres)").toBe(0);
    expect(info.textTracks, "aucune piste de texte dans le lecteur").toBe(0);
    expect(info.poster, "plus d'affiche : le fichier poster-*.webp n'existe plus").toBeNull();
    expect(info.controls, "le lecteur garde ses commandes").toBe(true);
    expect(info.src, "la vidéo suit la langue du site").toMatch(new RegExp(`/inovexa-demo-${lang}\\.mp4(#|$)`));

    // Les métadonnées de la vidéo sont demandées (preload="metadata") : ce n'est vrai que si le navigateur sait lire le MP4 H.264
    // (le Chromium livré avec Playwright ne le sait pas : il ne demande alors aucun fichier, ce qui n'est pas une erreur).
    if (info.canPlayMp4) {
      await expect.poll(() => videoUrls.some((u) => u.includes(`/inovexa-demo-${lang}.mp4`)), { timeout: 20_000, message: "le navigateur demande la vidéo de la langue" }).toBe(true);
    }
    expect(videoUrls.filter((u) => /\.vtt(\?|#|$)/.test(u) || u.includes("/poster-")), "aucune demande de fichier .vtt ni d'affiche").toEqual([]);
    expect(failed, "aucun fichier de /videos ne répond en erreur (404…)").toEqual([]);
  });
}
