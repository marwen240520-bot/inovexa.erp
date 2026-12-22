"use client";
// components/ui/ResponsiveTables.tsx
// Sur téléphone, un tableau qui ne tient pas dans l'écran s'affiche en cartes (une carte par ligne) au lieu de défiler de côté :
// on voyait « Client | Produit | Quantité » et jamais le montant, le statut ni les boutons de la ligne.
//
// Ce composant ne dessine rien : il lit les <table> de la page, décide lesquels déborderaient et leur pose `data-stacked`, puis nomme chaque
// cellule (`data-label`, `data-m`). L'affichage en cartes est dans app/mobile.css ; les règles de décision sont dans lib/responsiveTable.ts
// (testées). Monté une fois pour toute l'application (app/layout.tsx) : les écrans n'ont rien à faire — un tableau neuf en profite tout de
// suite. Une page qui veut garder un vrai tableau (matrice, calendrier) écrit `data-stack="off"` sur le <table> ou sur un de ses parents.
// Sur ordinateur et tablette, ce composant ne fait rien (il n'observe même pas la page).
import { useEffect } from "react";
import {
  PHONE_QUERY, cellLabels, cellRoles, expandHeaders, labelLines, normalizeLabel, shouldStack, type CellFacts,
} from "@/lib/responsiveTable";

const CONTROLS = "button, a, select, [role='button']";

/** Texte lisible d'une cellule : celui qui n'est ni dans un bouton, ni dans une liste déroulante (sans copier la cellule : un grand tableau en a des centaines). */
function plainTextOf(cell: HTMLElement): string {
  let text = "";
  const walker = document.createTreeWalker(cell, NodeFilter.SHOW_TEXT);
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    const parent = node.parentElement;
    if (!parent || parent.closest("button, select, [role='button'], script, style")) continue;
    text += ` ${node.textContent || ""}`;
  }
  return normalizeLabel(text);
}

/** Cellule `<td>`/`<th>` → les faits dont lib/responsiveTable.ts a besoin. */
function factsOf(cell: HTMLTableCellElement): CellFacts {
  const plainText = plainTextOf(cell);
  const hasControls = !!cell.querySelector(CONTROLS);
  return {
    plainText,
    hasMedia: !!cell.querySelector("img, svg, canvas"),
    hasControls,
    onlyCheckbox: cell.querySelectorAll("input[type='checkbox']").length === 1 && plainText === "" && !hasControls,
    colSpan: cell.colSpan,
  };
}

/** Rangée d'en-tête : la dernière rangée de <thead> (les premières portent parfois un titre de groupe). */
function headerRow(table: HTMLTableElement): HTMLTableRowElement | null {
  const rows = table.tHead ? Array.from(table.tHead.rows) : [];
  return rows.length ? rows[rows.length - 1] : null;
}

/**
 * Les enveloppes qui ne contiennent QUE le tableau (carte, zone qui défile) perdent leur cadre en mode cartes : chaque ligne a déjà le sien,
 * sinon on verrait une carte dans une carte. Une enveloppe qui porte aussi autre chose (titre, pagination) garde son cadre.
 */
function wrappersOf(table: HTMLTableElement): HTMLElement[] {
  const wrappers: HTMLElement[] = [];
  let node = table.parentElement;
  for (let depth = 0; node && depth < 3; depth++, node = node.parentElement) {
    if (node === document.body || node.tagName === "MAIN" || node.matches("[role='dialog'], dialog, form")) break;
    if (node.children.length !== 1) break;
    wrappers.push(node);
  }
  return wrappers;
}

/**
 * Remet les marques `data-stack-wrap` d'aplomb pour tous les tableaux en cartes. À refaire à chaque changement de la page, pas seulement
 * quand un tableau devient une liste de cartes : l'écran peut ajouter ou retirer un voisin du tableau (chargement, pagination) APRÈS coup,
 * et l'enveloppe qui n'avait « que le tableau » au premier passage garderait sinon son cadre (carte dans une carte).
 */
function refreshWrappers(): void {
  const wanted = new Set<HTMLElement>();
  document.querySelectorAll<HTMLTableElement>("table[data-stacked='1']").forEach((table) => wrappersOf(table).forEach((node) => wanted.add(node)));
  wanted.forEach((node) => { if (node.dataset.stackWrap !== "1") node.dataset.stackWrap = "1"; });
  document.querySelectorAll<HTMLElement>("[data-stack-wrap]").forEach((node) => { if (!wanted.has(node)) delete node.dataset.stackWrap; });
}

