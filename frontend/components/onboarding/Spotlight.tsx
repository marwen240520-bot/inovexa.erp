"use client";
// components/onboarding/Spotlight.tsx
// Projecteur de la visite guidée. L'écran est assombri, sauf l'élément présenté : une découpe arrondie qui glisse d'un
// élément au suivant. Une carte se place à côté de lui, flèche tournée vers lui. Sur un écran étroit, la carte se range
// en haut ou en bas de l'écran, du côté opposé à l'élément. Sans élément à montrer (module fermé, bouton masqué), la
// carte s'affiche au centre et tout l'écran est assombri.
// L'élément est suivi à chaque image : la découpe reste sur lui si la page défile, si la fenêtre change de taille ou si
// une rubrique du menu s'ouvre. Pendant la visite, la page ne reçoit ni clic ni défilement.
import React, { useLayoutEffect, useRef } from "react";

export type SpotPlacement = "right" | "right-start" | "bottom-end" | "top-end" | "inside-end";

export interface SpotRect { left: number; top: number; right: number; bottom: number }

export interface SpotTarget {
  /** Éléments à présenter : la découpe entoure leur rectangle englobant. Aucun élément visible : carte centrée. */
  find: () => Array<Element | null | undefined>;
  /** À l'arrivée sur l'étape : préparer l'écran (ouvrir une rubrique du menu, remonter une liste). */
  prepare?: () => void;
  /** Côté préféré de la carte ; un autre côté est choisi si elle n'y tient pas. */
  placement?: SpotPlacement | ((cut: SpotRect) => SpotPlacement);
  /** Marge entre l'élément et la découpe (négative : découpe en retrait). */
  pad?: number;
  /** Arrondi de la découpe (999 : pilule ou cercle). */
  radius?: number;
  /** false : ne pas faire défiler l'écran vers l'élément quand il dépasse (le menu entier, plus haut que l'écran). */
  scroll?: boolean;
  /** Délai laissé à l'élément pour apparaître, en millisecondes, avant d'afficher l'étape au centre (0 : sans attendre). */
  wait?: number;
}

/** Largeur d'écran sous laquelle la carte se range en haut ou en bas (même seuil que la barre latérale). */
export const SPOT_NARROW = 768;
/** Délai laissé à un élément pour apparaître avant d'afficher l'étape au centre. */
const WAIT_FOR_TARGET_MS = 900;
/** Marge minimale entre la carte et le bord de l'écran, et distance entre la découpe et la carte. */
const EDGE = 12;
const GAP = 14;
/** Écran étroit : hauteur du début de l'élément (son titre) qui doit rester visible au-dessus de la carte rangée en bas. */
const HEAD_IN_VIEW = 96;

// ───────────── Rectangle d'un élément à l'écran ─────────────
// Le tableau de bord est affiché à 90 % (propriété CSS zoom). Selon le navigateur, getBoundingClientRect renvoie alors le
// rectangle tel qu'il est à l'écran (la norme : Chrome et Firefox récents) ou dans les unités de l'élément (Safari,
// anciens Chrome). Le second cas est détecté une fois, et le rectangle est alors remis à l'échelle de l'écran.

let rectsIgnoreZoom: boolean | null = null;

function rectsNeedZoom(): boolean {
  if (rectsIgnoreZoom === null) {
    try {
      const probe = document.createElement("div");
      probe.style.cssText = "position:fixed;left:0;top:0;width:10px;height:10px;zoom:2;visibility:hidden;pointer-events:none";
      document.body.appendChild(probe);
      const width = probe.getBoundingClientRect().width;
      probe.remove();
      // 20 : rectangle à l'écran. 10 : unités de l'élément (ou zoom non géré, et alors chaque zoom lu vaut 1).
      rectsIgnoreZoom = Math.abs(width - 10) < 0.5;
    } catch {
      rectsIgnoreZoom = false;
    }
  }
  return rectsIgnoreZoom;
}

