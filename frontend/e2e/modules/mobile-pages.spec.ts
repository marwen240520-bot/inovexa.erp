import { execSync } from "node:child_process";
import type { Page } from "@playwright/test";
import { API, PASSWORD, SITE, apiFor, expect, signIn, test, uniq, type Session } from "../fixtures";
import { measureMobile, settleAnimations, type MobileReport } from "../mobile-checks";
import { seedCommerce as seed } from "../seed-commerce";

/**
 * VERSION TÉLÉPHONE, SUR TOUTES LES PAGES (Pixel 7, 412 px de large ; projet « mobile »).
 *
 * Chaque page est ouverte comme le ferait un client sur son téléphone, puis mesurée DANS la page (e2e/mobile-checks.ts) :
 *  - aucune barre de défilement horizontale, aucun élément qui dépasse de l'écran ;
 *  - aucun texte sous 11 px, aucun champ sous 16 px (Safari sur iPhone zoomerait la page au toucher) ;
 *  - aucune zone à toucher sous 24 px (minimum WCAG 2.2, critère 2.5.8) ; exceptions : les interrupteurs `role="switch"` (dessin de 40 × 22 px,
 *    zone à toucher élargie par un élément invisible) ;
 *  - aucun tableau plus large que l'écran : au-delà de deux colonnes, il devient une pile de cartes (components/ui/ResponsiveTables.tsx) ;
 *  - aucune commande recouverte par la barre du bas ou par les boutons flottants quand on est en bas de la page ;
 *  - le zoom du navigateur n'est pas interdit ;
 *  - aucune erreur dans la console, aucune requête en échec (garde automatique de e2e/fixtures.ts).
 *
 * Familles de pages : site public et écrans d'accès (sans session), société Commerce (toutes les pages de l'ERP), société Hôtellerie (écrans du
 * métier), assistant de configuration. Les écrans de l'administrateur de la plateforme et du transporteur demandent un rôle posé en base :
 * ils ne sont contrôlés que si `E2E_PSQL` donne la commande qui exécute du SQL lu sur son entrée standard, par exemple
 *   E2E_PSQL='su postgres -c "psql -p 5433 -d erp_navigateur -q"'
 * Sans elle, ces pages sont ignorées (et le disent).
 *
 * Un test complète la liste : la forme des cartes (ventes). Que l'ORDINATEUR reste inchangé est vérifié à part, dans le projet « bureau » :
 * e2e/modules/tableaux-ordinateur.spec.ts. Ce fichier-ci ne tourne que dans le projet « mobile » (playwright.config.ts).
 */
const PSQL = process.env.E2E_PSQL || "";

/** Compte avec un rôle de la plateforme (admin) ou transporteur : inscription par l'API, rôle posé en base, puis connexion. */
async function elevated(playwright: import("@playwright/test").PlaywrightWorkerArgs["playwright"], role: string): Promise<Session | null> {
  if (!PSQL) return null;
  const api = await playwright.request.newContext();
  try {
    const email = `mobile.${role}.${uniq()}@exemple.tn`;
    const reg = await api.post(`${API}/auth/register`, { data: { email, password: PASSWORD, acceptTerms: true } });
    expect(reg.status(), `inscription : ${await reg.text()}`).toBeLessThan(300);
    execSync(PSQL, { input: `UPDATE users SET role='${role}' WHERE email='${email}';\n`, stdio: ["pipe", "ignore", "pipe"] });
    const login = await api.post(`${API}/auth/login`, { data: { email, password: PASSWORD }, headers: { Origin: SITE } });
    expect(login.status(), `connexion : ${await login.text()}`).toBeLessThan(300);
    const body = await login.json();
    return { token: body.access_token, user: body.user, email, companyName: "" };
  } finally { await api.dispose(); }
}

