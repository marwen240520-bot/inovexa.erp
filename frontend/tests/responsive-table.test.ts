// Règles de décision de la transformation « tableau → cartes » sur téléphone (lib/responsiveTable.ts).
import { describe, expect, it } from "vitest";
import {
  MIN_STACK_COLUMNS, PHONE_MAX_WIDTH, PHONE_QUERY, cellLabels, cellRoles, expandHeaders, isActionHeader, labelLines, normalizeLabel, shouldStack, type CellFacts,
} from "@/lib/responsiveTable";

const cell = (over: Partial<CellFacts> = {}): CellFacts => ({ plainText: "", hasMedia: false, hasControls: false, onlyCheckbox: false, colSpan: 1, ...over });

describe("normalizeLabel", () => {
  it("réduit les espaces et coupe à 60 caractères", () => {
    expect(normalizeLabel("  Total \n  dépensé  ")).toBe("Total dépensé");
    expect(normalizeLabel(null)).toBe("");
    expect(normalizeLabel("x".repeat(100))).toHaveLength(60);
  });
});

describe("noms de colonnes", () => {
  it("une cellule qui couvre deux colonnes est répétée", () => {
    expect(expandHeaders([{ text: "Nom" }, { text: "Contact", colSpan: 2 }, { text: "Statut" }])).toEqual(["Nom", "Contact", "Contact", "Statut"]);
  });
  it("une portée absurde est bornée", () => {
    expect(expandHeaders([{ text: "A", colSpan: 9999 }])).toHaveLength(50);
    expect(expandHeaders([{ text: "A", colSpan: 0 }])).toEqual(["A"]);
  });
  it("chaque cellule reprend le nom de sa colonne, en comptant les cellules larges", () => {
    const headers = ["", "Client", "Produit", "Montant"];
    expect(cellLabels(headers, [{}, {}, {}, {}])).toEqual(["", "Client", "Produit", "Montant"]);
    expect(cellLabels(headers, [{}, { colSpan: 2 }, {}])).toEqual(["", "Client", "Montant"]);
  });
  it("une cellule qui couvre toute la largeur n'a pas de nom de colonne", () => {
    expect(cellLabels(["A", "B", "C"], [{ colSpan: 3 }])).toEqual([""]);
  });
  it("une ligne plus longue que l'en-tête ne plante pas", () => {
    expect(cellLabels(["A"], [{}, {}])).toEqual(["A", ""]);
  });
});

describe("hauteur réservée au nom d'une colonne", () => {
  it("une, deux ou trois lignes selon la longueur (≈ 16 caractères par ligne)", () => {
    expect(labelLines("")).toBe(1);
    expect(labelLines("Montant")).toBe(1);
    expect(labelLines("x".repeat(16))).toBe(1);
    expect(labelLines("x".repeat(17))).toBe(2);
    expect(labelLines("Secteur et modules")).toBe(2);
    expect(labelLines("x".repeat(32))).toBe(2);
    expect(labelLines("x".repeat(33))).toBe(3);
    expect(labelLines("x".repeat(60))).toBe(3);
  });
});

describe("colonne d'actions", () => {
  it("« Actions » dans les trois langues, ou un en-tête vide", () => {
    for (const label of ["Actions", "actions", "Acciones", "Opérations", "Options", ""]) expect(isActionHeader(label)).toBe(true);
    for (const label of ["Statut", "Action requise", "Montant"]) expect(isActionHeader(label)).toBe(false);
  });
});

describe("rôle de chaque cellule", () => {
  const headers = ["", "Client", "Produit", "Quantité", "Montant", "Statut", "Date", "Actions"];
  const row: CellFacts[] = [
    cell({ onlyCheckbox: true }),
    cell({ plainText: "Hôtel Les Jasmins" }),
    cell({ plainText: "Ramette A4" }),
    cell({ plainText: "10" }),
    cell({ plainText: "32 DT" }),
    cell({ hasControls: true }), // statut modifiable : une liste déroulante, sans autre texte
    cell({ plainText: "21/12/2026" }),
    cell({ hasControls: true }),
  ];
  it("case à cocher, titre, données et boutons d'action", () => {
    expect(cellRoles(row, headers)).toEqual(["select", "title", "data", "data", "data", "data", "data", "actions"]);
  });
  it("une liste déroulante au milieu d'une ligne est une donnée (Statut), pas une action", () => {
    expect(cellRoles(row, headers)[5]).toBe("data");
  });
  it("des boutons dans la dernière colonne sans en-tête « Actions » restent une donnée si l'en-tête est autre chose", () => {
    const roles = cellRoles([cell({ plainText: "A" }), cell({ plainText: "B" }), cell({ hasControls: true })], ["Nom", "Prix", "Statut"]);
    expect(roles).toEqual(["title", "data", "data"]);
  });
  it("une ligne d'une seule cellule (« Aucune vente ») reste une ligne simple", () => {
    expect(cellRoles([cell({ plainText: "Aucune vente", colSpan: 8 })], [""])).toEqual(["only"]);
  });
  it("le titre est la première cellule qui porte du texte, pas une colonne d'avatars", () => {
    expect(cellRoles([cell({ hasMedia: true }), cell({ plainText: "Amel Ben Salah" }), cell({ plainText: "Ventes" })], ["", "Nom", "Service"])).toEqual(["data", "title", "data"]);
  });
  it("sans aucun texte, une image sert de titre", () => {
    expect(cellRoles([cell({ hasMedia: true }), cell({ hasControls: true })], ["", ""])).toEqual(["title", "actions"]);
  });
  it("une case à cocher accompagnée de boutons n'est pas une simple case de sélection", () => {
    expect(cellRoles([cell({ hasControls: true, onlyCheckbox: false }), cell({ plainText: "x" }), cell({ plainText: "y" })], ["", "A", "B"])[0]).toBe("data");
  });
});

describe("faut-il passer en cartes ?", () => {
  const base = { columns: 8, width: 620, available: 380 };
  it("un tableau qui déborde de l'écran devient une liste de cartes", () => {
    expect(shouldStack(base)).toBe(true);
  });
  it("un tableau qui tient reste un tableau (une seule unité de tolérance)", () => {
    expect(shouldStack({ ...base, width: 380 })).toBe(false);
    expect(shouldStack({ ...base, width: 381 })).toBe(false);
    expect(shouldStack({ ...base, width: 382 })).toBe(true);
  });
  it("deux colonnes seulement : on garde le tableau", () => {
    expect(MIN_STACK_COLUMNS).toBe(3);
    expect(shouldStack({ ...base, columns: 2 })).toBe(false);
    expect(shouldStack({ ...base, columns: 3 })).toBe(true);
  });
  it("une page peut refuser (matrice, calendrier) ; un en-tête qui trie ou filtre est conservé", () => {
    expect(shouldStack({ ...base, optOut: true })).toBe(false);
    expect(shouldStack({ ...base, interactiveHeader: true })).toBe(false);
  });
  it("la limite « téléphone » est celle de app/mobile.css", () => {
    expect(PHONE_MAX_WIDTH).toBe(767);
    expect(PHONE_QUERY).toBe("(max-width: 767px)");
  });
});
