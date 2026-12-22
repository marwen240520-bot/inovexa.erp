import type { APIRequestContext } from "@playwright/test";
import { apiFor, uniq, type Session } from "./fixtures";

/**
 * Jeu de données d'une société Commerce pour les contrôles d'affichage (produits, clients, fournisseurs, employés, achats, ventes, dépenses,
 * objectif, projet, rendez-vous, une facture émise avec un règlement partiel, un devis émis). Préparé UNE fois par processus de test :
 * les listes ne sont pas vides, donc leurs tableaux existent vraiment à l'écran.
 */
let seeded: Promise<{ invoiceId: number; quoteId: number }> | null = null;
export function seedCommerce(request: APIRequestContext, session: Session) {
  seeded ??= (async () => {
    const api = apiFor(request, session);
    const tryApi = async (method: any, path: string, data?: unknown) => { try { return await api(method, path, data); } catch { return null; } };
    const names = ["Stylo bille bleu pointe fine 0,7 mm", "Cahier 200 pages grands carreaux", "Classeur à levier A4 dos 80 mm", "Ramette papier A4 80 g (500 feuilles)", "Agrafeuse de bureau métal", "Marqueur permanent noir"];
    const products: any[] = [];
    for (const [i, name] of names.entries()) {
      products.push(await api("POST", "/products", { name: uniq(`${name} `), sku: uniq("AU-"), price: 1.5 + i * 2.3, quantity: i === 0 ? 30 : 40 + i * 10, vatRate: 19, minStock: i === 0 ? 20 : 10, category: "Papeterie" }));
    }
    const clients: any[] = [];
    for (const name of ["Librairie du Lac des Berges", "Société Tunisienne de Distribution et de Services Générale", "Hôtel Les Jasmins", "Cabinet Ben Salah & Associés"]) {
      clients.push(await api("POST", "/clients", { name: uniq(`${name} `), email: `${uniq("c")}@exemple.tn`, phone: "71 555 666", address: "Les Berges du Lac 2, Rue du Lac Windermere, Tunis", taxId: "7654321B/A/M/000" }));
    }
    for (const name of ["Papeterie Centrale du Sahel", "Grossiste Import Export Sfax"]) await api("POST", "/suppliers", { name: uniq(`${name} `), email: `${uniq("s")}@exemple.tn`, phone: "71 222 333", address: "Zone industrielle de Sfax" });
    for (const name of ["Amel Ben Salah", "Mohamed Ali Trabelsi", "Ines Jaziri"]) await api("POST", "/employees", { name: uniq(`${name} `), email: `${uniq("e")}@exemple.tn`, position: "Responsable des ventes et de la relation clientèle", department: "Magasin", salary: 1100, phone: "22 333 444", hireDate: "2025-01-15" });
    for (let i = 0; i < 4; i++) await tryApi("POST", "/purchases", { productId: products[i + 1].id, quantity: 30, unitPrice: 4.2, supplierName: "Papeterie Centrale du Sahel", status: i % 2 ? "pending" : "received" });
    for (let i = 0; i < 6; i++) await tryApi("POST", "/sales", { productId: products[i % 4].id, quantity: 2 + i, unitPrice: 1.5 + i, clientName: i % 2 ? "Client comptoir" : "Hôtel Les Jasmins", status: "completed" });
    await tryApi("POST", "/expenses", { category: "Loyer", amount: 1200, description: "Loyer du local commercial", date: "2026-12-01" });
    await tryApi("POST", "/expenses", { category: "Électricité", amount: 240.5, description: "Facture STEG", date: "2026-12-05" });
    await tryApi("POST", "/objectives", { title: "Chiffre d'affaires de décembre", metric: "revenue", period: "monthly", startDate: "2026-12-01", endDate: "2026-12-31", targetValue: 20000, currentValue: 7400, unit: "DT" });
    await tryApi("POST", "/projects", { name: "Réaménagement du magasin", department: "Magasin", budget: 15000, cost: 4200, status: "active", progress: 35, priority: "high", clientName: "Interne" });
    await tryApi("POST", "/appointments", { title: "Livraison de commande groupée", clientName: "Hôtel Les Jasmins", startAt: new Date(Date.now() + 86400000).toISOString(), endAt: new Date(Date.now() + 90000000).toISOString(), status: "confirmed" });
    const invoiceDraft = await api("POST", "/documents", { type: "invoice", partyId: clients[0].id, lines: products.slice(0, 4).map((p) => ({ productId: p.id, quantity: 10 })) });
    const invoice = await api<any>("POST", `/documents/${invoiceDraft.id}/validate`);
    await api("POST", `/documents/${invoice.id}/payments`, { amount: 20, method: "cash" });
    const quoteDraft = await api("POST", "/documents", { type: "quote", partyId: clients[1].id, lines: [{ productId: products[0].id, quantity: 50 }] });
    const quote = await api<any>("POST", `/documents/${quoteDraft.id}/validate`);
    return { invoiceId: invoice.id as number, quoteId: quote.id as number };
  })();
  return seeded;
}