/** Les défauts d'une page, en clair (liste vide = rien à signaler). */
function defects(r: MobileReport): string[] {
  const out: string[] = [];
  if (r.overflowX > 1) out.push(`la page dépasse l'écran de ${r.overflowX} px`);
  for (const w of r.wide) out.push(`dépasse de l'écran : ${w.sel} (${w.left} → ${w.right}) « ${w.text} »`);
  for (const t of r.smallText) out.push(`texte de ${t.fs} px : ${t.sel} « ${t.text} »`);
  for (const f of r.inputsSmallFont) out.push(`champ de ${f.fs} px : ${f.sel}`);
  for (const t of r.tinyTargets) {
    if (Math.min(t.w, t.h) >= 24 || t.sel.includes("[role=switch]")) continue;
    out.push(`zone à toucher de ${t.w} × ${t.h} px : ${t.sel} « ${t.text} »`);
  }
  for (const t of r.scrollTables) out.push(`tableau de ${t.width} px (${t.cols} colonnes) plus large que l'écran : ${t.sel}`);
  for (const o of r.obstructed) out.push(`recouvert par ${o.by} en bas de page : ${o.sel} « ${o.text} »`);
  if (r.zoomBlocked) out.push("le zoom du navigateur est interdit (viewport)");
  return out;
}

