#!/usr/bin/env node
/**
 * Jeu de données volumineux, MULTI-SOCIÉTÉ, pour mesurer les performances (Phase 7). À lancer sur une base JETABLE, jamais en production.
 *
 *   PERF_DB_URL=postgres://postgres@127.0.0.1:5433/inovexa_perf \
 *   PERF_BIG_USER=<id société « grande »> PERF_SMALL_USER=<id société « moyenne »> node scripts/perf/seed-perf.js
 *
 * Les deux sociétés mesurées sont créées avant (inscription par l'API, voir measure-perf.js --setup) ; le script ajoute leurs données,
 * puis PERF_FILLERS sociétés « bruit » (par défaut 38) : les tables historiques n'ont pas d'index sur le propriétaire, donc le coût
 * d'une liste dépend de la TAILLE DE LA TABLE ENTIÈRE, pas seulement de celle de la société — d'où ce bruit.
 *
 * Volumes de la grande société (facteur 1) : 20 000 clients, 20 000 produits, 150 000 ventes, 40 000 achats, 30 000 commandes,
 * 30 000 factures historiques, 60 000 documents (180 000 lignes), 40 000 règlements, 100 000 écritures (300 000 lignes), 150 000
 * mouvements de stock, 30 000 dépenses, 20 000 expéditions… La société moyenne = 10 % de cela, chaque société « bruit » = 10 %
 * (tables sans index) ou 5 % (tables déjà indexées).
 */
const { Client } = require('pg');

const URL = process.env.PERF_DB_URL;
if (!URL) { console.error('Définissez PERF_DB_URL (base jetable).'); process.exit(1); }
if (/prod/i.test(URL)) { console.error('Refus : l\'URL ressemble à une base de production.'); process.exit(1); }
const BIG = Number(process.env.PERF_BIG_USER);
const SMALL = Number(process.env.PERF_SMALL_USER);
const FILLERS = Number(process.env.PERF_FILLERS ?? 38);
if (!BIG || !SMALL) { console.error('Définissez PERF_BIG_USER et PERF_SMALL_USER (identifiants des deux sociétés mesurées).'); process.exit(1); }

const BASE = {
  categories: 200, clients: 20000, suppliers: 2000, products: 20000, sales: 150000, purchases: 40000, orders: 30000,
  invoices: 30000, employees: 300, expenses: 30000, projects: 500, shipments: 20000,
  documents: 60000, payments: 40000, entries: 100000, movements: 150000,
};
const n = (key, f) => Math.max(1, Math.round(BASE[key] * f));
const AGO = (expr, unit = 'minutes') => `now() - ((${expr})::text || ' ${unit}')::interval`;

