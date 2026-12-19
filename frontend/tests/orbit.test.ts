import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import {
  ORBIT_CENTER, ORBIT_END_X, ORBIT_IMG_H, ORBIT_IMG_W, ORBIT_INNER_RADIUS, ORBIT_ITEMS, ORBIT_OUTER_RADIUS,
} from "@/components/home/orbit";
import { SECTOR_ICON_PATHS } from "@/components/site/SectorIcon";
import { EDITIONS, sortEditions } from "@/lib/editions";
import { SECTORS } from "@/lib/catalog";
import { HOME_TEXTS } from "@/components/home/homeTexts";

const radius = (x: number, y: number) => Math.hypot(x - ORBIT_CENTER.x, y - ORBIT_CENTER.y);
const INNER = ORBIT_ITEMS.slice(0, 9);
const OUTER = ORBIT_ITEMS.slice(9);

describe("orbite de l'accueil : une icône par secteur", () => {
  it("couvre les 19 secteurs du catalogue, une seule fois chacun, dans l'ordre des éditions", () => {
    const codes = ORBIT_ITEMS.map((i) => i.code);
    expect(new Set(codes).size).toBe(codes.length);
    expect([...codes].sort()).toEqual(SECTORS.map((s) => s.code).sort());
    expect(codes).toEqual(sortEditions(SECTORS).map((s) => s.code));
    expect(codes).toEqual(Object.keys(EDITIONS));
    expect(ORBIT_ITEMS).toHaveLength(19);
  });

  it("dessine chaque secteur avec son propre pictogramme (jamais la grille par défaut, sauf « Autre »)", () => {
    for (const { code } of ORBIT_ITEMS) expect(SECTOR_ICON_PATHS[code], `icône ${code}`).toBeTruthy();
    // Aucun secteur ne partage le tracé d'un autre : 19 pictogrammes différents (comparés d'après le SVG produit).
    const drawn = ORBIT_ITEMS.map((i) => renderToStaticMarkup(createElement("svg", null, SECTOR_ICON_PATHS[i.code])));
    expect(new Set(drawn).size).toBe(19);
  });

  it("garde les icônes sur leurs deux arcs (rayons 360 et 455 autour de (1300 ; 625))", () => {
    expect(INNER).toHaveLength(9);
    expect(OUTER).toHaveLength(10);
    for (const i of INNER) expect(Math.abs(radius(i.x, i.y) - ORBIT_INNER_RADIUS), i.code).toBeLessThan(0.3);
    for (const i of OUTER) expect(Math.abs(radius(i.x, i.y) - ORBIT_OUTER_RADIUS), i.code).toBeLessThan(0.3);
  });

  it("espace les icônes régulièrement (≈ 70 px sur l'arc intérieur, ≈ 81 px sur l'arc extérieur) sans jamais les chevaucher", () => {
    const gaps = (row: typeof INNER) => row.slice(1).map((p, k) => Math.hypot(p.x - row[k].x, p.y - row[k].y));
    for (const g of gaps(INNER)) {
      expect(g).toBeGreaterThan(69.5);
      expect(g).toBeLessThan(71.3);
    }
    for (const g of gaps(OUTER)) {
      expect(g).toBeGreaterThan(80);
      expect(g).toBeLessThan(82);
    }
    // Icônes de 48 px : deux icônes quelconques (même sur deux arcs) restent à plus de 56 px l'une de l'autre.
    for (let a = 0; a < ORBIT_ITEMS.length; a += 1) {
      for (let b = a + 1; b < ORBIT_ITEMS.length; b += 1) {
        const d = Math.hypot(ORBIT_ITEMS[a].x - ORBIT_ITEMS[b].x, ORBIT_ITEMS[a].y - ORBIT_ITEMS[b].y);
        expect(d, `${ORBIT_ITEMS[a].code} / ${ORBIT_ITEMS[b].code}`).toBeGreaterThan(56);
      }
    }
  });

  it("reste dans l'image de fond, avec la place d'une icône (24 px) de chaque côté", () => {
    for (const i of ORBIT_ITEMS) {
      expect(i.x, `${i.code}.x`).toBeGreaterThan(24);
      expect(i.x, `${i.code}.x`).toBeLessThan(ORBIT_IMG_W - 24);
      expect(i.y, `${i.code}.y`).toBeGreaterThan(24);
      expect(i.y, `${i.code}.y`).toBeLessThan(ORBIT_IMG_H - 24);
    }
  });

  it("n'ouvre l'info-bulle vers la gauche que pour l'icône du bord droit", () => {
    const atEnd = ORBIT_ITEMS.filter((i) => i.x >= ORBIT_END_X).map((i) => i.code);
    expect(atEnd).toEqual(["other"]);
  });

  it("garde un libellé de liste dans les trois langues, qui parle des secteurs", () => {
    expect(HOME_TEXTS.fr.orbitLabel).toMatch(/secteur/i);
    expect(HOME_TEXTS.en.orbitLabel).toMatch(/sector/i);
    expect(HOME_TEXTS.es.orbitLabel).toMatch(/sector/i);
  });
});