type Kind = "public" | "commerce" | "hotel" | "admin" | "transporteur" | "setup" | "empty";
const ROUTES: Array<[kind: Kind, name: string, path: string | ((ids: { invoiceId: number; quoteId: number }) => string)]> = [
  ["public", "site-accueil", "/"], ["public", "site-a-propos", "/about"], ["public", "site-blog", "/blog"], ["public", "site-blog-article", "/blog/agentic-erp-2026"],
  ["public", "site-contact", "/contact"], ["public", "site-confidentialite", "/privacy"], ["public", "site-produits", "/products"], ["public", "site-conditions", "/terms"],
  ["public", "site-secteurs", "/sectors"], ["public", "site-secteur-commerce", "/sectors/commerce"], ["public", "site-secteur-introuvable", "/sectors/inconnu"],
  ["public", "auth-connexion", "/auth/login"], ["public", "auth-inscription", "/auth/register"], ["public", "auth-mot-de-passe-oublie", "/auth/forgot-password"],
  ["public", "auth-verifier-email", "/auth/verify-email"], ["public", "auth-reinitialiser", "/reset-password?token=abc"],
  ["setup", "configuration-compte", "/setup"], ["commerce", "compte", "/account"],
  ["commerce", "tableau-de-bord", "/dashboard"],
  ["commerce", "comptabilite", "/dashboard/accounting"], ["commerce", "comptabilite-balance", "/dashboard/accounting/balance"], ["commerce", "comptabilite-banque", "/dashboard/accounting/bank"],
  ["commerce", "comptabilite-journal", "/dashboard/accounting/journal"], ["commerce", "comptabilite-resultat", "/dashboard/accounting/result"], ["commerce", "comptabilite-tva", "/dashboard/accounting/vat"],
  ["commerce", "ia", "/dashboard/ai"], ["commerce", "ia-analyses", "/dashboard/ai/analytics"], ["commerce", "ia-chat", "/dashboard/ai/chat"], ["commerce", "ia-previsions", "/dashboard/ai/forecasts"], ["commerce", "ia-recommandations", "/dashboard/ai/recommendations"],
  ["commerce", "analyses", "/dashboard/analytics"], ["commerce", "analyses-clients", "/dashboard/analytics/clients"], ["commerce", "analyses-employes", "/dashboard/analytics/employees"], ["commerce", "analyses-factures", "/dashboard/analytics/invoices"],
  ["commerce", "analyses-logistique", "/dashboard/analytics/logistics"], ["commerce", "analyses-commandes", "/dashboard/analytics/orders"], ["commerce", "analyses-produits", "/dashboard/analytics/products"], ["commerce", "analyses-ventes", "/dashboard/analytics/sales"],
  ["commerce", "rendez-vous", "/dashboard/appointments"], ["commerce", "categories", "/dashboard/categories"],
  ["commerce", "clients", "/dashboard/clients"], ["commerce", "clients-relances", "/dashboard/clients/followups"], ["commerce", "clients-apercu", "/dashboard/clients/overview"], ["commerce", "clients-prix", "/dashboard/clients/prices"],
  ["commerce", "societe", "/dashboard/company"], ["commerce", "crm", "/dashboard/crm"],
  ["commerce", "documents", "/dashboard/documents"], ["commerce", "document-facture", (ids) => `/dashboard/documents/${ids.invoiceId}`], ["commerce", "document-devis", (ids) => `/dashboard/documents/${ids.quoteId}`],
  ["commerce", "document-facture-modifier", (ids) => `/dashboard/documents/${ids.invoiceId}/edit`], ["commerce", "document-nouveau", "/dashboard/documents/new?type=invoice"],
  ["commerce", "documents-avoirs", "/dashboard/documents/credit-notes"], ["commerce", "documents-bons-livraison", "/dashboard/documents/delivery-notes"], ["commerce", "documents-receptions", "/dashboard/documents/goods-receipts"],
  ["commerce", "documents-reglements", "/dashboard/documents/payments"], ["commerce", "documents-reglements-clients", "/dashboard/documents/payments/clients"], ["commerce", "documents-reglements-fournisseurs", "/dashboard/documents/payments/suppliers"],
  ["commerce", "documents-bons-commande", "/dashboard/documents/purchase-orders"], ["commerce", "documents-devis", "/dashboard/documents/quotes"], ["commerce", "documents-avoirs-fournisseurs", "/dashboard/documents/supplier-credit-notes"], ["commerce", "documents-factures-fournisseurs", "/dashboard/documents/supplier-invoices"],
  ["commerce", "finance", "/dashboard/finance"], ["commerce", "finance-bilan", "/dashboard/finance/balance"], ["commerce", "finance-budget", "/dashboard/finance/budget"], ["commerce", "finance-tresorerie", "/dashboard/finance/cashflow"],
  ["commerce", "finance-depenses", "/dashboard/finance/expenses"], ["commerce", "finance-revenus", "/dashboard/finance/income"], ["commerce", "finance-factures", "/dashboard/finance/invoices"], ["commerce", "finance-ratios", "/dashboard/finance/ratios"],
  ["commerce", "guides", "/dashboard/guides"],
  ["commerce", "rh", "/dashboard/hr"], ["commerce", "rh-conges", "/dashboard/hr/leaves"], ["commerce", "rh-paie", "/dashboard/hr/payroll"], ["commerce", "rh-paie-parametres", "/dashboard/hr/payroll/settings"],
  ["commerce", "factures", "/dashboard/invoices"],
  ["commerce", "logistique", "/dashboard/logistics"], ["commerce", "logistique-analyses", "/dashboard/logistics/analytics"], ["commerce", "logistique-transporteurs", "/dashboard/logistics/carriers"], ["commerce", "logistique-expeditions", "/dashboard/logistics/shipments"],
  ["commerce", "modules", "/dashboard/modules"], ["commerce", "objectifs", "/dashboard/objectives"], ["commerce", "commandes", "/dashboard/orders"],
  ["commerce", "caisse", "/dashboard/pos"], ["commerce", "caisse-sessions", "/dashboard/pos/sessions"],
  ["commerce", "produits", "/dashboard/products"], ["commerce", "produits-suggestions", "/dashboard/products/suggestions"],
  ["commerce", "profil", "/dashboard/profile"], ["commerce", "profil-activite", "/dashboard/profile/activity"], ["commerce", "profil-securite", "/dashboard/profile/security"],
  ["commerce", "projets", "/dashboard/projects"], ["commerce", "achats", "/dashboard/purchases"],
  ["commerce", "rapports", "/dashboard/reports"], ["commerce", "rapports-metier", "/dashboard/reports/business"], ["commerce", "rapports-marges", "/dashboard/reports/business/margins"], ["commerce", "rapports-stock", "/dashboard/reports/business/stock"],
  ["commerce", "rapports-generer", "/dashboard/reports/generate"], ["commerce", "rapports-enregistres", "/dashboard/reports/saved"],
  ["commerce", "ventes", "/dashboard/sales"], ["commerce", "secteur-ancienne-adresse", "/dashboard/sector"], ["commerce", "parametres", "/dashboard/settings"],
  ["commerce", "stock", "/dashboard/stock"], ["commerce", "stock-alertes", "/dashboard/stock/alerts"], ["commerce", "stock-inventaires", "/dashboard/stock/counts"], ["commerce", "stock-niveaux", "/dashboard/stock/levels"],
  ["commerce", "stock-lots", "/dashboard/stock/lots"], ["commerce", "stock-gerer", "/dashboard/stock/manage"], ["commerce", "stock-mouvements", "/dashboard/stock/movements"], ["commerce", "stock-rotation", "/dashboard/stock/rotation"],
  ["commerce", "stock-valorisation", "/dashboard/stock/valuation"], ["commerce", "stock-entrepots", "/dashboard/stock/warehouses"], ["commerce", "fournisseurs", "/dashboard/suppliers"],
  ["hotel", "tableau-de-bord-hotel", "/dashboard"], ["hotel", "secteur-hotel-reservations", "/dashboard/sector/bookings"],
  ["admin", "admin", "/admin"], ["admin", "admin-comptes", "/admin/accounts"], ["admin", "admin-audit", "/admin/audit"], ["admin", "admin-secteurs", "/admin/sectors"], ["admin", "admin-parametres", "/admin/settings"],
  ["transporteur", "transporteur-tableau", "/transporteur/dashboard"], ["transporteur", "transporteur-profil", "/transporteur/profile"], ["transporteur", "transporteur-stats", "/transporteur/profile/stats"],
  ["transporteur", "transporteur-parametres", "/transporteur/settings"], ["transporteur", "transporteur-expeditions", "/transporteur/shipments"],
];

