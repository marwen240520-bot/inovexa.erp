import { describe, expect, it } from "vitest";
import { routeEndpoints } from "../lib/routeData";

/** Les sept lectures de l'ancien tableau de bord général : le serveur agrège désormais tout dans /home/overview. */
const LEGACY_LISTS = ["/sales", "/purchases", "/clients", "/products", "/invoices", "/orders", "/employees"];

describe("lectures préchargées de l'accueil (/dashboard)", () => {
  it("le tableau de bord unique précharge le profil, les indicateurs agrégés et les graphiques, rien d'autre", () => {
    expect(routeEndpoints("/dashboard")).toEqual(["/users/profile", "/home/overview", "/home/charts"]);
    // Avec une barre oblique finale, une chaîne de requête ou une ancre : même page.
    expect(routeEndpoints("/dashboard/")).toEqual(["/users/profile", "/home/overview", "/home/charts"]);
    expect(routeEndpoints("/dashboard?tour=1")).toEqual(["/users/profile", "/home/overview", "/home/charts"]);
    expect(routeEndpoints("/dashboard#metier")).toEqual(["/users/profile", "/home/overview", "/home/charts"]);
  });

  it("les listes complètes (ventes, achats, clients…) ne sont plus téléchargées pour calculer l'accueil", () => {
    const list = routeEndpoints("/dashboard");
    for (const read of LEGACY_LISTS) expect(list, read).not.toContain(read);
  });

  it("les autres pages ont leurs lectures, et les pages d'un module à plusieurs pages lisent comme la page d'entrée du module", () => {
    for (const path of ["/dashboard/sales", "/dashboard/clients", "/dashboard/hr", "/dashboard/finance"]) {
      expect(routeEndpoints(path).length, path).toBeGreaterThan(0);
    }
    expect(routeEndpoints("/dashboard/finance/income")).toEqual(routeEndpoints("/dashboard/finance"));
  });

  it("une page inconnue ne précharge rien, et le résultat est une copie (la table de référence ne peut pas être modifiée par l'appelant)", () => {
    expect(routeEndpoints("/dashboard/inconnue")).toEqual([]);
    const list = routeEndpoints("/dashboard");
    list.push("/x");
    expect(routeEndpoints("/dashboard")).toEqual(["/users/profile", "/home/overview", "/home/charts"]);
  });
});
