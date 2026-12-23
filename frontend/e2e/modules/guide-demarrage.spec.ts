import type { APIRequestContext, Page } from "@playwright/test";
import { API, apiFor, expect, signIn, test, uniq, type Session } from "../fixtures";

/**
 * Guide « Bien démarrer avec Inovexa ERP » 100 % dynamique (v13). Le serveur choisit six tâches au plus :
 *  - d'après les modules ERP OUVERTS (société, client, produit, devis, vente, achat quand tout est ouvert) ;
 *  - complétées par les modules du MÉTIER quand il y a moins de six tâches de modules ERP ;
 *  - uniquement les modules du métier quand aucun module ERP n'est ouvert.
 * Les règles de choix sont contrôlées côté serveur (tests unitaires et e2e RLS) ; ici on contrôle ce que la personne voit, sur le bureau
 * ET le téléphone : la liste, l'ordre, la source annoncée, les pages et guides, les trois langues, le cochage tout seul, « Passer » /
 * « Reprendre », et la tenue de l'écran face à un serveur plus ancien ou plus récent que lui.
 * La société « vide » n'a que sa fiche remplie (par l'inscription d'essai) : aucune autre tâche n'est faite au départ.
 */

const CARD = '[data-tour="checklist"]';
const ROW = `${CARD} li.ix-gs-row`;

interface Card {
  source: string;
  subtitle: string;
  heading: string;
  done: number;
  total: number;
  rows: Array<{ task: string; state: string; title: string; action: string; href: string; guide: string }>;
}

/** Ce que la carte affiche, lu dans la page : source annoncée, phrase sous le titre, progression et une ligne par tâche. */
async function readCard(page: Page): Promise<Card | null> {
  return page.evaluate((card) => {
    const root = document.querySelector(card);
    if (!root) return null;
    const bar = root.querySelector('[role="progressbar"]');
    return {
      source: root.getAttribute("data-source") ?? "",
      subtitle: (root.querySelector(".ix-gs-words p")?.textContent ?? "").replace(/\s+/g, " ").trim(),
      heading: (root.querySelector(".ix-gs-words h2")?.textContent ?? "").replace(/\s+/g, " ").trim(),
      done: Number(bar?.getAttribute("aria-valuenow") ?? NaN),
      total: Number(bar?.getAttribute("aria-valuemax") ?? NaN),
      rows: Array.from(root.querySelectorAll("li.ix-gs-row")).map((li) => ({
        task: li.getAttribute("data-task") ?? "",
        state: li.getAttribute("data-state") ?? "",
        title: (li.querySelector(".ix-gs-title")?.textContent ?? "").replace(/\s+/g, " ").trim(),
        action: (li.querySelector(".ix-gs-btn-primary")?.textContent ?? "").replace(/\s+/g, " ").trim(),
        href: li.querySelector(".ix-gs-btn-primary")?.getAttribute("href") ?? "",
        guide: li.querySelector('a[href^="/dashboard/guides#"]')?.getAttribute("href") ?? "",
      })),
    };
  }, CARD);
}

/** Ouvre le tableau de bord et attend que la liste soit celle du serveur (le guide est relu à chaque retour sur la page). */
async function openHome(page: Page, expectedTasks?: string[]): Promise<Card> {
  const answered = page.waitForResponse((r) => r.url().startsWith(`${API}/onboarding`) && r.request().method() === "GET", { timeout: 25_000 });
  await page.goto("/dashboard");
  await answered;
  await expect(page.locator(CARD)).toBeVisible({ timeout: 25_000 });
  if (expectedTasks) {
    await expect.poll(async () => (await readCard(page))?.rows.map((r) => r.task).join(","), { message: "les tâches du guide", timeout: 20_000 }).toBe(expectedTasks.join(","));
  }
  return (await readCard(page))!;
}