test.describe("Téléphone : toutes les pages", () => {
  test.setTimeout(120_000);
  let adminSession: Session | null = null;
  let carrierSession: Session | null = null;
  let setupSession: Session | null = null;

  async function visit(page: Page, kind: Kind, path: string, s: Session | null) {
    test.skip(kind !== "public" && !s, kind === "admin" || kind === "transporteur" ? "E2E_PSQL absent : le rôle ne peut pas être posé en base" : "session indisponible");
    if (s) await signIn(page, s);
    await page.goto(path, { waitUntil: "domcontentloaded" });
    await page.locator("h1, h2").first().waitFor({ timeout: 20_000 }).catch(() => undefined);
    await page.waitForLoadState("networkidle", { timeout: 15_000 }).catch(() => undefined);
    await page.waitForTimeout(500);
    await settleAnimations(page);
    const report = await measureMobile(page);
    expect(defects(report), `${path} sur téléphone`).toEqual([]);
  }
  const pathOf = (target: (typeof ROUTES)[number][2], ids: { invoiceId: number; quoteId: number }) => (typeof target === "function" ? target(ids) : target);
  const none = { invoiceId: 0, quoteId: 0 };

  for (const [kind, name, target] of ROUTES) {
    // Chaque famille ne demande QUE la société dont elle a besoin (l'inscription est limitée à 20 par 10 minutes et par adresse IP).
    if (kind === "commerce") {
      test(`${name}`, async ({ page, request, session }) => visit(page, kind, pathOf(target, await seed(request, session)), session));
    } else if (kind === "hotel") {
      test(`${name}`, async ({ page, sectorSession }) => visit(page, kind, pathOf(target, none), sectorSession));
    } else if (kind === "admin") {
      test(`${name}`, async ({ page, playwright }) => visit(page, kind, pathOf(target, none), (adminSession ??= await elevated(playwright, "super_admin"))));
    } else if (kind === "transporteur") {
      test(`${name}`, async ({ page, playwright }) => visit(page, kind, pathOf(target, none), (carrierSession ??= await elevated(playwright, "transporteur"))));
    } else if (kind === "setup") {
      test(`${name}`, async ({ page, request }) => {
        if (!setupSession) {
          const res = await request.post(`${API}/auth/register`, { data: { email: `mobile.setup.${uniq()}@exemple.tn`, password: PASSWORD, acceptTerms: true } });
          expect(res.status(), await res.text()).toBeLessThan(300);
          const body = await res.json();
          setupSession = { token: body.access_token, user: body.user, email: "", companyName: "" };
        }
        await visit(page, kind, pathOf(target, none), setupSession);
      });
    } else {
      test(`${name}`, async ({ page, guard }) => {
        // La page « introuvable » répond 404 : c'est voulu (vrai statut pour les moteurs de recherche), la page reste lisible sur téléphone.
        if (name.endsWith("introuvable")) guard.expect(/GET 404 .*\/sectors\/inconnu/);
        await visit(page, kind, pathOf(target, none), null);
      });
    }
  }
});