function enhance(table: HTMLTableElement): void {
  if (table.dataset.stack === "off" || table.closest("[data-stack='off']")) return;
  const header = headerRow(table);
  if (!header) return;
  const headCells = Array.from(header.cells);
  const headers = expandHeaders(headCells.map((cell) => ({ text: cell.textContent || "", colSpan: cell.colSpan })));

  if (table.dataset.stacked !== "1") {
    const parent = table.parentElement;
    if (!parent || table.offsetWidth === 0) return; // masqué : on y repassera quand il s'affichera
    const style = getComputedStyle(parent);
    const available = parent.clientWidth - parseFloat(style.paddingLeft || "0") - parseFloat(style.paddingRight || "0");
    const interactiveHeader = headCells.some((cell) => !!cell.querySelector("button, a, select, input:not([type='checkbox'])"));
    if (!shouldStack({ columns: headers.length, width: table.offsetWidth, available, interactiveHeader })) return;
    table.dataset.stacked = "1";
    table.setAttribute("role", "table");
  }

  // En-tête : seule la case « tout sélectionner » qui porte un nom reste visible, avec ce nom (les autres ne servent à rien sur une liste de cartes :
  // l'écran a déjà sa propre case « tout sélectionner », ou la case de l'en-tête ne fait rien).
  headCells.forEach((cell) => {
    cell.setAttribute("role", "columnheader");
    const checkbox = factsOf(cell).onlyCheckbox ? cell.querySelector("input[type='checkbox']") : null;
    const name = checkbox ? normalizeLabel(checkbox.getAttribute("aria-label")) : "";
    const role = name ? "select" : "data";
    if (cell.dataset.m !== role) cell.dataset.m = role;
    if (cell.dataset.label !== name) cell.dataset.label = name;
  });

  const rows = Array.from(table.rows).filter((row) => row.parentElement !== table.tHead);
  for (const row of rows) {
    const cells = Array.from(row.cells);
    if (!cells.length) continue;
    const labels = cellLabels(headers, cells);
    const roles = cellRoles(cells.map(factsOf), labels);
    row.setAttribute("role", "row");
    cells.forEach((cell, index) => {
      cell.setAttribute("role", "cell");
      if (cell.dataset.label !== labels[index]) cell.dataset.label = labels[index];
      if (cell.dataset.m !== roles[index]) cell.dataset.m = roles[index];
      const lines = String(labelLines(labels[index]));
      if (cell.dataset.lines !== lines) cell.dataset.lines = lines;
    });
  }
}

function enhanceAll(root: ParentNode = document): void {
  root.querySelectorAll("table").forEach((table) => enhance(table as HTMLTableElement));
}

export default function ResponsiveTables() {
  useEffect(() => {
    const media = window.matchMedia(PHONE_QUERY);
    let observer: MutationObserver | null = null;
    let frame = 0;
    const pending = new Set<HTMLTableElement>();

    const flush = () => {
      frame = 0;
      const tables = Array.from(pending);
      pending.clear();
      tables.forEach((table) => { if (table.isConnected) enhance(table); });
      refreshWrappers();
    };
    const schedule = (table: HTMLTableElement) => {
      pending.add(table);
      if (!frame) frame = window.requestAnimationFrame(flush);
    };
    /** Un changement de la page (ailleurs que dans un tableau) peut changer ce que contient l'enveloppe d'un tableau. */
    const scheduleWrappers = () => {
      if (!frame) frame = window.requestAnimationFrame(flush);
    };

    const start = () => {
      if (observer) return;
      enhanceAll();
      refreshWrappers();
      observer = new MutationObserver((records) => {
        for (const record of records) {
          const target = record.target instanceof Element ? record.target : record.target.parentElement;
          const own = target?.closest("table");
          if (own) schedule(own as HTMLTableElement);
          record.addedNodes.forEach((node) => {
            if (!(node instanceof Element)) return;
            const inner = node.closest("table");
            if (inner) schedule(inner as HTMLTableElement);
            node.querySelectorAll("table").forEach((table) => schedule(table as HTMLTableElement));
          });
        }
        scheduleWrappers();
      });
      observer.observe(document.body, { childList: true, subtree: true });
    };
    const stop = () => {
      observer?.disconnect();
      observer = null;
      if (frame) window.cancelAnimationFrame(frame);
      frame = 0;
      pending.clear();
    };
    const sync = () => (media.matches ? start() : stop());

    sync();
    media.addEventListener("change", sync);
    // Tableau masqué au chargement (onglet, volet) puis affiché sans que la page change : on le reprend à la rotation ou au redimensionnement.
    const onResize = () => { if (media.matches) { enhanceAll(); refreshWrappers(); } };
    window.addEventListener("resize", onResize);
    return () => {
      stop();
      media.removeEventListener("change", sync);
      window.removeEventListener("resize", onResize);
    };
  }, []);

  return null;
}