async function seedTenant(db, uid, f, label) {
  const t0 = Date.now();
  // $1 (la société) est toujours un entier : on le force pour que les INSERT … SELECT n'en déduisent pas du texte.
  const q = (sql, params = []) => db.query(sql.replace(/\$1(?!\d)/g, '$1::int'), [uid, ...params]);
  const range = async (table, col = 'id') => {
    const r = await db.query(`SELECT min(${col}) AS lo, max(${col}) AS hi FROM ${table} WHERE "userId" = $1`, [uid]);
    return { lo: Number(r.rows[0].lo), hi: Number(r.rows[0].hi) };
  };

  const nCat = n('categories', f), nCli = n('clients', f), nSup = n('suppliers', f), nPro = n('products', f);
  await q(`INSERT INTO categories ("userId", name, description, "createdAt", "updatedAt")
           SELECT $1, 'Catégorie ' || g, 'Catégorie de test', now(), now() FROM generate_series(1, $2::int) g`, [nCat]);
  const cat = await range('categories');
  await q(`INSERT INTO clients ("userId", name, email, phone, address, "totalSpent", status, "createdAt", "updatedAt")
           SELECT $1, 'Client ' || g, 'client' || g || '@perf.test', '2' || lpad((g % 10000000)::text, 7, '0'), 'Rue ' || g || ', Tunis', (g * 13 % 5000),
                  CASE WHEN g % 10 = 0 THEN 'inactive' ELSE 'active' END, ${AGO('g * 9 % 1500000')}, now()
           FROM generate_series(1, $2::int) g`, [nCli]);
  await q(`INSERT INTO suppliers ("userId", name, contact, email, phone, address, "totalPurchases", status, "createdAt", "updatedAt")
           SELECT $1, 'Fournisseur ' || g, 'Contact ' || g, 'fournisseur' || g || '@perf.test', '7' || lpad((g % 10000000)::text, 7, '0'), 'Zone ' || g, (g * 17 % 9000), 'active', ${AGO('g * 11 % 1500000')}, now()
           FROM generate_series(1, $2::int) g`, [nSup]);
  await q(`INSERT INTO products ("userId", "categoryId", name, sku, price, quantity, "minStock", "avgCost", unit, "vatRate", "isStockable", "isActive", "createdAt", "updatedAt")
           SELECT $1, $2::int + (g % $3::int), 'Produit ' || g, 'SKU-' || $1 || '-' || g, round((5 + (g * 37 % 500))::numeric, 3), (g * 13 % 200), 5,
                  round((3 + (g * 17 % 300))::numeric, 3), 'pièce', 19, true, (g % 50 <> 0), ${AGO('g * 7 % 1500000')}, now()
           FROM generate_series(1, $4::int) g`, [cat.lo, nCat, nPro]);
  const cli = await range('clients'), pro = await range('products'), sup = await range('suppliers');

  await q(`INSERT INTO sales ("userId", "productId", "clientName", "productName", quantity, "unitPrice", total, status, "paymentMethod", "createdAt", "updatedAt")
           SELECT $1, $2::int + (g * 7 % $3::int), 'Client ' || (1 + g * 11 % $4::int), 'Produit ' || (1 + g * 7 % $3::int), (1 + g % 5),
                  round((5 + (g * 37 % 500))::numeric, 3), round(((1 + g % 5) * (5 + (g * 37 % 500)))::numeric, 3), 'completed',
                  (ARRAY['cash','card','transfer','check'])[1 + g % 4], ${AGO('g * 7 % 1500000')}, now()
           FROM generate_series(1, $5::int) g`, [pro.lo, nPro, nCli, n('sales', f)]);
  await q(`INSERT INTO purchases ("userId", "productId", "productName", "supplierName", quantity, "unitPrice", total, status, "paymentMethod", "createdAt")
           SELECT $1, $2::int + (g * 5 % $3::int), 'Produit ' || (1 + g * 5 % $3::int), 'Fournisseur ' || (1 + g * 3 % $4::int), (5 + g % 50),
                  round((3 + (g * 17 % 300))::numeric, 3), round(((5 + g % 50) * (3 + (g * 17 % 300)))::numeric, 3), 'completed', 'transfer', ${AGO('g * 13 % 1500000')}
           FROM generate_series(1, $5::int) g`, [pro.lo, nPro, nSup, n('purchases', f)]);
  await q(`INSERT INTO orders ("userId", "clientId", "productId", "clientName", "productName", quantity, "unitPrice", total, status, "createdAt", "updatedAt")
           SELECT $1, $2::int + (g % $3::int), $4::int + (g * 3 % $5::int), 'Client ' || (1 + g % $3::int), 'Produit ' || (1 + g * 3 % $5::int), (1 + g % 4),
                  round((5 + (g * 37 % 500))::numeric, 3), round(((1 + g % 4) * (5 + (g * 37 % 500)))::numeric, 3),
                  (ARRAY['pending','confirmed','shipped','delivered'])[1 + g % 4], ${AGO('g * 17 % 1500000')}, now()
           FROM generate_series(1, $6::int) g`, [cli.lo, nCli, pro.lo, nPro, n('orders', f)]);
  await q(`INSERT INTO invoices ("userId", "operationNumber", reference, type, "clientId", "clientName", items, "subtotalHT", amount, "taxRate", "taxAmount", "dueDate", status, "createdAt", "updatedAt")
           SELECT $1, 'OP-' || g, 'FA-' || g, 'invoice', $2::int + (g % $3::int), 'Client ' || (1 + g % $3::int),
                  '[{"name":"Article","quantity":2,"price":50}]'::json, 100, 119, 19, 19, now() + ((g % 60) || ' days')::interval,
                  (ARRAY['paid','pending','overdue'])[1 + g % 3], ${AGO('g * 19 % 1500000')}, now()
           FROM generate_series(1, $4::int) g`, [cli.lo, nCli, n('invoices', f)]);
  await q(`INSERT INTO employees ("userId", name, email, position, department, salary, "hireDate", status, "createdAt", "updatedAt")
           SELECT $1, 'Employé ' || g, 'employe' || g || '@perf.test', 'Poste ' || (g % 12), 'Service ' || (g % 8), 900 + (g * 7 % 3000), '2020-01-15', 'active', now()::text, now()::text
           FROM generate_series(1, $2::int) g`, [n('employees', f)]);
  await q(`INSERT INTO expenses ("userId", amount, "amountHT", "taxAmount", "taxRate", category, description, date, "paymentMethod", vendor, "createdAt", "updatedAt")
           SELECT $1, round((10 + g * 29 % 900)::numeric * 1.19, 3), (10 + g * 29 % 900), round((10 + g * 29 % 900)::numeric * 0.19, 3), 19,
                  (ARRAY['Loyer','Énergie','Transport','Fournitures','Marketing'])[1 + g % 5], 'Dépense ' || g, ${AGO('g * 23 % 1500000')}, 'transfer', 'Fournisseur ' || (g % 200), now(), now()
           FROM generate_series(1, $2::int) g`, [n('expenses', f)]);
  await q(`INSERT INTO projects ("userId", name, department, budget, cost, status, "createdAt", "updatedAt", code, progress, priority)
           SELECT $1, 'Projet ' || g, 'Service ' || (g % 8), 10000 + g * 3, 5000 + g, (ARRAY['planning','in_progress','completed'])[1 + g % 3], ${AGO('g * 31 % 1500000')}, now(), 'PRJ-' || g, g % 101, 'medium'
           FROM generate_series(1, $2::int) g`, [n('projects', f)]);
  await q(`INSERT INTO shipments ("clientId", "trackingNumber", "clientName", address, amount, status, "createdAt", "updatedAt")
           SELECT $2::int + (g % $3::int), 'TRK-' || $1 || '-' || g, 'Client ' || (1 + g % $3::int), 'Adresse ' || g, 20 + g % 80,
                  (ARRAY['pending','in_transit','delivered'])[1 + g % 3], ${AGO('g * 29 % 1500000')}, now()
           FROM generate_series(1, $4::int) g`, [cli.lo, nCli, n('shipments', f)]);

  // Tables DÉJÀ indexées (bruit réduit pour les sociétés « bruit »).
  const wh = await db.query(`SELECT id FROM warehouses WHERE "userId" = $1 ORDER BY "isDefault" DESC, id LIMIT 1`, [uid]);
  let wid = wh.rows[0]?.id;
  if (!wid) wid = (await db.query(`INSERT INTO warehouses ("userId", name, code, "isDefault", "isActive", "createdAt", "updatedAt") VALUES ($1, 'Dépôt principal', 'MAIN', true, true, now(), now()) RETURNING id`, [uid])).rows[0].id;
  await q(`INSERT INTO stock_levels ("userId", "productId", "warehouseId", quantity, "updatedAt")
           SELECT $1, p.id, $2::int, p.quantity, now() FROM products p WHERE p."userId" = $1
           ON CONFLICT DO NOTHING`, [wid]);
  await q(`INSERT INTO stock_movements ("userId", "productId", "warehouseId", type, reason, quantity, "unitCost", "balanceAfter", "refType", "refId", "createdAt")
           SELECT $1, $2::int + (g * 7 % $3::int), $4::int, CASE WHEN g % 3 = 0 THEN 'in' ELSE 'out' END, CASE WHEN g % 3 = 0 THEN 'purchase' ELSE 'sale' END,
                  CASE WHEN g % 3 = 0 THEN (5 + g % 50) ELSE -(1 + g % 5) END, round((3 + (g * 17 % 300))::numeric, 3), 100, 'document', (g % 60000)::text, ${AGO('g * 7 % 1500000')}
           FROM generate_series(1, $5::int) g`, [pro.lo, nPro, wid, n('movements', f)]);
  await q(`INSERT INTO documents ("userId", type, number, status, "paymentStatus", "partyType", "partyId", "partyName", "issueDate", "dueDate", currency,
                                  "subtotalHT", "totalHT", "totalVat", "totalTTC", "paidAmount", "balanceDue", "netToPay", "affectsStock", "createdAt", "updatedAt")
           SELECT $1, (ARRAY['invoice','invoice','invoice','quote','quote','delivery_note','purchase_invoice','purchase_order'])[1 + g % 8],
                  'N-' || g, 'validated', (ARRAY['paid','unpaid','partial'])[1 + g % 3], 'client', $2::int + (g % $3::int), 'Client ' || (1 + g % $3::int),
                  (now() - ((g * 5 % 1000) || ' days')::interval)::date, (now() - ((g * 5 % 1000) || ' days')::interval + interval '30 days')::date, 'TND',
                  100, 100, 19, 119, CASE g % 3 WHEN 0 THEN 119 WHEN 2 THEN 50 ELSE 0 END, CASE g % 3 WHEN 0 THEN 0 WHEN 2 THEN 69 ELSE 119 END, 119, false,
                  ${AGO('g * 5 % 1000', 'days')}, now()
           FROM generate_series(1, $4::int) g`, [cli.lo, nCli, n('documents', f)]);
  const doc = await range('documents');
  await q(`INSERT INTO document_lines ("documentId", "position", "productId", description, quantity, "unitPriceHT", "vatRate", "netHT", "vatAmount", "totalTTC", "unitCost")
           SELECT $2::int + ((g - 1) / 3), 1 + (g - 1) % 3, $3::int + (g * 7 % $4::int), 'Ligne ' || g, 1 + g % 3, 33.333, 19, 33.333, 6.333, 39.666, 20
           FROM generate_series(1, $5::int) g WHERE $1 > 0`, [doc.lo, pro.lo, nPro, n('documents', f) * 3]);
  await q(`INSERT INTO payments ("userId", "documentId", number, "partyType", amount, method, date, "createdAt")
           SELECT $1, $2::int + (g * 3 % $3::int), 'RG-' || g, 'client', 50 + g % 70, (ARRAY['cash','card','transfer','check'])[1 + g % 4], (now() - ((g * 3 % 1000) || ' days')::interval)::date, now()
           FROM generate_series(1, $4::int) g`, [doc.lo, n('documents', f), n('payments', f)]);
  await q(`INSERT INTO journal_entries ("userId", journal, number, date, label, "refType", "refId", "totalDebit", "totalCredit", "createdAt")
           SELECT $1, 'VT', 'VT-' || g, (now() - ((g * 3 % 1000) || ' days')::interval)::date, 'Facture ' || g, 'document', $2::int + (g % $3::int), 119, 119, now()
           FROM generate_series(1, $4::int) g`, [doc.lo, n('documents', f), n('entries', f)]);
  const ent = await range('journal_entries');
  await q(`INSERT INTO journal_lines ("entryId", "userId", "accountCode", label, debit, credit)
           SELECT $2::int + ((g - 1) / 3), $1, (ARRAY['411','701','4367'])[1 + (g - 1) % 3], 'Ligne ' || g,
                  CASE WHEN (g - 1) % 3 = 0 THEN 119 ELSE 0 END, CASE (g - 1) % 3 WHEN 1 THEN 100 WHEN 2 THEN 19 ELSE 0 END
           FROM generate_series(1, $3::int) g`, [ent.lo, n('entries', f) * 3]);
  console.log(`  ${label} (société ${uid}) : ${Math.round((Date.now() - t0) / 1000)} s`);
}