test.describe("Tableaux en cartes", () => {
  test("téléphone : un tableau à plusieurs colonnes devient une pile de cartes lisibles (ventes)", async ({ page, request, session }) => {
    await seed(request, session);
    await signIn(page, session);
    await page.goto("/dashboard/sales", { waitUntil: "domcontentloaded" });
    const table = page.locator("table[data-stacked]").first();
    await expect(table, "le tableau des ventes passe en cartes").toBeVisible({ timeout: 20_000 });
    await expect.poll(() => page.locator("table[data-stacked] tbody > tr").count(), { message: "les lignes de ventes sont affichées" }).toBeGreaterThan(1);
    // Les lignes glissent depuis la gauche pendant 0,3 s : on mesure une fois arrivées (sinon la première carte est vue à -7 px).
    await settleAnimations(page);

    const facts = await page.evaluate(() => {
      const vw = window.innerWidth;
      const t = document.querySelector<HTMLTableElement>("table[data-stacked]")!;
      const clean = (s: string | null | undefined) => (s || "").replace(/\s+/g, " ").trim();
      const heads = Array.from(t.querySelectorAll("thead th")).map((th) => clean(th.textContent));
      const rows = Array.from(t.querySelectorAll("tbody > tr"));
      const labelErrors: string[] = [];
      let labelled = 0;
      for (const tr of rows) {
        Array.from(tr.children).forEach((td, i) => {
          const label = td.getAttribute("data-label");
          if (td.getAttribute("data-m") !== "data" || !label) return;
          labelled += 1;
          if (clean(label) !== heads[i]) labelErrors.push(`colonne ${i} : « ${label} » au lieu de « ${heads[i]} »`);
        });
      }
      const tr0 = rows[0] as HTMLElement;
      const cs = getComputedStyle(tr0);
      const box = tr0.getBoundingClientRect();
      const framed = Array.from(document.querySelectorAll<HTMLElement>("[data-stack-wrap]")).filter((el) => {
        const c = getComputedStyle(el);
        return parseFloat(c.borderTopWidth) > 0 || c.boxShadow !== "none" || (c.backgroundColor !== "rgba(0, 0, 0, 0)" && c.backgroundColor !== "transparent");
      }).length;
      return {
        rows: rows.length, labelled, labelErrors, framed, display: cs.display, tableDisplay: getComputedStyle(t).display,
        cardInside: box.left >= 0 && box.right <= vw + 0.5, cardWidth: Math.round(box.width), cardLeft: Math.round(box.left * 10) / 10, cardRight: Math.round(box.right * 10) / 10, vw,
        headerVisible: Array.from(t.querySelectorAll<HTMLElement>("thead th")).filter((th) => th.getAttribute("data-m") !== "select" && getComputedStyle(th).display !== "none").length,
      };
    });
    expect(facts.rows, "des ventes sont affichées").toBeGreaterThan(1);
    expect(facts.tableDisplay, "le tableau n'est plus un tableau").not.toBe("table");
    expect(facts.display, "chaque ligne est une carte").not.toBe("table-row");
    expect(facts.cardInside, `la carte tient dans l'écran (de ${facts.cardLeft} à ${facts.cardRight} px, largeur ${facts.cardWidth}, écran ${facts.vw})`).toBe(true);
    expect(facts.labelled, "chaque valeur porte le nom de sa colonne").toBeGreaterThan(facts.rows);
    expect(facts.labelErrors, "le nom posé sur chaque valeur est celui de l'en-tête de sa colonne").toEqual([]);
    expect(facts.headerVisible, "les noms de colonnes ne s'affichent plus en en-tête").toBe(0);
    expect(facts.framed, "l'enveloppe qui ne contient que le tableau n'a plus de cadre (pas de carte dans une carte)").toBe(0);
  });
});