async function modulesOf(request: APIRequestContext, s: Session): Promise<{ all: string[]; enabled: string[] }> {
  const view = await apiFor(request, s)<{ modules: Array<{ key: string; enabled: boolean }> }>("GET", "/account/modules");
  return { all: view.modules.map((m) => m.key), enabled: view.modules.filter((m) => m.enabled).map((m) => m.key) };
}
const setModules = (request: APIRequestContext, s: Session, keys: string[]) => apiFor(request, s)("PUT", "/account/modules", { modules: keys });

/** Modules du métier de la société (édition Commerce) : clé et noms dans les trois langues, tels que le serveur les donne. */
interface PackModule { key: string; label: { fr: string; en: string; es: string }; one: { fr: string; en: string; es: string } }
const packOf = (request: APIRequestContext, s: Session) => apiFor(request, s)<{ sector: string; modules: PackModule[] }>("GET", "/sector/pack");

/** Joue `body` avec les modules `keys` ouverts, puis remet les modules de la société comme ils étaient. */
async function withModules(request: APIRequestContext, s: Session, keys: "all" | string[], body: () => Promise<void>) {
  const before = await modulesOf(request, s);
  await setModules(request, s, keys === "all" ? before.all : keys);
  try { await body(); } finally { await setModules(request, s, before.enabled); }
}

const widths = (page: Page) => page.evaluate(() => ({ doc: document.documentElement.scrollWidth, win: window.innerWidth }));

/** La carte tient dans l'écran : pas de défilement de côté, titres non coupés, boutons visibles et assez hauts pour le doigt. */
async function expectFits(page: Page, isMobile: boolean) {
  const w = await widths(page);
  expect(w.doc, "la page ne déborde pas de côté").toBeLessThanOrEqual(w.win);
  const box = await page.locator(CARD).boundingBox();
  expect(box, "la carte est affichée").not.toBeNull();
  expect(box!.x, "la carte commence dans l'écran").toBeGreaterThanOrEqual(-1);
  expect(box!.x + box!.width, "la carte finit dans l'écran").toBeLessThanOrEqual(w.win + 1);
  // Le haut de la page non plus ne dépasse pas : « Actualiser » (barre du haut) et le bouton de profil restent dans l'écran, sans être coupés.
  const beyond = await page.evaluate((win) => Array.from(document.querySelectorAll<HTMLElement>('[data-toolbar] [data-action="refresh"], [data-toolbar], [data-tour="checklist"] .ix-gs-icon'))
    .filter((e) => e.getBoundingClientRect().right > win + 1).map((e) => e.getAttribute("data-action") ?? e.className), w.win);
  expect(beyond, "rien ne dépasse du bord droit de l'écran").toEqual([]);
  const clipped = await page.evaluate((row) => Array.from(document.querySelectorAll<HTMLElement>(`${row} .ix-gs-title`)).filter((t) => t.scrollWidth > t.clientWidth + 1).map((t) => t.textContent), ROW);
  expect(clipped, "aucun titre coupé").toEqual([]);
  const button = page.locator(`${ROW}[data-state="open"] .ix-gs-btn-primary`);
  if (await button.count()) {
    const b = (await button.boundingBox())!;
    expect(b.height, "bouton assez haut pour le doigt").toBeGreaterThanOrEqual(isMobile ? 38 : 34);
    expect(b.x + b.width, "bouton dans l'écran").toBeLessThanOrEqual(w.win + 1);
  }
}

const photo = (page: Page, name: string, isMobile: boolean) => page.locator(CARD).screenshot({ path: `test-results/captures/${name}-${isMobile ? "mobile" : "bureau"}.png` });