/** Zoom cumulé de l'élément et de ses parents. */
function zoomOf(el: Element, known: WeakMap<Element, number>): number {
  const cached = known.get(el);
  if (cached !== undefined) return cached;
  let zoom = 1;
  for (let node: Element | null = el; node; node = node.parentElement) {
    const raw = window.getComputedStyle(node).getPropertyValue("zoom").trim();
    const value = raw.endsWith("%") ? parseFloat(raw) / 100 : parseFloat(raw || "1");
    if (Number.isFinite(value) && value > 0) zoom *= value;
  }
  known.set(el, zoom);
  return zoom;
}

/** L'élément est-il affiché (ni retiré de la page, ni dans une rubrique repliée du menu) ? */
function shown(el: Element | null | undefined): el is HTMLElement {
  if (!(el instanceof HTMLElement) || !el.isConnected || el.getClientRects().length === 0) return false;
  const check = (el as HTMLElement & { checkVisibility?: (options?: Record<string, boolean>) => boolean }).checkVisibility;
  if (typeof check === "function") return check.call(el, { visibilityProperty: true, checkVisibilityCSS: true });
  return window.getComputedStyle(el).visibility !== "hidden";
}

/** Rectangle englobant des éléments, en pixels de l'écran. */
function boxOf(els: HTMLElement[], zooms: WeakMap<Element, number>): SpotRect {
  const scale = rectsNeedZoom();
  let left = Infinity;
  let top = Infinity;
  let right = -Infinity;
  let bottom = -Infinity;
  for (const el of els) {
    const r = el.getBoundingClientRect();
    const k = scale ? zoomOf(el, zooms) : 1;
    left = Math.min(left, r.left * k);
    top = Math.min(top, r.top * k);
    right = Math.max(right, r.right * k);
    bottom = Math.max(bottom, r.bottom * k);
  }
  return { left, top, right, bottom };
}

// ───────────── Place de la carte autour de la découpe ─────────────

type ArrowSide = "left" | "right" | "top" | "bottom" | "none";

function position(wanted: SpotPlacement, cut: SpotRect, cw: number, ch: number, vw: number, vh: number): { x: number; y: number; side: ArrowSide; offset: number } {
  const clampX = (x: number) => Math.round(Math.min(Math.max(x, EDGE), Math.max(EDGE, vw - cw - EDGE)));
  const clampY = (y: number) => Math.round(Math.min(Math.max(y, EDGE), Math.max(EDGE, vh - ch - EDGE)));
  /** Position de la flèche le long d'un bord de la carte, à l'écart des coins arrondis. */
  const along = (at: number, size: number) => Math.round(Math.min(Math.max(at, 24), Math.max(24, size - 24)));
  const cx = (cut.left + cut.right) / 2;
  const cy = (cut.top + cut.bottom) / 2;
  const room = {
    right: vw - cut.right - GAP - EDGE >= cw,
    left: cut.left - GAP - EDGE >= cw,
    bottom: vh - cut.bottom - GAP - EDGE >= ch,
    top: cut.top - GAP - EDGE >= ch,
  };
  const order: Array<keyof typeof room> =
    wanted === "inside-end" ? []
      : wanted === "bottom-end" ? ["bottom", "top", "left", "right"]
        : wanted === "top-end" ? ["top", "bottom", "left", "right"]
          : ["right", "left", "bottom", "top"];
  const side = order.find((s) => room[s]);

  if (side === "right" || side === "left") {
    const x = Math.round(side === "right" ? cut.right + GAP : cut.left - GAP - cw);
    const y = clampY(wanted === "right-start" ? cut.top + 8 : cy - ch / 2);
    const aim = wanted === "right-start" ? Math.min(cy, y + 44) : cy;
    return { x, y, side: side === "right" ? "left" : "right", offset: along(aim - y, ch) };
  }
  if (side === "bottom" || side === "top") {
    const y = Math.round(side === "bottom" ? cut.bottom + GAP : cut.top - GAP - ch);
    const x = clampX(wanted === "bottom-end" || wanted === "top-end" ? cut.right - cw : cx - cw / 2);
    return { x, y, side: side === "bottom" ? "top" : "bottom", offset: along(cx - x, cw) };
  }
  // Aucune place autour (élément très grand, ou choix de l'étape) : la carte se pose sur lui, du côté de la fin de ligne.
  return { x: clampX(cut.right - cw - 24), y: clampY(cy - ch / 2), side: "none", offset: 0 };
}

