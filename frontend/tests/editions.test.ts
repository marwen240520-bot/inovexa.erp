import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { EDITIONS, EDITION_TEXTS, editionHighlights, editionModules, editionName, editionTagline, sortEditions } from "@/lib/editions";
import { EDITION_CATALOG } from "@/lib/editionModules";
import { SECTORS } from "@/lib/catalog";

const root = join(__dirname, "..");
const LANGS = ["fr", "en", "es"] as const;

describe("éditions Inovexa", () => {
  it("couvrent tous les secteurs du catalogue, et aucun de plus", () => {
    expect(Object.keys(EDITIONS).sort()).toEqual(SECTORS.map((s) => s.code).sort());
  });
  it("ont un nom commercial « Inovexa ERP … » et une accroche dans les trois langues", () => {
    for (const [code, e] of Object.entries(EDITIONS)) {
      for (const l of LANGS) {
        expect(e.name[l], `${code}.${l}`).toMatch(/^Inovexa ERP /);
        expect(e.tagline[l].length, `${code}.${l} accroche`).toBeGreaterThan(10);
      }
    }
  });
  it("ont chacune leur logo (image) et leur règle de style", () => {
    const css = readFileSync(join(root, "components/site/edition-logo.css"), "utf8");
    for (const code of Object.keys(EDITIONS)) {
      expect(existsSync(join(root, `public/images/editions/${code}.svg`)), `logo ${code}`).toBe(true);
      expect(css).toContain(`data-edition="${code}"`);
    }
    expect(existsSync(join(root, "public/images/logo-inovexa-mark.svg"))).toBe(true);
  });
  it("donnent un libellé de repli à un secteur ajouté par l'administrateur", () => {
    expect(editionName("commerce", "fr")).toBe("Inovexa ERP Commerce");
    expect(editionName("inconnu", "fr", "Pêche")).toBe("Inovexa ERP Pêche");
    expect(editionName("inconnu", "fr")).toBe("Inovexa ERP");
    expect(editionTagline("inconnu", "fr")).toBe("");
  });
  it("présentent leurs modules métier (ceux du serveur) dans les trois langues, et aucun module pour un secteur inconnu", () => {
    for (const code of Object.keys(EDITIONS)) {
      for (const l of LANGS) {
        const mods = editionModules(code, l);
        expect(mods.length, `${code}.${l} modules`).toBeGreaterThanOrEqual(3);
        for (const m of mods) expect(m.label.length, `${code}.${m.key}.${l}`).toBeGreaterThan(2);
      }
    }
    expect(editionModules("commerce", "fr").map((m) => m.label)).toContain("Promotions et remises");
    expect(editionModules("commerce", "en").map((m) => m.label)).toContain("Promotions and discounts");
    expect(editionModules("inconnu", "fr")).toEqual([]);
    expect(Object.values(EDITION_CATALOG).reduce((n, e) => n + e.modules.length, 0)).toBe(91);
  });
  it("annoncent la facturation, le stock et les étapes d'après le catalogue, jamais plus", () => {
    expect(editionHighlights("hospitality").invoice).toBeGreaterThanOrEqual(1);
    // « Autre » : un seul module avancé, les contrats (workflow) — ni facturation ni stock. Le chiffre vient du catalogue généré.
    expect(editionHighlights("other")).toEqual({ invoice: 0, stock: 0, workflow: 1 });
    for (const code of Object.keys(EDITION_CATALOG)) {
      const mods = EDITION_CATALOG[code].modules;
      expect(editionHighlights(code), code).toEqual({
        invoice: mods.filter((m) => m.badges.includes("invoice")).length,
        stock: mods.filter((m) => m.badges.includes("stock")).length,
        workflow: mods.filter((m) => m.badges.includes("workflow")).length,
      });
    }
    expect(editionHighlights("inconnu")).toEqual({ invoice: 0, stock: 0, workflow: 0 });
  });
  it("s'affichent dans l'ordre du catalogue, un secteur ajouté par l'administrateur passant après", () => {
    const sorted = sortEditions([{ code: "peche" }, { code: "other" }, { code: "textile" }, { code: "commerce" }]);
    expect(sorted.map((s) => s.code)).toEqual(["commerce", "textile", "other", "peche"]);
    expect(sortEditions(SECTORS).map((s) => s.code)).toEqual(Object.keys(EDITIONS));
  });
  it("ont les textes du choix dans les trois langues", () => {
    for (const l of LANGS) for (const v of Object.values(EDITION_TEXTS[l])) expect(v.length).toBeGreaterThan(2);
  });
  it("sont annoncées sur la page Produits, avec un bouton vers l'inscription", () => {
    for (const l of LANGS) {
      const page = JSON.parse(readFileSync(join(root, `content/site/pages/products.${l}.json`), "utf8"));
      const section = page.blocks.find((b: { id?: string }) => b.id === "sectors");
      expect(section.blocks[0].t).toBe("sectors");
      expect(section.blocks[0].labels.cta.length).toBeGreaterThan(3);
      const hero = page.blocks.find((b: { t: string }) => b.t === "hero");
      const actions = hero.blocks.find((b: { t: string }) => b.t === "actions");
      expect(actions.links.some((x: { href: string }) => x.href === "#sectors")).toBe(true);
    }
  });
});
