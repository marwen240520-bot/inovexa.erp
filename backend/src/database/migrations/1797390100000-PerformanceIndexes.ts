import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Index de performance (phase 7).
 *
 * Les tables historiques (ventes, achats, commandes, factures, produits, clients, fournisseurs, employés, dépenses, projets,
 * catégories, objectifs) n'avaient QUE leur clé primaire : chaque liste, chaque total et chaque contrôle « cet élément est-il
 * utilisé ? » lisait la table ENTIÈRE, toutes sociétés confondues. Le coût d'une page dépendait donc du nombre de clients de
 * la plateforme, pas de la taille de la société qui la demande. Mesures avant / après : docs/PERFORMANCE.md.
 *
 * Tous les index commencent par « userId » (le critère de chaque requête, et de la sécurité par lignes) :
 *   • (userId, createdAt, id) : liste triée du plus récent au plus ancien, page de 50, total, période, statistiques ;
 *   • (userId, clé étrangère) : contrôles de suppression et historique d'un produit / d'un client ;
 *   • index PARTIELS pour la session de caisse et le tiers d'une écriture (colonne vide dans la grande majorité des lignes).
 *
 * Additif et idempotent : « IF NOT EXISTS », aucune donnée lue ni modifiée. Sur une très grosse table en production, la
 * création verrouille l'écriture le temps de la construction ; pour l'éviter, créez d'abord chaque index à la main avec
 * « CREATE INDEX CONCURRENTLY IF NOT EXISTS … » (même nom, mêmes colonnes) : cette migration le constatera et passera.
 */
const INDEXES: Array<[name: string, table: string, columns: string, where?: string]> = [
  ['IDX_sales_user_date', 'sales', '"userId", "createdAt", "id"'],
  ['IDX_sales_user_product', 'sales', '"userId", "productId"'],
  ['IDX_sales_pos_session', 'sales', '"userId", "posSessionId"', '"posSessionId" IS NOT NULL'],
  ['IDX_purchases_user_date', 'purchases', '"userId", "createdAt", "id"'],
  ['IDX_purchases_user_product', 'purchases', '"userId", "productId"'],
  ['IDX_purchases_pos_session', 'purchases', '"userId", "posSessionId"', '"posSessionId" IS NOT NULL'],
  ['IDX_orders_user_date', 'orders', '"userId", "createdAt", "id"'],
  ['IDX_orders_user_client', 'orders', '"userId", "clientId"'],
  ['IDX_orders_user_product', 'orders', '"userId", "productId"'],
  ['IDX_invoices_user_date', 'invoices', '"userId", "createdAt", "id"'],
  ['IDX_invoices_user_client', 'invoices', '"userId", "clientId"'],
  ['IDX_products_user_date', 'products', '"userId", "createdAt", "id"'],
  ['IDX_products_user_category', 'products', '"userId", "categoryId"'],
  ['IDX_clients_user_date', 'clients', '"userId", "createdAt", "id"'],
  ['IDX_suppliers_user_date', 'suppliers', '"userId", "createdAt", "id"'],
  ['IDX_employees_user_date', 'employees', '"userId", "createdAt", "id"'],
  ['IDX_expenses_user_date', 'expenses', '"userId", "date", "id"'],
  ['IDX_projects_user_date', 'projects', '"userId", "createdAt", "id"'],
  ['IDX_categories_user', 'categories', '"userId"'],
  ['IDX_objectives_user_end', 'objectives', '"userId", "endDate", "id"'],
  ['IDX_journal_lines_party', 'journal_lines', '"userId", "partyType", "partyId"', '"partyId" IS NOT NULL'],
];

export class PerformanceIndexes1797390100000 implements MigrationInterface {
  name = 'PerformanceIndexes1797390100000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    for (const [name, table, columns, where] of INDEXES) {
      await queryRunner.query(`CREATE INDEX IF NOT EXISTS "${name}" ON "${table}" (${columns})${where ? ` WHERE ${where}` : ''}`);
    }
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    for (const [name] of [...INDEXES].reverse()) await queryRunner.query(`DROP INDEX IF EXISTS "${name}"`);
  }
}
