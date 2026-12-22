import { describe, expect, it } from "vitest";
import {
  ACTIVITY_PERIODS, HEADLINE_PRIORITY, LEAD_COUNT, RECENT_STATUS, barPercent, bucketLabel, compactNumber, deltaTone, formatDelta,
  formatKpiValue, kpiDelta, kpisByEntry, pickHeadline, pickText, splitLead, sum, type HomeKpi,
} from "../lib/homeOverview";

/** Un indicateur de test (valeurs par défaut sobres : un nombre, sans évolution). */
function kpi(id: string, over: Partial<HomeKpi> = {}): HomeKpi {
  return {
    id, entry: "sales", module: "sales", label: { fr: id, en: `${id} (en)`, es: `${id} (es)` },
    format: "number", tone: "info", href: "/dashboard/sales", value: 1, previous: null, ...over,
  };
}

const money = (n: number) => `${n.toFixed(3)} DT`;

describe("pickText", () => {
  const label = { fr: "Ventes", en: "Sales", es: "Ventas" };
  it("choisit la langue de l'écran, et le français quand la langue est inconnue", () => {
    expect(pickText(label, "en")).toBe("Sales");
    expect(pickText(label, "es")).toBe("Ventas");
    expect(pickText(label, "de")).toBe("Ventes");
  });
  it("ne plante pas sans texte", () => {
    expect(pickText(null, "fr")).toBe("");
    expect(pickText(undefined, "en")).toBe("");
  });
});

describe("kpisByEntry : un groupe par entrée du menu", () => {
  const list = [
    kpi("a", { entry: "sales" }), kpi("b", { entry: "documents", module: "invoices" }),
    kpi("c", { entry: "sales" }), kpi("d", { entry: "hr", module: "hr" }),
  ];
  it("regroupe par entrée en gardant l'ordre reçu (les entrées et les indicateurs)", () => {
    const grouped = kpisByEntry(list);
    expect([...grouped.keys()]).toEqual(["sales", "documents", "hr"]);
    expect(grouped.get("sales")!.map((k) => k.id)).toEqual(["a", "c"]);
  });
  it("une liste vide donne une table vide (société sans module ouvert)", () => {
    expect(kpisByEntry([]).size).toBe(0);
  });
  it("écarte un indicateur réservé à la paie sans la fonction locale de la société", () => {
    const withPayroll = [kpi("employees", { entry: "hr", module: "hr" }), kpi("payroll_month", { entry: "hr", module: "hr", feature: "payroll" })];
    expect(kpisByEntry(withPayroll).get("hr")!.map((k) => k.id)).toEqual(["employees"]);
    expect(kpisByEntry(withPayroll, null).get("hr")!.map((k) => k.id)).toEqual(["employees"]);
    expect(kpisByEntry(withPayroll, { payroll: false }).get("hr")!.map((k) => k.id)).toEqual(["employees"]);
    expect(kpisByEntry(withPayroll, { payroll: true }).get("hr")!.map((k) => k.id)).toEqual(["employees", "payroll_month"]);
  });
  it("une entrée qui ne garde aucun indicateur disparaît", () => {
    const onlyPayroll = [kpi("payroll_month", { entry: "hr", module: "hr", feature: "payroll" })];
    expect(kpisByEntry(onlyPayroll, { payroll: false }).has("hr")).toBe(false);
  });
});

describe("splitLead : les deux premiers indicateurs d'une carte, le reste derrière le bouton", () => {
  it("montre LEAD_COUNT indicateurs d'emblée", () => {
    expect(LEAD_COUNT).toBe(2);
    expect(splitLead([1, 2, 3, 4, 5])).toEqual({ lead: [1, 2], rest: [3, 4, 5] });
  });
  it("un module à un seul indicateur n'a rien derrière le bouton", () => {
    expect(splitLead([1])).toEqual({ lead: [1], rest: [] });
    expect(splitLead([])).toEqual({ lead: [], rest: [] });
  });
  it("accepte un autre nombre", () => {
    expect(splitLead([1, 2, 3], 1)).toEqual({ lead: [1], rest: [2, 3] });
  });
});

