import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Row-Level Security — lot 2 : documents, comptabilité, stock, caisse, banque, production, plus les tables « filles » sans
 * colonne userId (lignes de document, échéances, lignes d'inventaire, prix de liste), protégées par leur table mère.
 * Même fonction app_tenant_matches que les lots précédents : aucune société définie = tout est permis, donc sans effet tant
 * que RLS_ENABLED=true n'est pas activé. Voir docs/RLS.md.
 *
 * Volontairement exclues (accès entre sociétés ou avant identification) : audit_logs, notifications, support_messages,
 * paiements d'abonnement, refresh_tokens, auth_attempts, transporteurs, users.
 */
const DIRECT = [
  'documents', 'payments', 'number_sequences', 'invoices', 'sales', 'purchases', 'orders',
  'accounts', 'journal_entries', 'journal_lines', 'bank_statement_lines', 'cash_sessions',
  'stock_levels', 'stock_lots', 'stock_movements', 'stock_counts', 'production_orders', 'ia_chats', 'companies',
];
/** table fille → [colonne de liaison, table mère] */
const CHILD: Record<string, [string, string]> = {
  document_lines: ['documentId', 'documents'],
  document_installments: ['documentId', 'documents'],
  stock_count_lines: ['countId', 'stock_counts'],
  price_list_items: ['priceListId', 'price_lists'],
};

export class RowLevelSecurityBatch21796900000000 implements MigrationInterface {
  name = 'RowLevelSecurityBatch21796900000000';

  private async enable(q: QueryRunner, table: string, expr: string) {
    await q.query(`ALTER TABLE "${table}" ENABLE ROW LEVEL SECURITY`);
    await q.query(`ALTER TABLE "${table}" FORCE ROW LEVEL SECURITY`);
    await q.query(`DROP POLICY IF EXISTS "tenant_isolation" ON "${table}"`);
    await q.query(`CREATE POLICY "tenant_isolation" ON "${table}" USING (${expr}) WITH CHECK (${expr})`);
  }

  public async up(q: QueryRunner): Promise<void> {
    for (const t of DIRECT) await this.enable(q, t, 'app_tenant_matches("userId")');
    // La table mère est elle-même filtrée : l'EXISTS ne voit que les lignes de la société courante.
    for (const [t, [col, parent]] of Object.entries(CHILD)) {
      await this.enable(q, t, `EXISTS (SELECT 1 FROM "${parent}" p WHERE p."id" = "${t}"."${col}")`);
    }
  }

  public async down(q: QueryRunner): Promise<void> {
    for (const t of [...DIRECT, ...Object.keys(CHILD)]) {
      await q.query(`DROP POLICY IF EXISTS "tenant_isolation" ON "${t}"`);
      await q.query(`ALTER TABLE "${t}" NO FORCE ROW LEVEL SECURITY`);
      await q.query(`ALTER TABLE "${t}" DISABLE ROW LEVEL SECURITY`);
    }
  }
}