// ───────────── Composant ─────────────

export interface SpotlightProps {
  /** Change à chaque étape : la carte se cache, la découpe glisse vers le nouvel élément, la carte réapparaît. */
  stepKey: string;
  /** Élément à présenter (null : carte centrée). */
  target: SpotTarget | null;
  /** La carte (fenêtre de dialogue) : sert au parent pour y garder le focus. */
  cardRef: React.RefObject<HTMLDivElement | null>;
  labelledBy: string;
  describedBy?: string;
  /** La carte vient de se placer pour cette étape (moment d'y amener le focus). */
  onReady?: () => void;
  children: React.ReactNode;
}

export default function Spotlight({ stepKey, target, cardRef, labelledBy, describedBy, onReady, children }: SpotlightProps) {
  const hole = useRef<HTMLDivElement>(null);
  const arrow = useRef<HTMLSpanElement>(null);
  const live = useRef<{ target: SpotTarget | null; onReady?: () => void }>({ target: null });

  // Toujours la dernière version de l'étape, sans relancer le suivi.
  useLayoutEffect(() => {
    live.current = { target, onReady };
  });

  useLayoutEffect(() => {
    const holeEl = hole.current;
    const cardEl = cardRef.current;
    const arrowEl = arrow.current;
    if (!holeEl || !cardEl || !arrowEl) return;

    const reduced = !!window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    const zooms = new WeakMap<Element, number>();
    const started = performance.now();
    let frame = 0;
    let holeKey = "";      // dernière découpe dessinée
    let cardKey = "";      // découpe pour laquelle la carte est placée (« none » : carte centrée)
    let steady = 0;        // images consécutives sans mouvement de l'élément
    let scrolls = 0;       // tentatives pour amener l'élément à l'écran
    let boxKey = "";       // dernière position de l'élément hors de l'écran
    let prepared = false;  // l'écran a été préparé pour cette étape
    let announced = false;

    // Nouvelle étape : la carte se cache le temps que la découpe rejoigne l'élément.
    cardEl.dataset.ready = "false";

    const place = (cut: SpotRect | null, narrow: boolean, vw: number, vh: number) => {
      cardEl.style.left = "";
      cardEl.style.top = "";
      arrowEl.dataset.side = "none";
      if (!cut) {
        cardEl.dataset.mode = narrow ? "sheet-center" : "center";
      } else if (narrow) {
        // Écran étroit : la carte se range en bas ou en haut, là où elle ne cache pas l'élément. Si elle le cache des deux
        // côtés (guide de démarrage, plus haut que la place libre) : en bas tant que le début de l'élément, son titre,
        // reste visible au-dessus d'elle ; sinon du côté où elle en cache le moins.
        cardEl.dataset.mode = "sheet-bottom";
        const h = cardEl.offsetHeight;
        const sheetTop = vh - EDGE - h;
        const hiddenAtTop = Math.max(0, Math.min(cut.bottom, EDGE + h) - Math.max(cut.top, EDGE));
        const hiddenAtBottom = Math.max(0, Math.min(cut.bottom, vh - EDGE) - Math.max(cut.top, sheetTop));
        const headInView = cut.top > 4 && sheetTop - cut.top >= HEAD_IN_VIEW;
        const bottom = hiddenAtBottom === 0 || (hiddenAtTop > 0 && (headInView || hiddenAtBottom <= hiddenAtTop));
        if (!bottom) cardEl.dataset.mode = "sheet-top";
      } else {
        cardEl.dataset.mode = "anchored";
        const wanted = live.current.target?.placement;
        const spot = position(typeof wanted === "function" ? wanted(cut) : wanted ?? "right", cut, cardEl.offsetWidth, cardEl.offsetHeight, vw, vh);
        cardEl.style.left = `${spot.x}px`;
        cardEl.style.top = `${spot.y}px`;
        arrowEl.dataset.side = spot.side;
        arrowEl.style.setProperty("--ix-spot-arrow", `${spot.offset}px`);
        // La flèche prend la couleur de ce qu'elle touche : le bandeau de démonstration en haut de la carte, ou son fond.
        const band = cardEl.querySelector<HTMLElement>("[data-spot-band]");
        const bandHeight = band ? band.offsetHeight : 0;
        const onBand = bandHeight > 0 && (spot.side === "top" || ((spot.side === "left" || spot.side === "right") && spot.offset < bandHeight - 6));
        arrowEl.dataset.tone = onBand ? "band" : "plain";
      }
      cardEl.dataset.ready = "true";
      if (!announced) {
        announced = true;
        live.current.onReady?.();
      }
    };

    const tick = () => {
      frame = window.requestAnimationFrame(tick);
      const t = live.current.target;
      const vw = window.innerWidth;
      const vh = window.innerHeight;
      const narrow = vw < SPOT_NARROW;
      const waited = performance.now() - started;
      // Préparation de l'écran à la première image (et non dès le montage : en mode strict de React, l'effet est monté
      // deux fois de suite, ce qui ouvrirait puis refermerait une rubrique du menu).
      if (!prepared) {
        prepared = true;
        t?.prepare?.();
      }
      const els = (t?.find() ?? []).filter(shown);

      if (els.length) {
        const box = boxOf(els, zooms);
        const height = box.bottom - box.top;
        const outside = box.top < -1 || box.bottom > vh + 1;
        // Élément en partie hors de l'écran (bas du menu, guide de démarrage sur un petit écran) : on l'y amène. Quelques
        // essais, chacun une fois l'élément immobile : une rubrique du menu qui s'ouvre allonge encore la liste.
        if (outside && scrolls < 5 && t?.scroll !== false && height < vh - 16) {
          const at = `${Math.round(box.top)},${Math.round(box.bottom)}`;
          if (at !== boxKey) {
            boxKey = at;
            steady = 0;
          } else if (steady < 3) {
            steady += 1;
          } else {
            scrolls += 1;
            steady = 0;
            holeKey = "";
            els[0].scrollIntoView({ block: height < vh / 2 ? "center" : "nearest", inline: "nearest", behavior: reduced ? "instant" : "smooth" });
          }
          return;
        }
        const pad = t?.pad ?? 6;
        const cut: SpotRect = {
          left: Math.max(4, Math.round(box.left - pad)),
          top: Math.max(4, Math.round(box.top - pad)),
          right: Math.min(vw - 4, Math.round(box.right + pad)),
          bottom: Math.min(vh - 4, Math.round(box.bottom + pad)),
        };
        if (cut.right - cut.left >= 8 && cut.bottom - cut.top >= 8) {
          const key = `${cut.left},${cut.top},${cut.right},${cut.bottom},${vw},${vh}`;
          if (key === holeKey) {
            steady += 1;
          } else {
            holeKey = key;
            steady = 0;
            holeEl.dataset.on = "true";
            holeEl.style.left = `${cut.left}px`;
            holeEl.style.top = `${cut.top}px`;
            holeEl.style.width = `${cut.right - cut.left}px`;
            holeEl.style.height = `${cut.bottom - cut.top}px`;
            holeEl.style.borderRadius = `${Math.min(t?.radius ?? 12, (cut.right - cut.left) / 2, (cut.bottom - cut.top) / 2)}px`;
          }
          // La carte se place quand l'élément ne bouge plus (rubrique du menu ouverte, défilement terminé).
          if (steady >= 3 && key !== cardKey && waited > 180) {
            cardKey = key;
            place(cut, narrow, vw, vh);
          }
          return;
        }
        // Hors de l'écran malgré le défilement : traité comme un élément absent.
      }

      if (holeKey !== "none") {
        holeKey = "none";
        steady = 0;
        holeEl.dataset.on = "false";
        holeEl.style.left = `${Math.round(vw / 2)}px`;
        holeEl.style.top = `${Math.round(vh / 2)}px`;
        holeEl.style.width = "0px";
        holeEl.style.height = "0px";
      }
      const key = `none,${narrow ? "narrow" : "wide"}`;
      // Élément absent : on lui laisse un instant pour apparaître (page en cours de chargement), puis la carte se centre.
      if (key !== cardKey && (!t || cardKey !== "" || waited >= (t.wait ?? WAIT_FOR_TARGET_MS))) {
        cardKey = key;
        place(null, narrow, vw, vh);
      }
    };

    frame = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(frame);
  }, [stepKey, cardRef]);

  return (
    <>
      <style dangerouslySetInnerHTML={{ __html: SPOT_CSS }} />
      <div className="ix-spot-block" aria-hidden="true" />
      <div ref={hole} className="ix-spot-hole" data-on="false" aria-hidden="true" />
      <div
        ref={cardRef}
        className="ix-spot-card"
        data-ready="false"
        data-mode="center"
        role="dialog"
        aria-modal="true"
        aria-labelledby={labelledBy}
        aria-describedby={describedBy}
        tabIndex={-1}
      >
        <span ref={arrow} className="ix-spot-arrow" data-side="none" aria-hidden="true" />
        {children}
      </div>
    </>
  );
}