test.describe("Guide de démarrage : six tâches d'après les modules ouverts", () => {
  test("tous les modules ouverts : les six premières tâches des modules, dans l'ordre, source « modules »", async ({ page, request, emptySession, isMobile }) => {
    await withModules(request, emptySession, "all", async () => {
      await signIn(page, emptySession);
      const card = await openHome(page, ["company", "client", "product", "document", "sale", "purchase"]);
      expect(card.rows).toHaveLength(6);
      expect(card.source).toBe("modules");
      expect(card.subtitle).toBe("Les étapes suivent les modules que vous avez ouverts. Chacune se coche dès qu’elle est faite.");
      // La fiche de la société est remplie (inscription d'essai) : elle est faite toute seule ; la première tâche à faire est ouverte.
      expect(card.rows.map((r) => r.state)).toEqual(["done", "open", "todo", "todo", "todo", "todo"]);
      expect([card.done, card.total]).toEqual([1, 6]);
      // Chaque tâche mène à la page de son module ; la première vente passe par la caisse quand elle est ouverte.
      const open = card.rows[1];
      expect(open.title).toBe("Ajoutez votre premier client");
      expect(open.href).toBe("/dashboard/clients?guide=1");
      expect(open.guide).toBe("/dashboard/guides#clients");
      await expectFits(page, isMobile);
      await photo(page, "guide-tous-modules", isMobile);

      // Une tâche à faire s'ouvre au clic, l'autre se referme ; chacune porte son bouton, son guide et « Passer ».
      await page.locator(`${ROW}[data-task="purchase"] button.ix-gs-toggle`).click();
      await expect(page.locator(`${ROW}[data-task="purchase"]`)).toHaveAttribute("data-state", "open");
      await expect(page.locator(`${ROW}[data-task="client"]`)).toHaveAttribute("data-state", "todo");
      const purchase = (await readCard(page))!.rows.find((r) => r.task === "purchase")!;
      expect(purchase.title).toBe("Enregistrez votre premier achat");
      expect(purchase.href).toBe("/dashboard/purchases?guide=1");
      expect(purchase.guide).toBe("/dashboard/guides#purchases");
      await expect(page.locator(`${ROW}[data-task="purchase"]`).getByRole("button", { name: "Passer cette étape" })).toBeVisible();
      await expectFits(page, isMobile);

      // La caisse est ouverte : la première vente se fait à la caisse.
      await page.locator(`${ROW}[data-task="sale"] button.ix-gs-toggle`).click();
      const sale = (await readCard(page))!.rows.find((r) => r.task === "sale")!;
      expect(sale.state).toBe("open");
      expect(sale.href).toBe("/dashboard/pos?guide=1");
      expect(sale.guide).toBe("/dashboard/guides#pos");
    });
  });

  test("modules ouverts en partie : leurs tâches d'abord, puis celles du métier pour arriver à six, source « mixte »", async ({ page, request, emptySession, isMobile }) => {
    const pack = await packOf(request, emptySession);
    const [first, second] = pack.modules;
    await withModules(request, emptySession, ["clients", "stock", "hr"], async () => {
      await signIn(page, emptySession);
      const card = await openHome(page, ["company", "client", "stock", "hr", `sector:${first.key}`, `sector:${second.key}`]);
      expect(card.source).toBe("mixed");
      expect(card.subtitle).toBe("Les étapes suivent vos modules ouverts, complétés par ceux de votre métier. Chacune se coche dès qu’elle est faite.");
      expect([card.done, card.total]).toEqual([1, 6]);
      expect(card.rows.map((r) => r.state)).toEqual(["done", "open", "todo", "todo", "todo", "todo"]);

      // Les tâches de modules ERP sortent de leur page (avec guide) ; celles du métier ouvrent le module du métier, sans guide pas à pas.
      const byTask = Object.fromEntries(card.rows.map((r) => [r.task, r]));
      expect(byTask.stock.title).toBe("Faites un premier mouvement de stock");
      expect(byTask.hr.title).toBe("Ajoutez votre premier employé");
      // Les titres des modules du métier portent leur nom, tel que le serveur le donne.
      expect(byTask[`sector:${first.key}`].title).toContain(first.label.fr);
      expect(byTask[`sector:${second.key}`].title).toContain(second.label.fr);
      await page.locator(`${ROW}[data-task="sector:${first.key}"] button.ix-gs-toggle`).click();
      const sector = (await readCard(page))!.rows.find((r) => r.task === `sector:${first.key}`)!;
      expect(sector.state).toBe("open");
      expect(sector.action).toBe("Ouvrir le module");
      expect(sector.href).toBe(`/dashboard/sector/${first.key}?guide=1`);
      expect(sector.guide, "pas de guide pas à pas pour un module du métier").toBe("");
      await expect(page.locator(`${ROW}[data-task="sector:${first.key}"]`).getByRole("button", { name: "Passer cette étape" })).toBeVisible();
      await expectFits(page, isMobile);
      await photo(page, "guide-modules-partiels", isMobile);
    });
  });

  test("aucun module ERP ouvert : la société et les modules du métier, source « métier »", async ({ page, request, emptySession, isMobile }) => {
    const pack = await packOf(request, emptySession);
    expect(pack.modules.length, "l'édition Commerce a au moins cinq modules du métier").toBeGreaterThanOrEqual(5);
    const sectors = pack.modules.slice(0, 5);
    await withModules(request, emptySession, [], async () => {
      await signIn(page, emptySession);
      const card = await openHome(page, ["company", ...sectors.map((m) => `sector:${m.key}`)]);
      expect(card.source).toBe("sector");
      expect(card.subtitle).toBe("Aucun module ERP à configurer : les étapes viennent des modules de votre métier. Chacune se coche dès qu’elle est faite.");
      expect([card.done, card.total]).toEqual([1, 6]);
      expect(card.rows.map((r) => r.state)).toEqual(["done", "open", "todo", "todo", "todo", "todo"]);
      // Aucune tâche d'un module ERP : tout vient du métier (hors fiche de la société).
      for (const [i, m] of sectors.entries()) {
        const row = card.rows[i + 1];
        expect(row.title, `titre de ${m.key}`).toContain(m.label.fr);
        expect(row.title, `titre de ${m.key}`).toContain("créez votre premier enregistrement");
      }
      const first = card.rows[1];
      expect(first.href).toBe(`/dashboard/sector/${sectors[0].key}?guide=1`);
      expect(first.action).toBe("Ouvrir le module");
      expect(first.guide).toBe("");
      await expectFits(page, isMobile);
      await photo(page, "guide-aucun-module", isMobile);

      // Le texte d'une tâche ouverte parle des enregistrements de ce module.
      await expect(page.locator(`${ROW}[data-task="sector:${sectors[0].key}"] .ix-gs-panel p`)).toContainText(`un enregistrement par ${sectors[0].one.fr}`);
    });
  });

  test("la liste suit les modules : en ouvrir ou en fermer recompose les tâches, sans perdre ce qui est fait", async ({ page, request, emptySession }) => {
    const pack = await packOf(request, emptySession);
    await withModules(request, emptySession, [], async () => {
      await signIn(page, emptySession);
      const none = await openHome(page, ["company", ...pack.modules.slice(0, 5).map((m) => `sector:${m.key}`)]);
      expect(none.source).toBe("sector");

      // On ouvre le module Clients : sa tâche prend la place, juste après la société, et un module du métier s'efface.
      await setModules(request, emptySession, ["clients"]);
      const mixed = await openHome(page, ["company", "client", ...pack.modules.slice(0, 4).map((m) => `sector:${m.key}`)]);
      expect(mixed.source).toBe("mixed");
      expect(mixed.rows.find((r) => r.task === "company")!.state).toBe("done");

      // On ouvre tous les modules : plus aucune tâche du métier.
      const all = (await modulesOf(request, emptySession)).all;
      await setModules(request, emptySession, all);
      const modules = await openHome(page, ["company", "client", "product", "document", "sale", "purchase"]);
      expect(modules.source).toBe("modules");
      expect(modules.rows.find((r) => r.task === "company")!.state).toBe("done");
    });
  });
});