describe("pickHeadline : les chiffres clés du haut de page", () => {
  it("suit l'ordre de préférence, pas l'ordre de réception", () => {
    const list = [kpi("clients"), kpi("cash_balance"), kpi("revenue_month"), kpi("result_month"), kpi("purchases_month")];
    expect(pickHeadline(list).map((k) => k.id)).toEqual(["revenue_month", "purchases_month", "result_month", "cash_balance"]);
  });
  it("saute un chiffre dont la lecture a échoué (null) et prend le suivant", () => {
    const list = [kpi("revenue_month", { value: null }), kpi("purchases_month"), kpi("result_month"), kpi("cash_balance"), kpi("receivables")];
    expect(pickHeadline(list).map((k) => k.id)).toEqual(["purchases_month", "result_month", "cash_balance", "receivables"]);
  });
  it("garde un chiffre à zéro (0 est une valeur, pas une absence)", () => {
    expect(pickHeadline([kpi("revenue_month", { value: 0 })]).map((k) => k.id)).toEqual(["revenue_month"]);
  });
  it("une société qui n'a que quelques modules a moins de quatre chiffres, sans en inventer", () => {
    expect(pickHeadline([kpi("clients"), kpi("products")]).map((k) => k.id)).toEqual(["clients", "products"]);
    expect(pickHeadline([])).toEqual([]);
  });
  it("ignore les indicateurs qui ne sont pas dans la liste de préférence", () => {
    expect(pickHeadline([kpi("quotes_open"), kpi("ledger_gap")])).toEqual([]);
  });
  it("respecte le nombre demandé", () => {
    const list = HEADLINE_PRIORITY.map((id) => kpi(id));
    expect(pickHeadline(list, 2)).toHaveLength(2);
    expect(pickHeadline(list, 6)).toHaveLength(6);
  });
});

describe("formatKpiValue", () => {
  it("montre « — » quand la lecture a échoué, jamais un faux zéro", () => {
    expect(formatKpiValue({ value: null, format: "number" }, money)).toBe("—");
    expect(formatKpiValue({ value: null, format: "money" }, money)).toBe("—");
    expect(formatKpiValue({ value: Number.NaN, format: "number" }, money)).toBe("—");
  });
  it("un vrai zéro reste un zéro", () => {
    expect(formatKpiValue({ value: 0, format: "number" }, money)).toBe("0");
    expect(formatKpiValue({ value: 0, format: "money" }, money)).toBe("0.000 DT");
  });
  it("les montants passent par le formateur de la société", () => {
    expect(formatKpiValue({ value: 1234.5, format: "money" }, money)).toBe("1234.500 DT");
  });
  it("les pourcentages et les nombres suivent la langue", () => {
    expect(formatKpiValue({ value: 12.34, format: "percent" }, money, "en-US")).toBe("12.3 %");
    expect(formatKpiValue({ value: 12.34, format: "percent" }, money, "fr-FR")).toBe("12,3 %");
    expect(formatKpiValue({ value: 1234, format: "number" }, money, "en-US")).toBe("1,234");
  });
});

describe("kpiDelta : évolution par rapport au mois précédent", () => {
  it("calcule la hausse et la baisse en %, arrondies à 0,1", () => {
    expect(kpiDelta({ value: 112.5, previous: 100, format: "money" })).toEqual({ percent: 12.5, direction: "up" });
    expect(kpiDelta({ value: 92, previous: 100, format: "money" })).toEqual({ percent: -8, direction: "down" });
    expect(kpiDelta({ value: 100, previous: 100, format: "number" })).toEqual({ percent: 0, direction: "flat" });
    expect(kpiDelta({ value: 1, previous: 3, format: "number" })).toEqual({ percent: -66.7, direction: "down" });
  });
  it("pas d'évolution quand elle n'a pas de sens : pas de mois précédent, mois précédent à zéro, lecture échouée, pourcentage", () => {
    expect(kpiDelta({ value: 5, previous: null, format: "number" })).toBeNull();
    expect(kpiDelta({ value: 5, previous: 0, format: "number" })).toBeNull();
    expect(kpiDelta({ value: null, previous: 5, format: "number" })).toBeNull();
    expect(kpiDelta({ value: 30, previous: 20, format: "percent" })).toBeNull();
  });
  it("un mois précédent négatif (résultat en perte) garde le bon sens de la flèche", () => {
    // De −100 à −50 : la perte a diminué de moitié, donc c'est une amélioration (+50 %).
    expect(kpiDelta({ value: -50, previous: -100, format: "money" })).toEqual({ percent: 50, direction: "up" });
    expect(kpiDelta({ value: -150, previous: -100, format: "money" })).toEqual({ percent: -50, direction: "down" });
  });
});

describe("deltaTone : la couleur n'est donnée que quand le sens est sans ambiguïté", () => {
  const up = { percent: 10, direction: "up" as const };
  const down = { percent: -10, direction: "down" as const };
  const flat = { percent: 0, direction: "flat" as const };
  it("chiffre d'affaires, résultat, encaissements : la hausse est bonne, la baisse mauvaise", () => {
    for (const id of ["revenue_month", "sales_month", "result_month", "cashflow_month", "invoiced_month", "payments_month", "orders_month", "clients_new_month"]) {
      expect(deltaTone(id, up), id).toBe("good");
      expect(deltaTone(id, down), id).toBe("bad");
    }
  });
  it("achats, dépenses, impayés : neutre (une hausse n'est ni bonne ni mauvaise sans contexte)", () => {
    for (const id of ["purchases_month", "expenses_month", "receivables", "payables", "stock_value", "unknown_id"]) {
      expect(deltaTone(id, up), id).toBe("neutral");
      expect(deltaTone(id, down), id).toBe("neutral");
    }
  });
  it("une valeur stable est toujours neutre", () => {
    expect(deltaTone("revenue_month", flat)).toBe("neutral");
  });
});

