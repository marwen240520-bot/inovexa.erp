import { describe, expect, it } from "vitest";
import { routeEndpoints } from "../lib/routeData";

/** Les sept lectures du tableau de bord général (ventes, achats, clients, produits, factures, commandes, employés). */
const GENERAL = ["/sales", "/purchases", "/clients", "/products", "/invoices", "/orders", "/employees"];

describe("lectures préchargées de l'accueil (/dashboard)", () => {
  it("bureau (≥ 1024 px) : seulement le profil, l'accueil ne lit pas les listes du tableau de bord général", () => {
    expect(routeEndpoints("/dashboard", 1280)).toEqual(["/users/profile"]);
    expect(routeEndpoints("/dashboard", 1024)).toEqual(["/users/profile"]);
    // Avec une barre oblique finale ou une chaîne de requête : même page.
    expect(routeEndpoints("/dashboard/", 1366)).toEqual(["/users/profile"]);
    expect(routeEndpoints("/dashboard?tour=1", 1366)).toEqual(["/users/profile"]);
  });

  it("tablette et mobile (< 1024 px) : le tableau de bord général est préchargé comme avant", () => {
    for (const width of [1023, 768, 412, 390]) {
      const list = routeEndpoints("/dashboard", width);
      expect(list[0], `${width} px`).toBe("/users/profile");
      for (const read of GENERAL) expect(list, `${width} px`).toContain(read);
    }
  });

  it("les autres pages ne dépendent pas de la largeur de l'écran", () => {
    for (const path of ["/dashboard/sales", "/dashboard/clients", "/dashboard/hr", "/dashboard/finance"]) {
      expect(routeEndpoints(path, 1280), path).toEqual(routeEndpoints(path, 390));
      expect(routeEndpoints(path, 1280).length, path).toBeGreaterThan(0);
    }
    // Les pages d'un module à plusieurs pages lisent comme la page d'entrée du module.
    expect(routeEndpoints("/dashboard/finance/income", 1280)).toEqual(routeEndpoints("/dashboard/finance", 1280));
  });

  it("une page inconnue ne précharge rien, et le résultat est une copie (la table de référence ne peut pas être modifiée par l'appelant)", () => {
    expect(routeEndpoints("/dashboard/inconnue", 1280)).toEqual([]);
    const list = routeEndpoints("/dashboard", 390);
    list.push("/x");
    expect(routeEndpoints("/dashboard", 390)).not.toContain("/x");
    const desktop = routeEndpoints("/dashboard", 1280);
    desktop.push("/y");
    expect(routeEndpoints("/dashboard", 1280)).toEqual(["/users/profile"]);
  });
});