(async () => {
  const db = new Client({ connectionString: URL });
  await db.connect();
  const t0 = Date.now();
  // Les tables sont remplies en super-utilisateur : la sécurité par lignes ne s'applique pas.
  await db.query(`SET app.user_id = '*'`);
  for (const uid of [BIG, SMALL]) {
    const r = await db.query('SELECT count(*)::int AS n FROM sales WHERE "userId" = $1', [uid]);
    if (r.rows[0].n > 0) { console.error(`La société ${uid} a déjà des ventes : la base est déjà remplie (recréez-la).`); process.exit(1); }
  }
  await seedTenant(db, BIG, 1, 'grande société');
  await seedTenant(db, SMALL, 0.1, 'société moyenne');
  const max = Number((await db.query('SELECT coalesce(max(id), 0) AS m FROM users')).rows[0].m);
  for (let i = 1; i <= FILLERS; i++) {
    const u = await db.query(
      `INSERT INTO users (email, password, name, "companyName", role, "isActive", "createdAt", "updatedAt") VALUES ($1, 'x', $2, $3, 'owner', true, now(), now()) RETURNING id`,
      [`bruit${max + i}@perf.test`, `Société bruit ${i}`, `Bruit ${i}`]);
    await seedTenant(db, u.rows[0].id, 0.1, `bruit ${i}/${FILLERS}`);
  }
  await db.query('ANALYZE');
  const sizes = await db.query(`SELECT relname, n_live_tup::bigint AS rows FROM pg_stat_user_tables WHERE n_live_tup > 10000 ORDER BY n_live_tup DESC`);
  console.log(`\nTerminé en ${Math.round((Date.now() - t0) / 1000)} s. Tables les plus grandes :`);
  for (const r of (await db.query(`SELECT c.relname, c.reltuples::bigint AS rows, pg_size_pretty(pg_total_relation_size(c.oid)) AS size FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace WHERE n.nspname = 'public' AND c.relkind = 'r' AND c.reltuples > 10000 ORDER BY c.reltuples DESC`)).rows) console.log(`  ${r.relname.padEnd(18)} ${String(r.rows).padStart(9)} lignes  ${r.size}`);
  await db.end();
})().catch((e) => { console.error(e); process.exit(1); });