test.describe("Tableau de bord unique sur téléphone", () => {
  test.setTimeout(120_000);
  test("tous les modules ouverts et tous les blocs dépliés (79 indicateurs) : rien ne déborde, aucun texte ni zone à toucher trop petits", async ({ page, request, emptySession }) => {
    const api = apiFor(request, emptySession);
    const view = await api<{ modules: Array<{ key: string; enabled: boolean }> }>("GET", "/account/modules");
    const enabled = view.modules.filter((m) => m.enabled).map((m) => m.key);
    try {
      await api("PUT", "/account/modules", { modules: view.modules.map((m) => m.key) });
      await signIn(page, emptySession);
      await page.goto("/dashboard", { waitUntil: "domcontentloaded" });
      await expect(page.locator('[data-home="dashboard"][data-ready="true"]')).toBeAttached({ timeout: 25_000 });
      await expect(page.locator('[data-section="modules"] article[data-entry]').first()).toBeVisible({ timeout: 25_000 });
      await page.locator('[data-kpi-toggle="all"]').click();
      await expect(page.locator('[data-kpi-toggle="all"]')).toHaveAttribute("aria-pressed", "true");
      const tiles = await page.locator('[data-section="modules"] a[data-kpi]:visible').count();
      expect(tiles, "indicateurs affichés une fois tout déplié").toBeGreaterThanOrEqual(70);
      await page.waitForLoadState("networkidle", { timeout: 15_000 }).catch(() => undefined);
      await settleAnimations(page);
      const report = await measureMobile(page, { checkObstruction: true });
      expect(defects(report), "tableau de bord déplié sur téléphone").toEqual([]);
    } finally {
      await api("PUT", "/account/modules", { modules: enabled });
    }
  });
});

test.describe("Contrôle des mesures", () => {
  test("les mesures voient un débordement, un texte, un champ, une zone à toucher et un tableau trop petits ou trop larges (défauts injectés dans la page de connexion)", async ({ page }) => {
    await page.goto("/auth/login", { waitUntil: "domcontentloaded" });
    await page.locator("h1, h2").first().waitFor({ timeout: 20_000 });
    // Sans ce contrôle, un test qui ne trouve plus rien passerait pour une page parfaite. Les `!important` en ligne passent devant app/mobile.css.
    await page.evaluate(() => {
      const add = (el: HTMLElement, style: string, label?: string) => { el.setAttribute("style", style); if (label) el.setAttribute("aria-label", label); document.body.append(el); };
      const wide = document.createElement("div"); wide.textContent = "large"; add(wide, "position:absolute;left:0;top:0;width:900px;height:20px;background:red");
      const small = document.createElement("span"); small.textContent = "minuscule"; add(small, "font-size:8px !important");
      add(document.createElement("input"), "font-size:12px !important", "champ");
      add(document.createElement("button"), "width:16px !important;height:16px !important;min-width:0 !important;min-height:0 !important", "bouton");
      const table = document.createElement("table"); table.setAttribute("data-stack", "off"); table.innerHTML = "<tbody><tr><td>a</td><td>b</td><td>c</td></tr></tbody>";
      add(table, "width:700px !important;min-width:700px !important");
    });
    const found = defects(await measureMobile(page)).join("\n");
    expect(found, "débordement de la page").toMatch(/la page dépasse l'écran de \d+ px/);
    expect(found, "élément qui dépasse").toMatch(/dépasse de l'écran/);
    expect(found, "texte de 8 px").toMatch(/texte de 8 px/);
    expect(found, "champ de 12 px").toMatch(/champ de 12 px/);
    expect(found, "zone à toucher de 16 × 16 px").toMatch(/zone à toucher de 16 × 16 px/);
    expect(found, "tableau plus large que l'écran").toMatch(/tableau de \d+ px/);
  });
});
