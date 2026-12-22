import { expect, signIn, test } from "../fixtures";
import { seedCommerce as seed } from "../seed-commerce";

/**
 * L'ORDINATEUR N'A PAS CHANGÉ (projet « bureau », 1280 px) : la mise en cartes des tableaux est une affaire de téléphone.
 *  - à 1280 px, aucun tableau n'est transformé : `display: table`, lignes `table-row`, aucun attribut posé par components/ui/ResponsiveTables.tsx ;
 *  - si l'on rétrécit la fenêtre sous 768 px, les tableaux passent en cartes et la page ne défile plus de côté ;
 *  - si on l'élargit de nouveau, ils sont rendus comme avant (les attributs posés restent sans effet : toutes les règles sont sous @media).
 */
test.describe("Tableaux sur ordinateur", () => {
  test("ordinateur : les tableaux restent des tableaux ; ils passent en cartes seulement si la fenêtre se rétrécit, et sont rendus comme avant quand elle s'élargit", async ({ page, request, session }) => {
    await seed(request, session);
    await signIn(page, session);
    await page.goto("/dashboard/sales", { waitUntil: "domcontentloaded" });
    const rows = page.locator("table tbody > tr");
    await expect(rows.first()).toBeVisible({ timeout: 20_000 });

    const layout = () => page.evaluate(() => {
      const t = document.querySelector("table")!;
      return {
        stacked: document.querySelectorAll("table[data-stacked]").length,
        table: getComputedStyle(t).display,
        row: getComputedStyle(t.querySelector("tbody > tr")!).display,
        overflow: Math.max(document.documentElement.scrollWidth, document.body.scrollWidth) - window.innerWidth,
      };
    });

    const wide = await layout();
    expect(wide.stacked, "ordinateur : aucun tableau en cartes").toBe(0);
    expect(wide.table).toBe("table");
    expect(wide.row).toBe("table-row");

    await page.setViewportSize({ width: 390, height: 844 });
    await expect.poll(async () => (await layout()).stacked, { message: "la fenêtre se rétrécit : le tableau passe en cartes", timeout: 10_000 }).toBeGreaterThan(0);
    const narrow = await layout();
    expect(narrow.table).not.toBe("table");
    expect(narrow.row).not.toBe("table-row");
    expect(narrow.overflow, "pas de défilement latéral en fenêtre étroite").toBeLessThanOrEqual(1);

    // En s'élargissant, la page n'a pas à retirer les attributs posés plus tôt : toutes les règles d'affichage en cartes sont sous
    // `@media (max-width: 767px)`, elles cessent de s'appliquer d'elles-mêmes. Ce qui compte, c'est le rendu.
    await page.setViewportSize({ width: 1280, height: 800 });
    await expect.poll(async () => (await layout()).table, { message: "la fenêtre s'élargit : le tableau est rendu tel qu'avant", timeout: 10_000 }).toBe("table");
    const again = await layout();
    expect(again.row).toBe("table-row");
    expect(again.overflow).toBeLessThanOrEqual(1);
  });
});