test.describe("Guide de démarrage : langues", () => {
  test("en anglais et en espagnol, les tâches des modules ERP et du métier sont écrites dans la langue de l'écran", async ({ page, request, emptySession, isMobile }) => {
    const pack = await packOf(request, emptySession);
    const m = pack.modules[0];
    await withModules(request, emptySession, ["clients"], async () => {
      for (const lang of ["en", "es"] as const) {
        await signIn(page, emptySession, lang);
        const card = await openHome(page, ["company", "client", ...pack.modules.slice(0, 4).map((x) => `sector:${x.key}`)]);
        const client = card.rows.find((r) => r.task === "client")!;
        const sector = card.rows.find((r) => r.task === `sector:${m.key}`)!;
        const name = m.label[lang];
        if (lang === "en") {
          expect(card.heading).toBe("Get started with Inovexa ERP");
          expect(card.subtitle).toBe("The steps follow your open modules, completed with those of your business. Each one ticks itself as soon as it is done.");
          expect(client.title).toBe("Add your first client");
          expect(sector.title).toBe(`${name}: create your first record`);
        } else {
          expect(card.heading).toBe("Empiece bien con Inovexa ERP");
          expect(card.subtitle).toBe("Los pasos siguen sus módulos abiertos, completados con los de su actividad. Cada uno se marca en cuanto está hecho.");
          expect(client.title).toBe("Añada su primer cliente");
          expect(sector.title).toBe(`${name}: cree su primer registro`);
        }
        // Le nom du module du métier est celui de la langue de l'écran, pas le nom français.
        expect(name, `nom du module ${m.key} en ${lang}`).not.toBe("");
        if (name !== m.label.fr) expect(sector.title).not.toContain(m.label.fr);
        await expectFits(page, isMobile);
      }
    });
  });
});

