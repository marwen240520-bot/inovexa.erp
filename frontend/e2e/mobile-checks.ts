import type { Page } from "@playwright/test";

/**
 * Mesures d'affichage sur téléphone, faites DANS la page par `page.evaluate` (aucune dépendance au code de l'application).
 *
 * Ce qu'on cherche, et pourquoi — chaque point est un défaut réel que l'on voit sur un téléphone :
 *  - `overflowX` : la page est plus large que l'écran (on la fait glisser de côté, ou le navigateur la dézoome).
 *  - `wide` : un élément dépasse l'écran sans être dans une zone qui défile ou qui le rogne (c'est lui, le coupable de la ligne précédente,
 *    ou un bouton coupé par le bord).
 *  - `tinyTargets` : zone à toucher de moins de 28 px (le doigt rate, on déclenche l'élément d'à côté) ; `smallTargets` compte celles de moins de 36 px.
 *  - `smallText` : texte de moins de 11 px (illisible sans zoom).
 *  - `inputsSmallFont` : champ de saisie de moins de 16 px (Safari sur iPhone zoome la page dès qu'on y touche, puis ne dézoome pas).
 *  - `scrollTables` : tableau plus large que l'écran, donc à faire défiler de côté.
 *  - `obstructed` : une commande est recouverte par un élément fixe (barre du bas, bouton flottant) quand on est en bas de la page : on ne peut pas la toucher.
 */
export interface MobileReport {
  url: string;
  title: string;
  viewport: { w: number; h: number };
  docWidth: number;
  overflowX: number;
  pageHeight: number;
  wide: Array<{ sel: string; left: number; right: number; text: string }>;
  tinyTargets: Array<{ sel: string; w: number; h: number; text: string; html: string }>;
  smallTargets: number;
  smallText: Array<{ sel: string; fs: number; text: string }>;
  inputsSmallFont: Array<{ sel: string; fs: number }>;
  scrollTables: Array<{ sel: string; cols: number; rows: number; width: number }>;
  obstructed: Array<{ sel: string; by: string; text: string }>;
  zoomBlocked: boolean;
}