const SPOT_CSS = `
.ix-spot-block { position: fixed; inset: 0; z-index: 2600; touch-action: none; }
.ix-spot-hole {
  position: fixed; z-index: 2601; left: 50vw; top: 50vh; width: 0; height: 0; border-radius: 12px; pointer-events: none;
  box-shadow: 0 0 0 2px rgba(255, 255, 255, .92), 0 0 0 200vmax rgba(17, 10, 46, .64);
  transition: left .3s cubic-bezier(.4, 0, .2, 1), top .3s cubic-bezier(.4, 0, .2, 1), width .3s cubic-bezier(.4, 0, .2, 1),
    height .3s cubic-bezier(.4, 0, .2, 1), border-radius .3s ease, box-shadow .2s ease;
}
.ix-spot-hole[data-on="false"] { box-shadow: 0 0 0 0 rgba(255, 255, 255, 0), 0 0 0 200vmax rgba(17, 10, 46, .64); }

.ix-spot-card {
  position: fixed; z-index: 2602; width: min(372px, calc(100vw - 24px)); max-height: calc(100dvh - 24px);
  opacity: 0; transform: translateY(6px); pointer-events: none; outline: none;
}
.ix-spot-card[data-ready="true"] {
  opacity: 1; transform: none; pointer-events: auto;
  transition: opacity .18s ease, transform .22s cubic-bezier(.2, .8, .2, 1);
}
.ix-spot-card[data-mode="center"] { left: 50%; top: 50%; translate: -50% -50%; }
.ix-spot-card[data-mode^="sheet"] { left: 12px; right: 12px; width: auto; max-width: 440px; margin-inline: auto; }
.ix-spot-card[data-mode="sheet-bottom"] { bottom: max(12px, env(safe-area-inset-bottom)); }
.ix-spot-card[data-mode="sheet-top"] { top: max(12px, env(safe-area-inset-top)); }
.ix-spot-card[data-mode="sheet-center"] { top: 50%; translate: 0 -50%; }

.ix-spot-arrow {
  position: absolute; z-index: -1; width: 14px; height: 14px; border-radius: 3px; rotate: 45deg;
  background: var(--theme-surface); box-shadow: 0 0 0 1px var(--theme-border);
}
.ix-spot-arrow[data-side="none"] { display: none; }
.ix-spot-arrow[data-side="left"] { left: -6px; top: calc(var(--ix-spot-arrow, 40px) - 7px); }
.ix-spot-arrow[data-side="right"] { right: -6px; top: calc(var(--ix-spot-arrow, 40px) - 7px); }
.ix-spot-arrow[data-side="top"] { top: -6px; left: calc(var(--ix-spot-arrow, 40px) - 7px); }
.ix-spot-arrow[data-side="bottom"] { bottom: -6px; left: calc(var(--ix-spot-arrow, 40px) - 7px); }
.ix-spot-arrow[data-tone="band"] { background: #2E1065; box-shadow: none; }

@media (prefers-reduced-motion: reduce) {
  .ix-spot-hole { transition: none; }
  .ix-spot-card, .ix-spot-card[data-ready="true"] { transform: none; transition: none; }
}
`;
