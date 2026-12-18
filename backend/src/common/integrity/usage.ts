import { ConflictException } from '@nestjs/common';
import { EntityManager } from 'typeorm';

/**
 * Garde d'intégrité « cet élément est-il encore utilisé ? » avant une suppression.
 *
 * Pourquoi : la base ne porte que 3 clés étrangères (sur 66 tables). Supprimer un client, un fournisseur, un produit, un
 * salarié ou un compte bancaire déjà utilisé laissait donc des documents, écritures, bulletins ou règlements pointer vers
 * une fiche disparue (les documents gardent un « instantané » du nom, mais le lien et l'historique sont perdus).
 *
 * Règle : tant qu'au moins une ligne de la société référence la fiche, la suppression est REFUSÉE (409) avec le détail
 * (« 3 documents et 1 projet ») et la marche à suivre (désactiver / archiver). Aucune donnée n'est jamais supprimée en cascade.
 *
 * Chaque règle est une requête de comptage. `$1` = société (userId), `$2` = identifiant de la fiche. Le cloisonnement par
 * société est AUSSI garanti par la sécurité au niveau des lignes (RLS) ; le filtre explicite reste là en défense en profondeur.
 */
export type UsageKind = 'client' | 'supplier' | 'product' | 'employee' | 'bankAccount' | 'category';

interface UsageRule {
  /** [singulier, pluriel] pour la phrase d'erreur. */
  label: [string, string];
  /** Requête de comptage ($1 = userId, $2 = id). */
  sql: string;
}

export interface UsageItem {
  label: string;
  count: number;
}

const PARTY = (partyType: 'client' | 'supplier'): UsageRule[] => [
  { label: ['document', 'documents'], sql: `SELECT COUNT(*)::int AS n FROM documents WHERE "userId" = $1 AND "partyType" = '${partyType}' AND "partyId" = $2` },
  { label: ['écriture comptable', 'écritures comptables'], sql: `SELECT COUNT(*)::int AS n FROM journal_lines WHERE "userId" = $1 AND "partyType" = '${partyType}' AND "partyId" = $2` },
  { label: ['interaction CRM', 'interactions CRM'], sql: `SELECT COUNT(*)::int AS n FROM crm_interactions WHERE "userId" = $1 AND "partyType" = '${partyType}' AND "partyId" = $2` },
];

export const USAGE_RULES: Record<UsageKind, UsageRule[]> = {
  client: [
    ...PARTY('client'),
    { label: ['facture (ancien module)', 'factures (ancien module)'], sql: `SELECT COUNT(*)::int AS n FROM invoices WHERE "userId" = $1 AND "clientId" = $2` },
    { label: ['commande', 'commandes'], sql: `SELECT COUNT(*)::int AS n FROM orders WHERE "userId" = $1 AND "clientId" = $2` },
    { label: ['projet', 'projets'], sql: `SELECT COUNT(*)::int AS n FROM projects WHERE "userId" = $1 AND "clientId" = $2` },
    { label: ['rendez-vous', 'rendez-vous'], sql: `SELECT COUNT(*)::int AS n FROM appointments WHERE "userId" = $1 AND "clientId" = $2` },
    { label: ['fiche métier', 'fiches métier'], sql: `SELECT COUNT(*)::int AS n FROM sector_records WHERE "userId" = $1 AND "clientId" = $2` },
  ],
  supplier: [
    ...PARTY('supplier'),
    { label: ['facture (ancien module)', 'factures (ancien module)'], sql: `SELECT COUNT(*)::int AS n FROM invoices WHERE "userId" = $1 AND "supplierId" = $2` },
    { label: ['fiche métier', 'fiches métier'], sql: `SELECT COUNT(*)::int AS n FROM sector_records WHERE "userId" = $1 AND "supplierId" = $2` },
  ],
  product: [
    { label: ['ligne de document', 'lignes de document'], sql: `SELECT COUNT(*)::int AS n FROM document_lines l JOIN documents d ON d.id = l."documentId" WHERE d."userId" = $1 AND l."productId" = $2` },
    { label: ['vente', 'ventes'], sql: `SELECT COUNT(*)::int AS n FROM sales WHERE "userId" = $1 AND "productId" = $2` },
    { label: ['achat', 'achats'], sql: `SELECT COUNT(*)::int AS n FROM purchases WHERE "userId" = $1 AND "productId" = $2` },
    { label: ['commande', 'commandes'], sql: `SELECT COUNT(*)::int AS n FROM orders WHERE "userId" = $1 AND "productId" = $2` },
    { label: ['ordre de fabrication', 'ordres de fabrication'], sql: `SELECT COUNT(*)::int AS n FROM production_orders WHERE "userId" = $1 AND "productId" = $2` },
    { label: ['ligne de fiche métier', 'lignes de fiche métier'], sql: `SELECT COUNT(*)::int AS n FROM sector_record_lines WHERE "userId" = $1 AND "productId" = $2` },
    { label: ['fiche métier', 'fiches métier'], sql: `SELECT COUNT(*)::int AS n FROM sector_records WHERE "userId" = $1 AND "productId" = $2` },
    { label: ['lot', 'lots'], sql: `SELECT COUNT(*)::int AS n FROM stock_lots WHERE "userId" = $1 AND "productId" = $2` },
    { label: ['ligne d’inventaire', 'lignes d’inventaire'], sql: `SELECT COUNT(*)::int AS n FROM stock_count_lines l JOIN stock_counts c ON c.id = l."countId" WHERE c."userId" = $1 AND l."productId" = $2` },
    { label: ['ligne de liste de prix', 'lignes de liste de prix'], sql: `SELECT COUNT(*)::int AS n FROM price_list_items i JOIN price_lists p ON p.id = i."priceListId" WHERE p."userId" = $1 AND i."productId" = $2` },
    // Le stock initial saisi à la création n'est PAS un usage (un produit créé par erreur reste supprimable) ;
    // tout autre mouvement (entrée, sortie, transfert, inventaire…) l'est : c'est l'historique du stock.
    { label: ['mouvement de stock', 'mouvements de stock'], sql: `SELECT COUNT(*)::int AS n FROM stock_movements WHERE "userId" = $1 AND "productId" = $2 AND type <> 'opening'` },
  ],
  employee: [
    { label: ['bulletin de paie', 'bulletins de paie'], sql: `SELECT COUNT(*)::int AS n FROM payslips WHERE "userId" = $1 AND "employeeId" = $2` },
    { label: ['demande de congé', 'demandes de congé'], sql: `SELECT COUNT(*)::int AS n FROM leave_requests WHERE "userId" = $1 AND "employeeId" = $2` },
    { label: ['fiche métier', 'fiches métier'], sql: `SELECT COUNT(*)::int AS n FROM sector_records WHERE "userId" = $1 AND "employeeId" = $2` },
  ],
  bankAccount: [
    { label: ['règlement', 'règlements'], sql: `SELECT COUNT(*)::int AS n FROM payments WHERE "userId" = $1 AND "bankAccountId" = $2` },
    { label: ['ligne de relevé bancaire', 'lignes de relevé bancaire'], sql: `SELECT COUNT(*)::int AS n FROM bank_statement_lines WHERE "userId" = $1 AND "bankAccountId" = $2` },
  ],
  category: [
    { label: ['produit', 'produits'], sql: `SELECT COUNT(*)::int AS n FROM products WHERE "userId" = $1 AND "categoryId" = $2` },
  ],
};