test.describe("Guide de démarrage : « Passer », « Reprendre » et cochage tout seul", () => {
  test("« Passer cette étape » est mémorisé par le serveur, la tâche suivante s'ouvre, « Reprendre » la remet à faire", async ({ page, request, emptySession, isMobile }) => {
    await withModules(request, emptySession, "all", async () => {
      await signIn(page, emptySession);
      await openHome(page, ["company", "client", "product", "document", "sale", "purchase"]);

      // Les lectures et les enregistrements demandent la liste dynamique (v=2).
      const patch = page.waitForRequest((r) => r.url().startsWith(`${API}/onboarding`) && r.method() === "PATCH");
      await page.locator(`${ROW}[data-task="client"]`).getByRole("button", { name: "Passer cette étape" }).click();
      const request2 = await patch;
      expect(new URL(request2.url()).searchParams.get("v"), "PATCH /onboarding demande la liste dynamique").toBe("2");
      expect(request2.postDataJSON()).toEqual({ check: "client" });

      let card = (await readCard(page))!;
      expect(card.rows.map((r) => [r.task, r.state])).toEqual([
        ["company", "done"], ["client", "skipped"], ["product", "open"], ["document", "todo"], ["sale", "todo"], ["purchase", "todo"],
      ]);
      expect([card.done, card.total]).toEqual([2, 6]);
      await expect(page.locator(`${ROW}[data-task="client"]`)).toContainText("Étape passée");

      // Le serveur s'en souvient : après rechargement la tâche est toujours passée.
      card = await openHome(page, ["company", "client", "product", "document", "sale", "purchase"]);
      expect(card.rows.map((r) => r.state)).toEqual(["done", "skipped", "open", "todo", "todo", "todo"]);
      await expectFits(page, isMobile);

      // « Reprendre cette étape » : la tâche redevient à faire, et c'est de nouveau la première.
      await page.locator(`${ROW}[data-task="client"]`).getByRole("button", { name: "Reprendre cette étape" }).click();
      await expect(page.locator(`${ROW}[data-task="client"]`)).toHaveAttribute("data-state", "open");
      card = await openHome(page, ["company", "client", "product", "document", "sale", "purchase"]);
      expect(card.rows.map((r) => r.state)).toEqual(["done", "open", "todo", "todo", "todo", "todo"]);
      expect([card.done, card.total]).toEqual([1, 6]);
    });
  });

  test("une tâche du métier se passe et se reprend comme les autres", async ({ page, request, emptySession }) => {
    const pack = await packOf(request, emptySession);
    const key = `sector:${pack.modules[0].key}`;
    await withModules(request, emptySession, [], async () => {
      await signIn(page, emptySession);
      const tasks = ["company", ...pack.modules.slice(0, 5).map((m) => `sector:${m.key}`)];
      await openHome(page, tasks);
      const patch = page.waitForRequest((r) => r.url().startsWith(`${API}/onboarding`) && r.method() === "PATCH");
      await page.locator(`${ROW}[data-task="${key}"]`).getByRole("button", { name: "Passer cette étape" }).click();
      expect((await patch).postDataJSON()).toEqual({ check: key });
      await expect(page.locator(`${ROW}[data-task="${key}"]`)).toHaveAttribute("data-state", "skipped");
      expect((await openHome(page, tasks)).rows.find((r) => r.task === key)!.state, "mémorisé par le serveur").toBe("skipped");
      await page.locator(`${ROW}[data-task="${key}"]`).getByRole("button", { name: "Reprendre cette étape" }).click();
      await expect(page.locator(`${ROW}[data-task="${key}"]`)).toHaveAttribute("data-state", "open");
      expect((await openHome(page, tasks)).rows.find((r) => r.task === key)!.state).toBe("open");
    });
  });

  test("une tâche se coche toute seule quand la donnée existe, et reste faite ensuite", async ({ page, request, emptySession, isMobile }) => {
    const pack = await packOf(request, emptySession);
    const api = apiFor(request, emptySession);
    await withModules(request, emptySession, ["categories"], async () => {
      await signIn(page, emptySession);
      const tasks = ["company", "category", ...pack.modules.slice(0, 4).map((m) => `sector:${m.key}`)];
      const before = await openHome(page, tasks);
      expect(before.source).toBe("mixed");
      expect(before.rows.find((r) => r.task === "category")!.state, "aucune catégorie : la tâche est à faire").toBe("open");

      // Une vraie catégorie (créée par l'API) : la tâche passe à « Terminé » sans que la personne ne coche rien, la suivante s'ouvre.
      const created = await api<{ id: number }>("POST", "/categories", { name: `Boissons ${uniq()}` });
      try {
        const after = await openHome(page, tasks);
        expect(after.rows.find((r) => r.task === "category")!.state, "catégorie créée : tâche faite").toBe("done");
        expect(after.rows.map((r) => r.state)).toEqual(["done", "done", "open", "todo", "todo", "todo"]);
        expect([after.done, after.total]).toEqual([2, 6]);
        await expect(page.locator(`${ROW}[data-task="category"]`)).toContainText("Terminé");
        await expect(page.locator(`${ROW}[data-task="category"] button`)).toHaveCount(0);
        await expectFits(page, isMobile);
        await photo(page, "guide-tache-faite", isMobile);
      } finally {
        await api("DELETE", `/categories/${created.id}`);
      }
      // La progression ne recule pas : la catégorie supprimée, la tâche vue faite reste faite.
      const kept = await openHome(page, tasks);
      expect(kept.rows.find((r) => r.task === "category")!.state, "une tâche faite reste faite").toBe("done");
    });
  });
});