export async function measureMobile(page: Page, opts: { checkObstruction?: boolean } = {}): Promise<MobileReport> {
  // Largeur de référence : celle de l'écran configuré pour le test, PAS `window.innerWidth`. Sur un téléphone, une page trop large élargit la
  // fenêtre (le navigateur « dézoome » pour tout montrer) : `innerWidth` suivrait alors le contenu au lieu de le dénoncer, et aucun débordement
  // ne serait jamais vu. (Contrôle négatif : un bloc de 900 px injecté dans la page de connexion donne `innerWidth` = 901.)
  const screenWidth = page.viewportSize()?.width ?? 0;
  return page.evaluate(({ checkObstruction, screenWidth }) => {
    const vw = screenWidth || window.innerWidth;
    const vh = window.innerHeight;
    const doc = document.documentElement;

    const sel = (el: Element): string => {
      let s = el.tagName.toLowerCase();
      if (el.id) s += `#${el.id}`;
      const raw = typeof (el as HTMLElement).className === "string" ? (el as HTMLElement).className : "";
      const cls = raw.trim().split(/\s+/).filter(Boolean).slice(0, 2).join(".");
      if (cls) s += `.${cls}`;
      const role = el.getAttribute("role");
      if (role) s += `[role=${role}]`;
      const href = el.getAttribute("href");
      if (href) s += `[href=${href.slice(0, 40)}]`;
      return s;
    };
    const text = (el: Element): string =>
      ((el as HTMLElement).innerText || el.getAttribute("aria-label") || el.getAttribute("title") || el.getAttribute("placeholder") || el.getAttribute("value") || "")
        .replace(/\s+/g, " ").trim().slice(0, 48);
    const shown = (el: Element): boolean => {
      const cs = getComputedStyle(el);
      if (cs.display === "none" || cs.visibility === "hidden" || parseFloat(cs.opacity) === 0) return false;
      const r = el.getBoundingClientRect();
      return r.width > 0 && r.height > 0;
    };
    const isX = (v: string) => v === "auto" || v === "scroll" || v === "hidden" || v === "clip";
    /** Un ancêtre (autre que <body> et <html>) qui défile ou rogne en largeur, et dont le bord droit tient dans l'écran. */
    const clippedByAncestor = (el: Element): boolean => {
      for (let p = el.parentElement; p && p !== document.body && p !== doc; p = p.parentElement) {
        const cs = getComputedStyle(p);
        if (isX(cs.overflowX)) {
          const r = p.getBoundingClientRect();
          if (r.right <= vw + 1 && r.left >= -1) return true;
        }
      }
      return false;
    };
    /** Un ancêtre (autre que <body> et <html>) qui défile en hauteur : ce qu'il cache sous son bord se découvre en le faisant défiler. */
    const inInnerScroller = (el: Element): boolean => {
      for (let p = el.parentElement; p && p !== document.body && p !== doc; p = p.parentElement) {
        const cs = getComputedStyle(p);
        if ((cs.overflowY === "auto" || cs.overflowY === "scroll") && p.scrollHeight > p.clientHeight + 1) return true;
      }
      return false;
    };
    const fixedOrOffCanvas = (el: Element): boolean => {
      for (let p: Element | null = el; p && p !== document.body; p = p.parentElement) {
        if (getComputedStyle(p).position === "fixed") return true;
      }
      return false;
    };

    // 1. Largeur de la page et éléments qui dépassent
    const wideAll: Element[] = [];
    for (const el of Array.from(document.body.querySelectorAll("*"))) {
      if (!shown(el)) continue;
      const r = el.getBoundingClientRect();
      const partlyOutRight = r.right > vw + 1 && r.left < vw - 1;
      const partlyOutLeft = r.left < -1 && r.right > 1;
      if (!partlyOutRight && !partlyOutLeft) continue;
      if (clippedByAncestor(el)) continue;
      // Les volets cachés hors de l'écran (tiroirs, barres latérales) sont voulus tant qu'ils sont entièrement dehors : ici ils sont seulement en partie dehors.
      if (fixedOrOffCanvas(el) && (r.right <= 1 || r.left >= vw - 1)) continue;
      wideAll.push(el);
    }
    const wideSet = new Set(wideAll);
    // On ne garde que les plus extérieurs : si le parent déborde déjà, l'enfant est une conséquence.
    const wide = wideAll
      .filter((el) => !(el.parentElement && wideSet.has(el.parentElement)))
      .slice(0, 12)
      .map((el) => {
        const r = el.getBoundingClientRect();
        return { sel: sel(el), left: Math.round(r.left), right: Math.round(r.right), text: text(el) };
      });

    // 2. Zones à toucher
    const interactive = Array.from(
      document.body.querySelectorAll<HTMLElement>(
        'a[href], button, [role="button"], [role="tab"], [role="menuitem"], input:not([type="hidden"]), select, textarea, summary, [onclick]',
      ),
    ).filter((el) => shown(el) && !el.closest('[aria-hidden="true"]') && !(el as HTMLButtonElement).disabled);
    const tinyTargets: MobileReport["tinyTargets"] = [];
    let smallTargets = 0;
    for (const el of interactive) {
      const cs = getComputedStyle(el);
      // Un lien dans une phrase n'a pas de taille minimale ; une case à cocher se touche par son étiquette.
      if (el.tagName === "A" && cs.display === "inline") continue;
      let box = el.getBoundingClientRect();
      if (el instanceof HTMLInputElement && (el.type === "checkbox" || el.type === "radio")) {
        // Une case se touche par son étiquette : celle qui l'entoure, ou celle qui lui est liée par `for` / `htmlFor`.
        const label = el.labels && el.labels.length > 0 ? el.labels[0] : el.closest("label");
        if (label) box = label.getBoundingClientRect();
      }
      const small = Math.min(box.width, box.height);
      if (small < 36) smallTargets += 1;
      if (small < 28) tinyTargets.push({ sel: sel(el), w: Math.round(box.width), h: Math.round(box.height), text: text(el), html: el.outerHTML.replace(/\s+/g, " ").slice(0, 200) });
    }

    // 3. Texte
    const smallText: MobileReport["smallText"] = [];
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    const seen = new Set<Element>();
    for (let n = walker.nextNode(); n; n = walker.nextNode()) {
      const parent = n.parentElement;
      if (!parent || seen.has(parent) || !(n.textContent || "").trim()) continue;
      if (["SCRIPT", "STYLE", "NOSCRIPT"].includes(parent.tagName) || !shown(parent)) continue;
      seen.add(parent);
      const fs = parseFloat(getComputedStyle(parent).fontSize);
      if (fs < 11) smallText.push({ sel: sel(parent), fs: Math.round(fs * 10) / 10, text: text(parent) });
    }

    // 4. Champs de saisie (zoom automatique d'iPhone sous 16 px)
    const inputsSmallFont: MobileReport["inputsSmallFont"] = [];
    for (const el of Array.from(document.body.querySelectorAll<HTMLElement>("input, select, textarea"))) {
      if (!shown(el)) continue;
      if (el instanceof HTMLInputElement && ["checkbox", "radio", "range", "file", "color", "hidden", "submit", "button"].includes(el.type)) continue;
      const fs = parseFloat(getComputedStyle(el).fontSize);
      if (fs < 16) inputsSmallFont.push({ sel: sel(el), fs: Math.round(fs * 10) / 10 });
    }

    // 5. Tableaux plus larges que l'écran
    const scrollTables: MobileReport["scrollTables"] = [];
    for (const t of Array.from(document.body.querySelectorAll("table"))) {
      if (!shown(t)) continue;
      const r = t.getBoundingClientRect();
      if (r.width > vw - 8) {
        scrollTables.push({ sel: sel(t), cols: t.querySelectorAll("tr:first-child > *").length, rows: t.querySelectorAll("tbody tr").length, width: Math.round(r.width) });
      }
    }

    // 6. Commandes recouvertes en bas de page (barre du bas, bouton « Guide », bulle de l'assistant)
    const obstructed: MobileReport["obstructed"] = [];
    if (checkObstruction) {
      // `behavior: "instant"` : le site défile en douceur (scroll-behavior: smooth) et un simple scrollTo() ne bougerait pas encore la page
      // à l'instant de la mesure : on mesurerait alors le HAUT de la page, où la barre du bas recouvre toujours quelque chose, normalement.
      window.scrollTo({ top: doc.scrollHeight, behavior: "instant" });
      for (const el of interactive) {
        if (el.closest("[style*='position: fixed'], nav[aria-label]")) continue;
        if (fixedOrOffCanvas(el)) continue;
        // Une commande dans une liste qui défile à l'intérieur de la page (le fil de l'assistant IA) n'est pas perdue : on la découvre en faisant défiler la liste.
        if (inInnerScroller(el)) continue;
        const r = el.getBoundingClientRect();
        if (r.bottom < 0 || r.top > vh || r.width < 2 || r.height < 2) continue;
        const cx = Math.min(Math.max(r.left + r.width / 2, 1), vw - 1);
        const cy = Math.min(Math.max(r.top + r.height / 2, 1), vh - 1);
        const top = document.elementFromPoint(cx, cy);
        if (!top || top === el || el.contains(top) || top.contains(el)) continue;
        if (el.closest("label") && el.closest("label")!.contains(top)) continue;
        // Seul compte ce qui est recouvert par un élément FIXE (barre du bas, boutons flottants Guide / assistant) : un menu déroulant ou une infobulle
        // qui passe devant n'est pas un défaut de mise en page, et une fenêtre modale ouverte (message de bienvenue) recouvre tout, c'est son rôle.
        if (!fixedOrOffCanvas(top)) continue;
        if (top.closest('[role="dialog"], [aria-modal="true"], .hw-overlay')) continue;
        obstructed.push({ sel: sel(el), by: sel(top), text: text(el) });
      }
      window.scrollTo({ top: 0, behavior: "instant" });
    }

    const metaViewport = document.querySelector('meta[name="viewport"]')?.getAttribute("content") || "";
    return {
      url: location.pathname + location.search,
      title: document.title,
      viewport: { w: vw, h: vh },
      docWidth: Math.max(doc.scrollWidth, document.body.scrollWidth),
      overflowX: Math.max(doc.scrollWidth, document.body.scrollWidth) - vw,
      pageHeight: doc.scrollHeight,
      wide,
      tinyTargets: tinyTargets.slice(0, 40),
      smallTargets,
      smallText: smallText.slice(0, 40),
      inputsSmallFont: inputsSmallFont.slice(0, 40),
      scrollTables,
      obstructed: obstructed.slice(0, 20),
      zoomBlocked: /user-scalable\s*=\s*(no|0)|maximum-scale\s*=\s*1(\.0)?\b/.test(metaViewport),
    };
  }, { checkObstruction: opts.checkObstruction !== false, screenWidth });
}

/**
 * Attend la fin des animations CSS d'**entrée** (lignes d'un tableau, fondus…), c'est-à-dire finies et de moins de 2 s. Sans cela, on mesure une ligne « en route » : les lignes
 * des ventes glissent depuis la gauche pendant 0,3 s (+ 30 ms par ligne), et la première carte était mesurée à -7 px, au hasard de la vitesse de la machine. Sont ignorées :
 * les animations sans fin (clignotements, rotations) et les longues animations décoratives (le halo du bouton flottant de l'assistant dure 7,8 s) ; une limite de temps
 * évite d'attendre indéfiniment.
 */
export async function settleAnimations(page: Page, maxMs = 3000): Promise<void> {
  await page.evaluate(async (limit) => {
    const entering = document.getAnimations().filter((a) => {
      const end = Number(a.effect?.getComputedTiming().endTime);
      return Number.isFinite(end) && end <= 2000;
    });
    await Promise.race([Promise.all(entering.map((a) => a.finished.catch(() => undefined))), new Promise((resolve) => setTimeout(resolve, limit))]);
  }, maxMs);
}