describe("formatDelta", () => {
  it("affiche le signe et le pourcentage dans la langue", () => {
    expect(formatDelta({ percent: 12.5, direction: "up" }, "fr-FR")).toBe("+12,5 %");
    expect(formatDelta({ percent: 12.5, direction: "up" }, "en-US")).toBe("+12.5 %");
    expect(formatDelta({ percent: -8, direction: "down" }, "fr-FR")).toBe("−8 %");
    expect(formatDelta({ percent: 0, direction: "flat" }, "fr-FR")).toBe("0 %");
  });
});

describe("activité : tranches, barres et totaux", () => {
  it("compactNumber abrège les grands montants", () => {
    expect(compactNumber(1500, "en-US")).toBe("1.5K");
    expect(compactNumber(12, "en-US")).toBe("12");
  });
  it("sum ignore les valeurs absentes ou invalides", () => {
    expect(sum([1, 2, 3.5])).toBe(6.5);
    expect(sum(null)).toBe(0);
    expect(sum(undefined)).toBe(0);
    expect(sum([1, Number.NaN, 2])).toBe(3);
  });
  it("barPercent : proportion du maximum, au moins 3 % pour une petite valeur, jamais de barre pour zéro", () => {
    expect(barPercent(50, 100)).toBe(50);
    expect(barPercent(100, 100)).toBe(100);
    expect(barPercent(0.1, 100)).toBe(3);
    expect(barPercent(0, 100)).toBe(0);
    expect(barPercent(-5, 100)).toBe(0);
    expect(barPercent(5, 0)).toBe(0);
    expect(barPercent(200, 100)).toBe(100);
  });
  it("les cinq périodes connues sont exactement celles du serveur", () => {
    expect([...ACTIVITY_PERIODS]).toEqual(["day", "week", "month", "quarter", "year"]);
  });
});

describe("bucketLabel : étiquette d'une tranche d'après sa date de début", () => {
  it("mois : nom du mois dans la langue, et une lettre pour un téléphone", () => {
    expect(bucketLabel("month", "2026-07-01", "fr-FR", "fr").short.toLowerCase()).toContain("juil");
    expect(bucketLabel("month", "2026-07-01", "en-US", "en").short).toBe("Jul");
    expect(bucketLabel("month", "2026-07-01", "en-US", "en").narrow).toBe("J");
  });
  it("trimestre : T1…T4 en français et espagnol, Q1…Q4 en anglais", () => {
    expect(bucketLabel("quarter", "2026-01-01", "fr-FR", "fr").short).toBe("T1");
    expect(bucketLabel("quarter", "2026-04-01", "fr-FR", "fr").short).toBe("T2");
    expect(bucketLabel("quarter", "2026-10-01", "es-ES", "es").short).toBe("T4");
    expect(bucketLabel("quarter", "2026-07-01", "en-US", "en").short).toBe("Q3");
  });
  it("année : l'année, abrégée sur un téléphone", () => {
    expect(bucketLabel("year", "2025-01-01")).toEqual({ short: "2025", narrow: "’25" });
  });
  it("jour : le jour du mois, sans décalage de fuseau horaire", () => {
    expect(bucketLabel("day", "2026-07-01", "en-US", "en").short).toContain("1");
    expect(bucketLabel("day", "2026-07-31", "en-US", "en").short).toContain("31");
  });
  it("semaine : jour et mois de début", () => {
    expect(bucketLabel("week", "2026-07-06", "fr-FR", "fr").short).toBe("06/07");
  });
});

describe("RECENT_STATUS : un libellé et une couleur pour chaque statut affiché", () => {
  it("chaque statut a ses trois langues", () => {
    for (const [status, entry] of Object.entries(RECENT_STATUS)) {
      for (const lang of ["fr", "en", "es"] as const) expect(entry.text[lang], `${status} ${lang}`).toBeTruthy();
    }
  });
  it("couvre les statuts des commandes, des ventes et des pièces", () => {
    for (const status of ["pending", "processing", "delivered", "cancelled", "paid", "completed", "draft", "validated", "unpaid", "partial"]) {
      expect(RECENT_STATUS[status], status).toBeTruthy();
    }
  });
});