test.describe("Guide de démarrage : serveur plus ancien ou plus récent que l'écran", () => {
  test("un serveur qui ne connaît pas la liste dynamique renvoie les étapes d'origine : l'écran les affiche", async ({ page, request, emptySession, isMobile }) => {
    await withModules(request, emptySession, "all", async () => {
      // On renvoie à l'écran la réponse que ferait un ancien serveur : la même requête, sans « v=2 ».
      await page.route((url) => url.href.startsWith(`${API}/onboarding`), async (route) => {
        if (route.request().method() !== "GET") return route.continue();
        const url = new URL(route.request().url());
        url.searchParams.delete("v");
        await route.fulfill({ response: await route.fetch({ url: url.toString() }) });
      });
      await signIn(page, emptySession);
      // Étapes d'origine avec tous les modules ouverts : photo, société, client, produit, devis (la première vente n'est proposée qu'en l'absence de « Factures & devis ») et assistant.
      const card = await openHome(page, ["avatar", "company", "client", "product", "document", "ai"]);
      expect(card.source, "pas d'indication de source avec un ancien serveur").toBe("legacy");
      expect(card.subtitle).toBe("Configurez l’essentiel en quelques minutes. Chaque étape se coche dès qu’elle est faite.");
      expect(card.rows.map((r) => r.state), "la photo de profil est la première étape à faire, la fiche société est faite").toEqual(["open", "done", "todo", "todo", "todo", "todo"]);
      expect([card.done, card.total]).toEqual([1, 6]);
      // Les textes des étapes d'origine sont ceux d'avant (rien n'a changé pour un compte servi par l'ancienne liste).
      expect(card.rows.map((r) => r.title)).toEqual([
        "Ajoutez votre photo de profil", "Complétez la fiche de votre société", "Ajoutez votre premier client", "Ajoutez un produit ou un service",
        "Créez votre premier devis", expect.stringMatching(/^Posez une question à /),
      ]);
      await expectFits(page, isMobile);
    });
  });

  test("une tâche inconnue de l'écran (serveur plus récent) est ignorée : les autres s'affichent et la progression ne la compte pas", async ({ page, request, emptySession, isMobile }) => {
    await withModules(request, emptySession, "all", async () => {
      await page.route((url) => url.href.startsWith(`${API}/onboarding`), async (route) => {
        if (route.request().method() !== "GET") return route.continue();
        const response = await route.fetch();
        const body = await response.json();
        body.checklist.steps.splice(1, 0, { key: "quantum", kind: "module", module: "quantum", done: false, manual: false });
        body.checklist.steps.push({ key: "sector:Bad Key", kind: "sector", module: "bad", done: false, manual: false });
        body.checklist.total = body.checklist.steps.length;
        await route.fulfill({ response, json: body });
      });
      await signIn(page, emptySession);
      const card = await openHome(page, ["company", "client", "product", "document", "sale", "purchase"]);
      expect([card.done, card.total], "seules les tâches affichées comptent").toEqual([1, 6]);
      expect(card.rows.map((r) => r.state)).toEqual(["done", "open", "todo", "todo", "todo", "todo"]);
      await expectFits(page, isMobile);
    });
  });
});

test.describe("Guide de démarrage : page ouverte par la tâche", () => {
  test("le bouton d'une tâche ouvre la bonne page ; celui d'un module du métier ouvre le module du métier", async ({ page, request, emptySession }) => {
    const pack = await packOf(request, emptySession);
    await withModules(request, emptySession, ["clients"], async () => {
      await signIn(page, emptySession);
      await openHome(page, ["company", "client", ...pack.modules.slice(0, 4).map((m) => `sector:${m.key}`)]);
      await page.locator(`${ROW}[data-task="client"] .ix-gs-btn-primary`).click();
      await expect(page).toHaveURL(/\/dashboard\/clients(\?|$)/);

      await openHome(page, ["company", "client", ...pack.modules.slice(0, 4).map((m) => `sector:${m.key}`)]);
      const first = pack.modules[0].key;
      await page.locator(`${ROW}[data-task="sector:${first}"] button.ix-gs-toggle`).click();
      await page.locator(`${ROW}[data-task="sector:${first}"] .ix-gs-btn-primary`).click();
      await expect(page).toHaveURL(new RegExp(`/dashboard/sector/${first}(\\?|$)`));
    });
  });
});