const SUBJECT: Record<UsageKind, { who: string; advice: string }> = {
  client: { who: 'ce client', advice: 'Passez-le au statut « inactif » : il disparaît de vos choix, mais l’historique reste intact.' },
  supplier: { who: 'ce fournisseur', advice: 'Passez-le au statut « inactif » : il disparaît de vos choix, mais l’historique reste intact.' },
  product: { who: 'ce produit', advice: 'Archivez-le : il disparaît des listes, mais l’historique (documents, stock) reste intact.' },
  employee: { who: 'ce salarié', advice: 'Passez-le au statut « inactif » pour conserver ses bulletins de paie et ses congés.' },
  bankAccount: { who: 'ce compte bancaire', advice: 'Les règlements et relevés déjà enregistrés doivent rester rattachés à un compte.' },
  category: { who: 'cette catégorie', advice: 'Déplacez d’abord ces produits dans une autre catégorie.' },
};

/** « 3 documents, 1 projet et 2 commandes ». */
export function describeUsage(items: UsageItem[], rules: UsageRule[]): string {
  const parts = items.map((it) => {
    const rule = rules.find((r) => r.label[0] === it.label || r.label[1] === it.label);
    return `${it.count} ${it.count > 1 ? (rule ? rule.label[1] : it.label) : (rule ? rule.label[0] : it.label)}`;
  });
  if (parts.length <= 1) return parts.join('');
  return `${parts.slice(0, -1).join(', ')} et ${parts[parts.length - 1]}`;
}

/** Ce qui référence encore la fiche (liste vide = suppression possible). Ne modifie rien. */
export async function findUsage(manager: EntityManager, userId: number, kind: UsageKind, id: number): Promise<UsageItem[]> {
  const rules = USAGE_RULES[kind];
  const counts = await Promise.all(rules.map(async (rule) => {
    const rows = await manager.query(rule.sql, [userId, id]);
    return Number(rows?.[0]?.n || 0);
  }));
  const items: UsageItem[] = [];
  rules.forEach((rule, i) => {
    if (counts[i] > 0) items.push({ label: counts[i] > 1 ? rule.label[1] : rule.label[0], count: counts[i] });
  });
  return items;
}

/** 409 « encore utilisé » : message lisible, détail chiffré (`usage`) et code stable (`IN_USE`) pour l'interface. */
export class InUseException extends ConflictException {
  constructor(kind: UsageKind, items: UsageItem[]) {
    const s = SUBJECT[kind];
    super({
      statusCode: 409,
      error: 'Conflict',
      code: 'IN_USE',
      message: `Impossible de supprimer ${s.who} : il est utilisé par ${describeUsage(items, USAGE_RULES[kind])}. ${s.advice}`.replace('il est utilisé', kind === 'category' ? 'elle est utilisée' : 'il est utilisé'),
      usage: items,
    });
  }
}

/** Refuse (409) si la fiche est encore référencée. À appeler AVANT toute suppression, dans la même transaction si possible. */
export async function assertUnused(manager: EntityManager, userId: number, kind: UsageKind, id: number): Promise<void> {
  const items = await findUsage(manager, userId, kind, id);
  if (items.length > 0) throw new InUseException(kind, items);
}
