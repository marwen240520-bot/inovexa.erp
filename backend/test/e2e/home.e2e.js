// Accueil unique (GET /home/overview, GET /home/charts, GET /home/activity) sur une VRAIE base : schéma créé par les migrations, RLS actif avec E2E_RLS=1.
//  1. les 79 indicateurs s'exécutent sur le vrai schéma (une colonne fausse = un indicateur vide) et donnent les bonnes valeurs ;
//  2. isolation entre sociétés ; 3. modules fermés = indicateurs absents ; 4. droits des membres d'équipe ; 5. plateforme ; 6. activité par période ;
//  7. les 25 graphiques (un visuel par module ouvert) : mêmes règles que les indicateurs (modules, droits, isolation) et, sur la société D
//     au jeu de données riche, chaque règle de calcul : fenêtres de dates, annulés, « Autres », ordre, plafonds, jointures dans la société.
// Les dates des lignes sont placées par SQL (mi-mois courant et mi-mois précédent) : les valeurs attendues ne dépendent pas du jour du test.
const { Client } = require('pg');
const bcrypt = require('bcrypt');

const BASE = process.env.BASE || 'http://127.0.0.1:4101';
let passes = 0, failures = 0;
function check(name, cond, extra) {
  if (cond) { passes++; console.log('  ok  ', name); }
  else { failures++; console.log('  FAIL', name, extra !== undefined ? JSON.stringify(extra).slice(0, 700) : ''); }
}
async function call(method, path, opts = {}) {
  const res = await fetch(BASE + path, { method, headers: { 'Content-Type': 'application/json', ...(opts.token ? { Authorization: `Bearer ${opts.token}` } : {}) }, body: opts.body !== undefined ? JSON.stringify(opts.body) : undefined });
  const text = await res.text();
  let body; try { body = JSON.parse(text); } catch { body = text; }
  return { status: res.status, body };
}
const PASSWORD = 'Essai#2026ok';
const near = (a, b) => typeof a === 'number' && Math.abs(a - b) < 0.011;
const EVERY = ['products', 'categories', 'stock', 'sales', 'purchases', 'pos', 'orders', 'clients', 'suppliers', 'invoices', 'hr', 'finance', 'logistics', 'appointments', 'projects', 'ai', 'reports', 'analytics', 'objectives'];

(async () => {
  const db = new Client({ connectionString: process.env.SUPER_DATABASE_URL || process.env.DATABASE_URL });
  await db.connect();
  const q = (sql, params) => db.query(sql, params);

  const signUp = async (email, companyName, sector = 'commerce') => {
    const r = await call('POST', '/auth/register', { body: { name: 'Sami Trabelsi', companyName, email, phone: '22 535 181', password: PASSWORD, sector, acceptTerms: true } });
    if (r.status !== 201) throw new Error(`inscription ${email} : ${r.status} ${JSON.stringify(r.body)}`);
    return { token: r.body.access_token, id: r.body.user.id };
  };
  const member = async (A, email, role) => {
    const m = await call('POST', '/team/members', { token: A.token, body: { email, name: `Membre ${role}`, role, password: 'Membre#2026' } });
    if (m.status !== 201) throw new Error(`membre ${email} : ${m.status} ${JSON.stringify(m.body)}`);
    const l = await call('POST', '/auth/login', { body: { email, password: 'Membre#2026' } });
    return { token: l.body.access_token, id: m.body.id };
  };
  const overview = async (token) => {
    const r = await call('GET', '/home/overview', { token });
    return { r, list: r.body?.kpis || [], by: Object.fromEntries((r.body?.kpis || []).map((k) => [k.id, k])) };
  };
  const setModules = (token, modules) => call('PUT', '/account/modules', { token, body: { modules } });

  // Dates : mi-mois courant et mi-mois précédent (jamais à cheval sur une frontière), dans le fuseau de la base.
  const curMid = `(date_trunc('month', now()) + interval '14 days 12 hours')`;
  const prevMid = `(date_trunc('month', now()) - interval '1 month' + interval '14 days 12 hours')`;
  const curDay = `(date_trunc('month', now())::date + 14)`;

  const A = await signUp('home-a@test.tn', 'Société A');
  const B = await signUp('home-b@test.tn', 'Société B', 'restaurant');
  const C = await signUp('home-c@test.tn', 'Société C');
  let r = await setModules(A.token, EVERY);
  check('A ouvre les 19 modules', r.status === 200 && r.body.modules.every((m) => m.enabled), r.status);
  await setModules(B.token, EVERY);

  // ═════════════ Jeu de données de A ═════════════
  const mkP = async (body) => (await call('POST', '/products', { token: A.token, body })).body;
  const pOut = await mkP({ name: 'Article en rupture', sku: 'H-OUT', price: 10, quantity: 0, minStock: 5 });
  const pLow = await mkP({ name: 'Article bas', sku: 'H-LOW', price: 10, quantity: 3, minStock: 5 });
  const pOk = await mkP({ name: 'Article normal', sku: 'H-OK', price: 10, quantity: 50, minStock: 5 });
  await mkP({ name: 'Prestation', sku: 'H-SRV', price: 50, quantity: 0, isStockable: false });
  await q(`UPDATE products SET "avgCost" = 4 WHERE id = $1`, [pOk.id]);
  for (const status of ['pending', 'pending', 'delivered']) {
    r = await call('POST', '/orders', { token: A.token, body: { clientName: 'Client X', productName: 'Article normal', quantity: 1, unitPrice: 10, status } });
    if (r.status !== 201) throw new Error(`commande : ${r.status} ${JSON.stringify(r.body)}`);
  }
  const clients = [];
  for (let i = 1; i <= 5; i++) clients.push((await call('POST', '/clients', { token: A.token, body: { name: `Client ${i}`, email: `home-c${i}@client.tn`, phone: '22000000' } })).body);
  for (const c of clients.slice(3)) await q(`UPDATE clients SET "createdAt" = ${prevMid} WHERE id = $1`, [c.id]);
  await call('POST', '/suppliers', { token: A.token, body: { name: 'Fournisseur 1', email: 'home-f1@test.tn', phone: '71000000' } });
  await q(`INSERT INTO price_lists ("userId", name) VALUES ($1, 'Revendeurs')`, [A.id]);

  const sess = (await q(`INSERT INTO cash_sessions ("userId", "openedAt") VALUES ($1, now()) RETURNING id`, [A.id])).rows[0];
  const sale = (total, status, at, product, client, extra = {}) => q(
    `INSERT INTO sales ("userId","productId","productName","clientName",quantity,"unitPrice",total,status,"createdAt","posSessionId") VALUES ($1,$2,$3,$4,1,$5,$5,$6,${at},$7)`,
    [A.id, product.id, product.name, client, total, status, extra.pos ?? null]);
  await sale(300, 'paid', curMid, pOk, 'Client X');
  await sale(200, 'pending', curMid, pLow, 'Client Y');
  await sale(555, 'cancelled', curMid, pOk, 'Client Z');
  await sale(40, 'completed', 'now()', pOk, 'Client X', { pos: sess.id });
  await sale(1500, 'completed', prevMid, pOk, 'Client X');
  const purchase = (total, status, at) => q(`INSERT INTO purchases ("userId","productId",quantity,"unitPrice",total,status,"createdAt") VALUES ($1,$2,1,$3,$3,$4,${at})`, [A.id, pOk.id, total, status]);
  await purchase(100, 'received', curMid); await purchase(300, 'received', prevMid); await purchase(888, 'cancelled', curMid);

  const doc = async (type, over) => (await q(
    `INSERT INTO documents ("userId", type, "partyType", "partyName", "partyId", "issueDate", "dueDate", status, "paymentStatus", "totalHT", "totalVat", "totalTTC", "balanceDue", "lockedAt")
     VALUES ($1,$2,$3,$4,$5,${over.issue ?? curDay},${over.due ?? 'NULL'},$6,$7,$8,$9,$10,$11,${over.locked === false ? 'NULL' : 'now()'}) RETURNING id`,
    [A.id, type, over.party ?? 'client', over.name ?? 'Client X', over.partyId ?? null, over.status ?? 'validated', over.pay ?? 'none', over.ht ?? 0, over.vat ?? 0, over.ttc ?? 0, over.balance ?? 0])).rows[0].id;
  const inv1 = await doc('invoice', { partyId: clients[0].id, due: `(current_date - 5)`, pay: 'unpaid', ht: 100, vat: 19, ttc: 119, balance: 119 });
  const inv2 = await doc('invoice', { partyId: clients[1].id, pay: 'paid', ht: 200, vat: 38, ttc: 238, balance: 0 });
  await doc('invoice', { status: 'cancelled', pay: 'unpaid', ht: 420, vat: 80, ttc: 500, balance: 500 });
  await doc('quote', { status: 'sent', locked: false });
  await doc('delivery_note', { status: 'validated' });
  await doc('credit_note', { ht: 42, vat: 8, ttc: 50 });
  const sinv = await doc('supplier_invoice', { party: 'supplier', name: 'Fournisseur 1', pay: 'unpaid', ht: 200, vat: 38, ttc: 238, balance: 238 });
  await doc('purchase_order', { party: 'supplier', name: 'Fournisseur 1', status: 'sent', locked: false });
  await doc('goods_receipt', { party: 'supplier', name: 'Fournisseur 1', status: 'received' });
  await doc('supplier_credit_note', { party: 'supplier', name: 'Fournisseur 1', ht: 25, vat: 5, ttc: 30 });
  await q(`INSERT INTO payments ("userId","documentId","partyType",amount,method,date) VALUES ($1,$2,'client',238,'cash',${curDay}), ($1,$3,'supplier',100,'bank',${curDay})`, [A.id, inv2, sinv]);
  await q(`INSERT INTO expenses ("userId",amount,"amountHT","taxAmount","taxRate",category,date) VALUES ($1,119,100,19,19,'fournitures',${curMid}), ($1,80,80,0,0,'fournitures',${prevMid})`, [A.id]);
  const bank = (await q(`INSERT INTO bank_accounts ("userId", name, type, balance) VALUES ($1,'Banque','checking',1000) RETURNING id`, [A.id])).rows[0];
  await q(`INSERT INTO budgets ("userId", category, amount, year) VALUES ($1,'revenue',5000,EXTRACT(YEAR FROM now())::int)`, [A.id]);
  await q(`INSERT INTO bank_statement_lines ("userId","bankAccountId",date,label,amount,status) VALUES ($1,$2,current_date,'Virement 1',100,'unmatched'), ($1,$2,current_date,'Virement 2',-40,'unmatched'), ($1,$2,current_date,'Virement 3',60,'matched')`, [A.id, bank.id]);

  const emp = async (name, department, salary, status) => (await q(`INSERT INTO employees ("userId", name, email, department, salary, status) VALUES ($1,$2,$3,$4,$5,$6) RETURNING id`, [A.id, name, `${name.toLowerCase().replace(/ /g, '')}@home.tn`, department, salary, status])).rows[0].id;
  const e1 = await emp('Employe Un', 'Ventes', 1200, 'active');
  await emp('Employe Deux', 'Achats', 0, 'active');
  await emp('Employe Trois', 'Compta', 900, 'terminated');
  await q(`INSERT INTO leave_requests ("userId","employeeId",kind,"startDate","endDate",days) VALUES ($1,$2,'annual',current_date + 10,current_date + 11,2)`, [A.id, e1]);
  await q(`INSERT INTO payslips ("userId","employeeId",year,month,"grossSalary","netSalary","employerCost") VALUES ($1,$2,EXTRACT(YEAR FROM now())::int,EXTRACT(MONTH FROM now())::int,1200,1000,1500)`, [A.id, e1]);

  // Le dépôt par défaut est créé avec les premiers produits (mouvements d'ouverture : 2, pour les articles en stock).
  const wh = (await q(`SELECT id FROM warehouses WHERE "userId" = $1 ORDER BY id LIMIT 1`, [A.id])).rows[0];
  await q(`INSERT INTO stock_movements ("userId","productId","warehouseId",type,reason,quantity) VALUES ($1,$2,$3,'out','sale',-4), ($1,$2,$3,'in','purchase',10)`, [A.id, pOk.id, wh.id]);
  await q(`INSERT INTO stock_lots ("userId","productId","warehouseId","lotNumber",quantity,"expiryDate") VALUES ($1,$2,$3,'L-1',5,current_date + 10), ($1,$2,$3,'L-2',5,current_date + 200)`, [A.id, pOk.id, wh.id]);
  await q(`INSERT INTO stock_counts ("userId","warehouseId",status) VALUES ($1,$2,'counting'), ($1,$2,'validated')`, [A.id, wh.id]);
  await q(`INSERT INTO shipments ("clientId","trackingNumber","clientName",address,status) VALUES ($1,'T1','Client X','Tunis','in_transit'), ($1,'T2','Client X','Tunis','pending'), ($1,'T3','Client X','Tunis','delivered')`, [A.id]);
  await q(`INSERT INTO transporteurs ("clientId", name, email) VALUES ($1,'Livreur','livreur-home@test.tn')`, [A.id]);
  await q(`INSERT INTO appointments ("userId", title, "startAt", "endAt") VALUES ($1,'RDV aujourd’hui',now(),now() + interval '30 minutes'), ($1,'RDV dans 3 jours',now() + interval '3 days',now() + interval '3 days 30 minutes')`, [A.id]);
  const pr = (await q(`INSERT INTO projects ("userId", name) VALUES ($1,'Projet actif') RETURNING id`, [A.id])).rows[0];
  await q(`INSERT INTO projects ("userId", name, status) VALUES ($1,'Projet fini','done')`, [A.id]);
  await q(`INSERT INTO project_tasks ("userId","projectId",title,status) VALUES ($1,$2,'T1','todo'), ($1,$2,'T2','todo'), ($1,$2,'T3','done')`, [A.id, pr.id]);
  await q(`INSERT INTO objectives ("userId", title, metric, "startDate", "endDate", "targetValue", "currentValue") VALUES ($1,'CA','revenue',current_date - 10,current_date + 20,100,40)`, [A.id]);
  await q(`INSERT INTO saved_reports ("userId", name, type) VALUES ($1,'Rapport 1','sales'), ($1,'Rapport 2','stock')`, [A.id]);

  // Comptabilité : deux écritures équilibrées, produits 700 (crédit 100) et charges 607 (débit 40) → résultat 60.
  await q(`INSERT INTO accounts ("userId", code, name, type) VALUES ($1,'700','Ventes','income'), ($1,'607','Achats','expense'), ($1,'411','Clients','asset')`, [A.id]);
  const je1 = (await q(`INSERT INTO journal_entries ("userId", journal, number, date, label, "totalDebit", "totalCredit") VALUES ($1,'VT','VT-1',${curDay},'Vente',100,100) RETURNING id`, [A.id])).rows[0].id;
  const je2 = (await q(`INSERT INTO journal_entries ("userId", journal, number, date, label, "totalDebit", "totalCredit") VALUES ($1,'AC','AC-1',${curDay},'Achat',40,40) RETURNING id`, [A.id])).rows[0].id;
  await q(`INSERT INTO journal_lines ("entryId","userId","accountCode",debit,credit) VALUES ($1,$3,'411',100,0), ($1,$3,'700',0,100), ($2,$3,'607',40,0), ($2,$3,'411',0,40)`, [je1, je2, A.id]);

  // Assistant : conversation personnelle (2 questions du propriétaire + 1 ancienne sans auteur ; une question d'un autre membre ne compte pas).
  await q(`INSERT INTO ia_chats ("userId","actorId",role,content) VALUES ($1,$1,'user','Q1'), ($1,$1,'user','Q2'), ($1,$1,'assistant','R1')`, [A.id]);
  await q(`INSERT INTO ia_chats ("userId","actorId",role,content,"createdAt") VALUES ($1,NULL,'user','Ancienne question', now() - interval '2 days')`, [A.id]);

  // ═════════════ 1. Les 79 indicateurs sur le vrai schéma ═════════════
  console.log('\n— Indicateurs : tous les modules ouverts, chaque requête sur le vrai schéma —');
  const anon = await call('GET', '/home/overview');
  check('sans jeton : 401', anon.status === 401, anon);
  const a = await overview(A.token);
  check('GET /home/overview : 200 avec l’heure de calcul', a.r.status === 200 && typeof a.r.body.generatedAt === 'string', a.r);
  check('79 indicateurs pour la société qui a ouvert les 19 modules', a.list.length === 79, a.list.length);
  const empty = a.list.filter((k) => k.value === null).map((k) => k.id);
  check('AUCUN indicateur vide : toutes les requêtes s’exécutent sur le vrai schéma', empty.length === 0, empty);
  check('chaque indicateur porte son module, son entrée de menu, une page du tableau de bord et un libellé fr/en/es', a.list.every((k) => k.module && k.entry && k.href.startsWith('/dashboard/') && k.label.fr && k.label.en && k.label.es && ['number', 'money', 'percent'].includes(k.format)), a.list.filter((k) => !(k.module && k.entry && k.href && k.label?.fr)).map((k) => k.id));
  check('aucune adresse de page ne se répète pour deux indicateurs du même module sans raison : au moins 60 pages distinctes', new Set(a.list.map((k) => k.href)).size >= 60, new Set(a.list.map((k) => k.href)).size);

  const v = (id) => a.by[id]?.value;
  const p = (id) => a.by[id]?.previous;
  const expectValues = (pairs) => pairs.filter(([id, want]) => !near(v(id), want)).map(([id, want]) => `${id}: ${v(id)} ≠ ${want}`);
  console.log('\n— Valeurs : ventes, achats, commandes, clients —');
  check('chiffre d’affaires du mois = 540 (ventes annulées ignorées), mois précédent 1500', near(v('revenue_month'), 540) && near(p('revenue_month'), 1500), [v('revenue_month'), p('revenue_month')]);
  check('ventes du mois = 3 (une annulée ignorée), précédent 1', near(v('sales_month'), 3) && near(p('sales_month'), 1), [v('sales_month'), p('sales_month')]);
  check('achats du mois = 100 (achat annulé ignoré), précédent 300', near(v('purchases_month'), 100) && near(p('purchases_month'), 300), [v('purchases_month'), p('purchases_month')]);
  check('caisse : 40 encaissés aujourd’hui, 1 session ouverte', near(v('pos_today'), 40) && near(v('pos_sessions_open'), 1), [v('pos_today'), v('pos_sessions_open')]);
  check('commandes : 2 en attente, 30 de montant ce mois, 3 sur 30 jours', near(v('orders_pending'), 2) && near(v('orders_month'), 30) && near(v('orders_30d'), 3), [v('orders_pending'), v('orders_month'), v('orders_30d')]);
  check('clients : 5, dont 3 nouveaux ce mois (2 le mois précédent) ; 1 liste de prix ; 1 fournisseur', near(v('clients'), 5) && near(v('clients_new_month'), 3) && near(p('clients_new_month'), 2) && near(v('price_lists'), 1) && near(v('suppliers'), 1), [v('clients'), v('clients_new_month'), p('clients_new_month')]);
  console.log('\n— Valeurs : produits et stock —');
  check('produits : 4 ; 2 à réapprovisionner ; 1 en rupture ; 2 sous le seuil', near(v('products'), 4) && near(v('reorder_suggestions'), 2) && near(v('stock_out'), 1) && near(v('stock_alerts'), 2), [v('products'), v('reorder_suggestions'), v('stock_out'), v('stock_alerts')]);
  check('stock : 53 unités, valeur 200 (coût moyen), valeur de vente 530', near(v('stock_items'), 53) && near(v('stock_value'), 200) && near(v('br_stock_sale_value'), 530), [v('stock_items'), v('stock_value'), v('br_stock_sale_value')]);
  check('stock : 1 dépôt, 4 mouvements (2 d’ouverture + 2), 4 unités sorties, 1 lot qui périme, 1 inventaire en cours', expectValues([['warehouses', 1], ['stock_movements_30d', 4], ['stock_out_30d', 4], ['lots_expiring', 1], ['stock_counts_open', 1]]).length === 0, expectValues([['warehouses', 1], ['stock_movements_30d', 4], ['stock_out_30d', 4], ['lots_expiring', 1], ['stock_counts_open', 1]]));
  console.log('\n— Valeurs : factures, devis et règlements (une pièce annulée ne compte jamais) —');
  check('facturé ce mois = 357 TTC (la facture annulée de 500 est ignorée)', near(v('invoiced_month'), 357), v('invoiced_month'));
  check('devis 1, bons de livraison 1, avoirs 50, factures fournisseurs à payer 1, bons de commande 1, réceptions 1, avoirs fournisseurs 30',
    expectValues([['quotes_open', 1], ['delivery_notes_open', 1], ['credit_notes_month', 50], ['supplier_invoices_open', 1], ['purchase_orders_open', 1], ['goods_receipts_month', 1], ['supplier_credit_notes_month', 30]]).length === 0,
    expectValues([['quotes_open', 1], ['delivery_notes_open', 1], ['credit_notes_month', 50], ['supplier_invoices_open', 1], ['purchase_orders_open', 1], ['goods_receipts_month', 1], ['supplier_credit_notes_month', 30]]));
  check('règlements du mois = 338 ; créances 119 (annulée et soldée ignorées) ; dettes 238 ; 1 client à relancer ; 1 facture impayée', expectValues([['payments_month', 338], ['receivables', 119], ['payables', 238], ['clients_followups', 1], ['invoices_unpaid', 1]]).length === 0, expectValues([['payments_month', 338], ['receivables', 119], ['payables', 238], ['clients_followups', 1], ['invoices_unpaid', 1]]));
  console.log('\n— Valeurs : finance et comptabilité —');
  check('finance : trésorerie 1000, résultat 321 (précédent 1120), flux 19, dépenses 119 (précédent 80), budget 5000, situation nette 1081',
    expectValues([['cash_balance', 1000], ['result_month', 321], ['cashflow_month', 19], ['expenses_month', 119], ['budget_year', 5000], ['equity_estimate', 1081]]).length === 0 && near(p('result_month'), 1120) && near(p('expenses_month'), 80),
    expectValues([['cash_balance', 1000], ['result_month', 321], ['cashflow_month', 19], ['expenses_month', 119], ['budget_year', 5000], ['equity_estimate', 1081]]));
  check('comptabilité : 2 écritures, écart débit/crédit nul, résultat 60, TVA nette 16, 2 lignes bancaires à rapprocher', expectValues([['journal_entries_month', 2], ['ledger_gap', 0], ['accounting_result_year', 60], ['vat_month', 16], ['bank_unmatched', 2]]).length === 0, expectValues([['journal_entries_month', 2], ['ledger_gap', 0], ['accounting_result_year', 60], ['vat_month', 16], ['bank_unmatched', 2]]));
  console.log('\n— Valeurs : RH, logistique, agenda, projets, rapports, analytique, assistant —');
  check('RH : 2 employés actifs, 1 congé à valider, coût employeur 1500, 1 salaire à renseigner', expectValues([['employees', 2], ['leaves_pending', 1], ['payroll_month', 1500], ['payroll_missing', 1]]).length === 0, expectValues([['employees', 2], ['leaves_pending', 1], ['payroll_month', 1500], ['payroll_missing', 1]]));
  check('logistique : 2 livraisons en cours, 1 transporteur, 1 livrée sur 30 jours', expectValues([['shipments_active', 2], ['carriers', 1], ['shipments_delivered_30d', 1]]).length === 0, expectValues([['shipments_active', 2], ['carriers', 1], ['shipments_delivered_30d', 1]]));
  check('agenda, projets, objectifs : 1 rendez-vous aujourd’hui, 2 sur 7 jours, 1 projet actif, 2 tâches ouvertes, 1 objectif à 40 %', expectValues([['appointments_today', 1], ['appointments_week', 2], ['projects_active', 1], ['tasks_open', 2], ['objectives_active', 1], ['objectives_progress', 40]]).length === 0, expectValues([['appointments_today', 1], ['appointments_week', 2], ['projects_active', 1], ['tasks_open', 2], ['objectives_active', 1], ['objectives_progress', 40]]));
  check('rapports : 2 générés ce mois, 2 sauvegardés ; marge brute du mois 532 (précédent 1496)', expectValues([['reports_month', 2], ['reports_saved', 2], ['br_margin_month', 532]]).length === 0 && near(p('br_margin_month'), 1496), expectValues([['reports_month', 2], ['reports_saved', 2], ['br_margin_month', 532]]));
  check('analytique : croissance −64 %, encaissement 50 %, 2 départements, livraison 33 %, 500 de CA moyen sur 3 mois, 0 produit dormant, 3 actions recommandées',
    expectValues([['revenue_growth', -64], ['paid_rate_12m', 50], ['departments', 2], ['delivery_rate_30d', 33], ['ai_revenue_avg_3m', 500], ['ai_dormant_products', 0], ['ai_actions', 3]]).length === 0,
    expectValues([['revenue_growth', -64], ['paid_rate_12m', 50], ['departments', 2], ['delivery_rate_30d', 33], ['ai_revenue_avg_3m', 500], ['ai_dormant_products', 0], ['ai_actions', 3]]));
  check('analytique sur 30 jours : panier moyen, produits vendus, clients actifs présents et positifs', v('avg_basket_30d') > 0 && v('products_sold_30d') >= 1 && v('active_clients_30d') >= 1 && v('br_sales_30d') >= 540, [v('avg_basket_30d'), v('products_sold_30d'), v('active_clients_30d'), v('br_sales_30d')]);
  check('assistant : 3 questions (les siennes et les anciennes sans auteur), l’assistant lui-même n’est pas compté', near(v('ai_questions_total'), 3) && near(v('ai_questions_30d'), 3), [v('ai_questions_total'), v('ai_questions_30d')]);
  check('couleurs : alerte à zéro = verte, rien d’inquiétant ; alerte non nulle = orange/rouge ; résultat négatif = rouge', a.by.ledger_gap.tone === 'good' && a.by.lots_expiring.tone === 'bad' && a.by.stock_alerts.tone === 'warn' && a.by.revenue_month.tone === 'good', ['ledger_gap', 'lots_expiring', 'stock_alerts', 'revenue_month'].map((k) => [k, a.by[k].tone]));
  check('les indicateurs de la paie sont marqués (l’écran les masque hors Tunisie)', a.list.filter((k) => k.feature === 'payroll').map((k) => k.id).sort().join() === 'payroll_missing,payroll_month', a.list.filter((k) => k.feature).map((k) => k.id));

  // ═════════════ 2. Isolation entre sociétés ═════════════
  console.log('\n— Isolation : une société ne voit que ses chiffres (RLS) —');
  await call('POST', '/clients', { token: B.token, body: { name: 'Client de B', email: 'b@client.tn', phone: '22000002' } });
  await q(`INSERT INTO sales ("userId","productId",quantity,"unitPrice",total,status,"createdAt") VALUES ($1,$2,1,400,400,'completed',${curMid})`, [B.id, pOk.id]);
  await q(`INSERT INTO documents ("userId", type, "partyType", "partyName", "issueDate", status, "paymentStatus", "totalTTC", "balanceDue", "lockedAt") VALUES ($1,'invoice','client','Client B',${curDay},'validated','unpaid',77,77,now())`, [B.id]);
  const b = await overview(B.token);
  check('B : son chiffre d’affaires (400), sa créance (77), son client — rien de A', near(b.by.revenue_month?.value, 400) && near(b.by.receivables?.value, 77) && near(b.by.clients?.value, 1) && near(b.by.products?.value, 0) && near(b.by.stock_value?.value, 0) && near(b.by.cash_balance?.value, 0), ['revenue_month', 'receivables', 'clients', 'products', 'stock_value', 'cash_balance'].map((k) => [k, b.by[k]?.value]));
  check('B : ni la conversation, ni les commandes, ni les livraisons de A', near(b.by.ai_questions_total?.value, 0) && near(b.by.orders_pending?.value, 0) && near(b.by.shipments_active?.value, 0), ['ai_questions_total', 'orders_pending', 'shipments_active'].map((k) => [k, b.by[k]?.value]));
  const a2 = await overview(A.token);
  check('les chiffres de A n’ont pas bougé après l’activité de B', near(a2.by.revenue_month.value, 540) && near(a2.by.receivables.value, 119) && near(a2.by.clients.value, 5), ['revenue_month', 'receivables', 'clients'].map((k) => [k, a2.by[k].value]));
  const crossA = await call('GET', `/home/overview?userId=${A.id}&companyId=${A.id}`, { token: B.token });
  check('un paramètre « userId » dans l’adresse ne change pas de société', crossA.status === 200 && near(crossA.body.kpis.find((k) => k.id === 'revenue_month').value, 400), crossA.body.kpis?.find((k) => k.id === 'revenue_month'));

  // ═════════════ 3. Modules ouverts ou fermés ═════════════
  console.log('\n— Modules : un module fermé n’a aucun indicateur —');
  r = await setModules(C.token, ['sales', 'stock']);
  const c = await overview(C.token);
  const cModules = [...new Set(c.list.map((k) => k.module))].sort();
  check('C n’a ouvert que Ventes et Stock : indicateurs de ces deux modules seulement', r.status === 200 && cModules.join() === 'sales,stock' && c.by.revenue_month && c.by.stock_value && !c.by.invoiced_month && !c.by.cash_balance && !c.by.employees, cModules);
  r = await setModules(A.token, EVERY.filter((m) => m !== 'sales'));
  const noSales = await overview(A.token);
  check('A ferme les Ventes : le chiffre d’affaires disparaît, les autres indicateurs restent', !noSales.by.revenue_month && !noSales.by.sales_month && noSales.by.stock_value && noSales.by.receivables && noSales.list.length === 77, noSales.list.length);
  r = await setModules(A.token, ['sales']);
  const onlySales = await overview(A.token);
  check('A ne garde que les Ventes : 2 indicateurs', onlySales.list.map((k) => k.id).sort().join() === 'revenue_month,sales_month', onlySales.list.map((k) => k.id));
  r = await setModules(A.token, EVERY);
  const again = await overview(A.token);
  check('A rouvre tout : les 79 indicateurs reviennent avec les mêmes valeurs', again.list.length === 79 && near(again.by.revenue_month.value, 540), again.list.length);

  // ═════════════ 4. Droits des membres d'équipe ═════════════
  console.log('\n— Équipe : chacun ne reçoit que les indicateurs qu’il a le droit de lire —');
  const keeper = await member(A, 'home-keeper@test.tn', 'storekeeper');
  const seller = await member(A, 'home-seller@test.tn', 'sales');
  const accountant = await member(A, 'home-acc@test.tn', 'accountant');
  const viewer = await member(A, 'home-viewer@test.tn', 'viewer');
  const k = await overview(keeper.token);
  const kIds = k.list.map((x) => x.id);
  check('magasinier : stock, produits, achats, logistique — le chiffre est celui de la société', ['stock_value', 'products', 'shipments_active', 'purchases_month', 'warehouses'].every((id) => kIds.includes(id)) && near(k.by.products.value, 4) && near(k.by.purchases_month.value, 100), kIds.length);
  const keeperNever = ['cash_balance', 'result_month', 'payroll_month', 'ledger_gap', 'revenue_growth', 'employees', 'revenue_month', 'br_margin_month'];
  check('magasinier : ni finance, ni paie, ni comptabilité, ni rapports, ni RH, ni ventes', keeperNever.every((id) => !kIds.includes(id)), kIds.filter((id) => keeperNever.includes(id)));
  check('magasinier : lit les documents (bons de livraison, réceptions) comme sur la page Documents', ['delivery_notes_open', 'goods_receipts_month', 'quotes_open'].every((id) => kIds.includes(id)), kIds.length);
  check('magasinier : ses propres questions à l’assistant (0), pas celles du propriétaire', near(k.by.ai_questions_total?.value, 0), k.by.ai_questions_total);
  const e = await overview(seller.token);
  const eIds = e.list.map((x) => x.id);
  check('commercial : ventes, clients, produits, factures, stock en lecture, rapports — le chiffre est celui de la société', ['products', 'revenue_month', 'clients', 'stock_value', 'invoiced_month', 'orders_pending', 'revenue_growth', 'shipments_active'].every((id) => eIds.includes(id)) && near(e.by.revenue_month.value, 540), eIds);
  check('commercial : ni achats, ni fournisseurs, ni RH, ni finance, ni comptabilité, ni paie', ['purchases_month', 'suppliers', 'employees', 'cash_balance', 'result_month', 'invoices_unpaid', 'ledger_gap', 'payroll_month'].every((id) => !eIds.includes(id)), eIds.filter((id) => ['purchases_month', 'suppliers', 'employees', 'cash_balance', 'result_month', 'invoices_unpaid', 'ledger_gap', 'payroll_month'].includes(id)));
  const acc = await overview(accountant.token);
  const accIds = acc.list.map((x) => x.id);
  check('comptable : finance, comptabilité, paie, rapports, factures', ['cash_balance', 'ledger_gap', 'payroll_month', 'revenue_growth', 'invoiced_month', 'receivables', 'invoices_unpaid'].every((id) => accIds.includes(id)), accIds.length);
  const vw = await overview(viewer.token);
  const vIds = vw.list.map((x) => x.id);
  check('lecteur : lit les ventes, achats, stock, factures, rapports ; mais ni finance, ni comptabilité, ni RH, ni paie', ['revenue_month', 'purchases_month', 'stock_value', 'invoiced_month', 'suppliers', 'revenue_growth'].every((id) => vIds.includes(id)) && ['cash_balance', 'result_month', 'ledger_gap', 'employees', 'payroll_month'].every((id) => !vIds.includes(id)), vIds.length);
  r = await setModules(A.token, EVERY.filter((m) => m !== 'stock'));
  const kNoStock = await overview(keeper.token);
  check('module Stock fermé par le propriétaire : le magasinier perd aussi ses indicateurs de stock', !kNoStock.by.stock_value && !kNoStock.by.lots_expiring && kNoStock.by.products, kNoStock.list.map((x) => x.id));
  await setModules(A.token, EVERY);

  // ═════════════ 5. Plateforme ═════════════
  console.log('\n— Administrateur de la plateforme : pas d’accueil de société —');
  await q(`INSERT INTO users (email,password,name,role,modules) VALUES ($1,$2,'Admin','admin','{}')`, ['home-admin@test.tn', await bcrypt.hash('Admin#2026-secret', 10)]);
  r = await call('POST', '/auth/login', { body: { email: 'home-admin@test.tn', password: 'Admin#2026-secret' } });
  const adm = await overview(r.body.access_token);
  check('aucun indicateur pour l’administrateur de la plateforme', adm.r.status === 200 && adm.list.length === 0, adm.r);

  // ═════════════ 6. Activité par période ═════════════
  console.log('\n— Activité : ventes et achats par période, meilleurs produits et clients, dernières pièces —');
  const nowUtc = new Date();
  const idx = nowUtc.getUTCMonth();
  r = await call('GET', '/home/activity', { token: A.token });
  check('sans période : le découpage par mois de l’année (12 tranches)', r.status === 200 && r.body.period === 'month' && r.body.buckets.length === 12 && r.body.sales.length === 12 && r.body.purchases.length === 12, r.body.period);
  check('mois en cours : 540 de ventes et 100 d’achats (annulés ignorés)', near(r.body.sales[idx], 540) && near(r.body.purchases[idx], 100), [r.body.sales[idx], r.body.purchases[idx]]);
  if (idx > 0) check('mois précédent : 1500 de ventes et 300 d’achats', near(r.body.sales[idx - 1], 1500) && near(r.body.purchases[idx - 1], 300), [r.body.sales[idx - 1], r.body.purchases[idx - 1]]);
  check('chaque tranche a un début et une fin (dates)', r.body.buckets.every((x) => /^\d{4}-\d{2}-\d{2}$/.test(x.from) && /^\d{4}-\d{2}-\d{2}$/.test(x.to) && x.to > x.from), r.body.buckets.slice(0, 2));
  check('meilleurs produits et clients : triés par montant, ventes annulées ignorées', r.body.topProducts.length >= 1 && r.body.topProducts.every((x, i, l) => i === 0 || l[i - 1].amount >= x.amount) && r.body.topClients[0].name === 'Client X' && !r.body.topClients.some((x) => x.name === 'Client Z'), r.body.topClients);
  check('dernières pièces : commandes, factures et ventes, 8 au plus, de la plus récente à la plus ancienne', r.body.recent.length > 0 && r.body.recent.length <= 8 && r.body.recent.every((x) => ['order', 'document', 'sale'].includes(x.kind)) && r.body.recent.every((x, i, l) => i === 0 || l[i - 1].at >= x.at), r.body.recent.map((x) => [x.kind, x.at]));
  for (const [period, n] of [['day', 7], ['week', 4], ['month', 12], ['quarter', 4], ['year', 5]]) {
    const x = await call('GET', `/home/activity?period=${period}`, { token: A.token });
    check(`période « ${period} » : ${n} tranches, ventes et achats alignés`, x.status === 200 && x.body.buckets.length === n && x.body.sales.length === n && x.body.purchases.length === n && x.body.sales.every((s) => typeof s === 'number'), x.body.buckets?.length);
  }
  const yearView = await call('GET', '/home/activity?period=year', { token: A.token });
  check('année : la dernière tranche contient au moins les ventes du mois en cours', yearView.body.sales[4] >= 540, yearView.body.sales);
  r = await call('GET', '/home/activity?period=siecle', { token: A.token });
  check('période inconnue : 400', r.status === 400, r);
  r = await call('GET', '/home/activity', {});
  check('activité sans jeton : 401', r.status === 401, r);
  r = await call('GET', '/home/activity?period=month', { token: B.token });
  check('B : ses 400 de ventes, rien de A', near(r.body.sales[idx], 400) && r.body.topClients.length === 0 && r.body.topProducts.length === 0, [r.body.sales[idx], r.body.topClients]);
  r = await call('GET', '/home/activity?period=month', { token: keeper.token });
  check('magasinier : ni ventes ni meilleurs produits (pas de droit), mais les achats et les commandes', r.body.sales === null && r.body.topProducts === null && Array.isArray(r.body.purchases) && r.body.recent.every((x) => x.kind !== 'sale'), r.body);
  r = await call('GET', '/home/activity?period=month', { token: seller.token });
  check('commercial : les ventes, pas les achats', Array.isArray(r.body.sales) && r.body.purchases === null, r.body);
  r = await call('GET', '/home/activity?period=month', { token: C.token });
  check('C (Ventes et Stock seulement) : pas de commandes ni de factures dans les dernières pièces', r.status === 200 && r.body.recent.every((x) => x.kind === 'sale'), r.body.recent.map((x) => x.kind));
  await q(`UPDATE users SET modules = '{"dashboard":true,"profile":true,"settings":true}'::jsonb WHERE id = $1`, [C.id]);
  r = await call('GET', '/home/activity?period=month', { token: C.token });
  check('aucun module de données ouvert : aucune activité, sans erreur', r.status === 200 && r.body.sales === null && r.body.purchases === null && r.body.recent === null && r.body.buckets === null, r.body);

  // ═════════════ 7. Graphiques de chaque module ouvert (GET /home/charts) ═════════════
  console.log('\n— Graphiques : un visuel par module ouvert, chaque requête sur le vrai schéma —');
  const getCharts = async (token, qs = '') => {
    const res = await call('GET', `/home/charts${qs}`, { token });
    const list = res.body?.charts || [];
    return { r: res, list, ids: list.map((x) => x.id), by: Object.fromEntries(list.map((x) => [x.id, x])) };
  };
  const s1 = (c) => (c?.points || []).map((p) => p.values[0]); // première série, tranche par tranche
  const s2 = (c) => (c?.points || []).map((p) => p.values[1]); // deuxième série
  const parts = (c) => (c?.slices || []).map((s) => [s.key, s.value]); // [clé, valeur] dans l'ordre reçu
  const names = (c) => (c?.slices || []).map((s) => s.name);
  const sameNums = (got, want) => Array.isArray(got) && got.length === want.length && got.every((x, i) => near(x, want[i]));
  const sameParts = (got, want) => Array.isArray(got) && got.length === want.length && got.every(([key, x], i) => key === want[i][0] && near(x, want[i][1]));
  const keysOf = async (sql) => (await q(sql)).rows.map((x) => x.k);
  const month6 = await keysOf(`SELECT to_char(d, 'YYYY-MM-DD') AS k FROM generate_series(date_trunc('month', CURRENT_DATE) - interval '5 months', date_trunc('month', CURRENT_DATE), interval '1 month') d ORDER BY 1`);
  const day7back = await keysOf(`SELECT to_char(d, 'YYYY-MM-DD') AS k FROM generate_series(CURRENT_DATE::timestamp - interval '6 days', CURRENT_DATE::timestamp, interval '1 day') d ORDER BY 1`);
  const day7ahead = await keysOf(`SELECT to_char(d, 'YYYY-MM-DD') AS k FROM generate_series(CURRENT_DATE::timestamp, CURRENT_DATE::timestamp + interval '6 days', interval '1 day') d ORDER BY 1`);
  const hasCard = (list, ov) => list.filter((x) => !ov.some((kpi) => kpi.entry === x.entry && kpi.module === x.module)).map((x) => x.id);

  console.log('\n— Graphiques : société A (jeu de données du début), tous les modules ouverts —');
  const anonCharts = await call('GET', '/home/charts');
  check('graphiques sans jeton : 401', anonCharts.status === 401, anonCharts);
  const ca = await getCharts(A.token);
  const cv = (id) => ca.by[id];
  check('GET /home/charts : 200 avec l’heure de calcul', ca.r.status === 200 && typeof ca.r.body.generatedAt === 'string', ca.r.status);
  check('25 graphiques pour la société qui a ouvert les 19 modules', ca.list.length === 25, ca.ids);
  check('AUCUN graphique indisponible : les 25 requêtes s’exécutent sur le vrai schéma', ca.list.filter((x) => x.unavailable).length === 0, ca.list.filter((x) => x.unavailable).map((x) => x.id));
  check('chaque graphique porte module, entrée de menu, page, titre et astuce en fr/en/es, et un genre connu',
    ca.list.every((x) => x.module && x.entry && x.href.startsWith('/dashboard/') && x.title.fr && x.title.en && x.title.es && x.hint.fr && x.hint.en && x.hint.es
      && ['bars', 'hbars', 'donut', 'segments', 'progress'].includes(x.kind) && typeof x.empty === 'boolean'), ca.list.filter((x) => !x.title?.es).map((x) => x.id));
  const ovA = await overview(A.token);
  check('chaque graphique a sa carte : un indicateur du même module et de la même entrée de menu', hasCard(ca.list, ovA.list).length === 0, hasCard(ca.list, ovA.list));
  check('chaque entrée de menu qui a des indicateurs a au moins un graphique (23 entrées)',
    [...new Set(ovA.list.map((x) => x.entry))].length === 23 && [...new Set(ovA.list.map((x) => x.entry))].every((e2) => ca.list.some((x) => x.entry === e2)),
    [...new Set(ovA.list.map((x) => x.entry))].filter((e2) => !ca.list.some((x) => x.entry === e2)));

  console.log('\n— Valeurs : commercial —');
  check('barres : chiffre d’affaires = 6 mois du plus ancien au mois courant ; 1500 le mois précédent, 540 ce mois (annulée ignorée)',
    cv('sales_revenue_6m').unit === 'month' && cv('sales_revenue_6m').points.map((p) => p.key).join() === month6.join() && sameNums(s1(cv('sales_revenue_6m')), [0, 0, 0, 0, 1500, 540]),
    [cv('sales_revenue_6m').points]);
  check('anneau : ventes par moyen de paiement = 2040, tout en « Non précisé » (aucun moyen saisi)', sameParts(parts(cv('sales_methods')), [['', 2040]]) && near(cv('sales_methods').total, 2040) && cv('sales_methods').slices[0].label.fr === 'Non précisé', cv('sales_methods').slices);
  check('segments : commandes = 2 en attente, 1 livrée (dans l’ordre du cycle de vie)', sameParts(parts(cv('orders_status')), [['pending', 2], ['delivered', 1]]) && cv('orders_status').total === 3, parts(cv('orders_status')));
  check('segments : factures clients = 238 payées, 0 partielle (toujours listée), 119 impayées ; l’annulée est ignorée',
    sameParts(parts(cv('documents_payment')), [['paid', 238], ['partial', 0], ['unpaid', 119]]) && near(cv('documents_payment').total, 357) && cv('documents_payment').slices.map((x) => x.tone).join() === 'good,warn,bad', parts(cv('documents_payment')));
  check('barres : nouveaux clients = 2 le mois précédent, 3 ce mois', sameNums(s1(cv('clients_new_6m')), [0, 0, 0, 0, 2, 3]), s1(cv('clients_new_6m')));
  check('barres par jour : rendez-vous des 7 prochains jours = 1 aujourd’hui, 1 dans 3 jours', cv('appointments_7d').unit === 'day' && cv('appointments_7d').points.map((p) => p.key).join() === day7ahead.join() && sameNums(s1(cv('appointments_7d')), [1, 0, 0, 1, 0, 0, 0]), cv('appointments_7d').points);
  check('barres par jour : encaissements en caisse = 40 aujourd’hui (dernière tranche)', cv('pos_7d').points.map((p) => p.key).join() === day7back.join() && sameNums(s1(cv('pos_7d')), [0, 0, 0, 0, 0, 0, 40]), s1(cv('pos_7d')));
  check('segments : sessions de caisse = 1 ouverte ; clôturées sans écart et avec écart toujours listées à 0', sameParts(parts(cv('pos_sessions_outcome')), [['open', 1], ['balanced', 0], ['variance', 0]]), parts(cv('pos_sessions_outcome')));

  console.log('\n— Valeurs : approvisionnement, produits et stock —');
  check('barres : achats = 300 le mois précédent, 100 ce mois (achat annulé ignoré)', sameNums(s1(cv('purchases_spend_6m')), [0, 0, 0, 0, 300, 100]), s1(cv('purchases_spend_6m')));
  check('classement : fournisseurs — aucun achat n’a de fournisseur nommé : graphique vide, sans erreur', cv('suppliers_top').empty === true && cv('suppliers_top').slices.length === 0, cv('suppliers_top'));
  check('segments : produits = 1 en rupture, 1 stock bas, 1 suffisant, 1 service non suivi',
    sameParts(parts(cv('products_stock_state')), [['out', 1], ['low', 1], ['ok', 1], ['untracked', 1]]) && cv('products_stock_state').total === 4, parts(cv('products_stock_state')));
  check('classement : produits les plus en manque = rupture (5), stock bas (2) — le produit normal n’y est pas', sameParts(parts(cv('suggestions_deficit')), [['Article en rupture', 5], ['Article bas', 2]]) && near(cv('suggestions_deficit').total, 7), parts(cv('suggestions_deficit')));
  check('anneau : produits par catégorie = 4 sans catégorie', sameParts(parts(cv('categories_products')), [['', 4]]) && cv('categories_products').slices[0].label.fr === 'Sans catégorie', cv('categories_products').slices);
  check('barres à deux séries : stock = 10 entrées et 4 sorties ce mois (ouverture non comptée, sorties en valeur absolue)',
    cv('stock_flow_6m').series.length === 2 && sameNums(s1(cv('stock_flow_6m')), [0, 0, 0, 0, 0, 10]) && sameNums(s2(cv('stock_flow_6m')), [0, 0, 0, 0, 0, 4]), cv('stock_flow_6m').points);
  check('anneau : livraisons = 1 en attente, 1 en transit, 1 livrée (dans l’ordre du cycle de vie)', sameParts(parts(cv('logistics_status')), [['pending', 1], ['in_transit', 1], ['delivered', 1]]), parts(cv('logistics_status')));

  console.log('\n— Valeurs : finance, RH, pilotage —');
  check('barres signées : résultat = 1120 le mois précédent, 321 ce mois (ventes − achats − dépenses)', cv('finance_result_6m').signed === true && sameNums(s1(cv('finance_result_6m')), [0, 0, 0, 0, 1120, 321]), s1(cv('finance_result_6m')));
  check('anneau : dépenses par catégorie = 199 en « fournitures »', sameParts(parts(cv('finance_expenses')), [['fournitures', 199]]), parts(cv('finance_expenses')));
  check('barres : écritures comptables = 2 ce mois', sameNums(s1(cv('accounting_entries_6m')), [0, 0, 0, 0, 0, 2]), s1(cv('accounting_entries_6m')));
  check('anneau : employés actifs par service = 1 Achats, 1 Ventes (l’employé parti est ignoré)', sameParts(parts(cv('hr_departments')), [['Achats', 1], ['Ventes', 1]]), parts(cv('hr_departments')));
  check('segments : projets = 1 en cours, 1 terminé', sameParts(parts(cv('projects_status')), [['active', 1], ['done', 1]]), parts(cv('projects_status')));
  check('avancement : l’objectif « CA » est à 40 % (40 sur 100)',
    cv('objectives_progress').slices.length === 1 && cv('objectives_progress').slices[0].name === 'CA' && near(cv('objectives_progress').slices[0].value, 40) && near(cv('objectives_progress').slices[0].current, 40) && near(cv('objectives_progress').slices[0].target, 100), cv('objectives_progress').slices);
  check('barres : rapports générés = 2 ce mois', sameNums(s1(cv('reports_month_6m')), [0, 0, 0, 0, 0, 2]), s1(cv('reports_month_6m')));
  check('barres signées : marge brute = 1496 le mois précédent, 532 ce mois (coût moyen du produit)', cv('business_margin_6m').signed === true && sameNums(s1(cv('business_margin_6m')), [0, 0, 0, 0, 1496, 532]), s1(cv('business_margin_6m')));
  check('anneau : ventes par produit = 1840 « Article normal », 200 « Article bas »', sameParts(parts(cv('analytics_top_products')), [['Article normal', 1840], ['Article bas', 200]]), parts(cv('analytics_top_products')));
  check('barres par jour : questions à l’assistant = 2 aujourd’hui + 1 ancienne d’il y a 2 jours (sans auteur) ; l’assistant lui-même n’est pas compté',
    sameNums(s1(cv('ai_questions_7d')), [0, 0, 0, 0, 1, 0, 2]), s1(cv('ai_questions_7d')));
  check('vide : les graphiques sans donnée (fournisseurs) le disent, ceux qui en ont ne le disent pas', ca.list.filter((x) => x.empty).map((x) => x.id).join() === 'suppliers_top', ca.list.filter((x) => x.empty).map((x) => x.id));

  // ═════════════ Isolation entre sociétés ═════════════
  console.log('\n— Graphiques — isolation : une société ne voit que ses chiffres (RLS) —');
  const cbB = await getCharts(B.token);
  check('B : 25 graphiques, aucun indisponible', cbB.list.length === 25 && cbB.list.every((x) => !x.unavailable), cbB.list.filter((x) => x.unavailable).map((x) => x.id));
  check('B : son chiffre d’affaires (400 ce mois), pas les 540 et 1500 de A', sameNums(s1(cbB.by.sales_revenue_6m), [0, 0, 0, 0, 0, 400]), s1(cbB.by.sales_revenue_6m));
  check('B : sa facture impayée (77) seulement', sameParts(parts(cbB.by.documents_payment), [['paid', 0], ['partial', 0], ['unpaid', 77]]), parts(cbB.by.documents_payment));
  check('B : son client, mais ni produits, ni commandes, ni livraisons, ni questions de A', sameNums(s1(cbB.by.clients_new_6m), [0, 0, 0, 0, 0, 1]) && cbB.by.products_stock_state.empty && cbB.by.orders_status.empty && cbB.by.logistics_status.empty && cbB.by.ai_questions_7d.empty && cbB.by.stock_flow_6m.empty, cbB.list.filter((x) => x.empty).map((x) => x.id));
  check('B : la marge ne reprend pas le coût moyen du produit de A (la jointure reste dans la société) : 400, pas 396', sameNums(s1(cbB.by.business_margin_6m), [0, 0, 0, 0, 0, 400]), s1(cbB.by.business_margin_6m));
  check('B : ventes par produit = 400 sans nom de produit (« Divers »), rien de A', sameParts(parts(cbB.by.analytics_top_products), [['', 400]]) && cbB.by.analytics_top_products.slices[0].label.fr === 'Divers', parts(cbB.by.analytics_top_products));
  const caAgain = await getCharts(A.token);
  check('les graphiques de A n’ont pas bougé après l’activité de B', sameNums(s1(caAgain.by.sales_revenue_6m), [0, 0, 0, 0, 1500, 540]) && sameParts(parts(caAgain.by.documents_payment), [['paid', 238], ['partial', 0], ['unpaid', 119]]) && caAgain.by.suppliers_top.empty, s1(caAgain.by.sales_revenue_6m));
  const crossCharts = await call('GET', `/home/charts?userId=${A.id}&companyId=${A.id}`, { token: B.token });
  check('un paramètre « userId » dans l’adresse ne change pas de société', crossCharts.status === 200 && sameNums(s1(crossCharts.body.charts.find((x) => x.id === 'sales_revenue_6m')), [0, 0, 0, 0, 0, 400]), crossCharts.status);

  // ═════════════ Modules ouverts ou fermés ═════════════
  console.log('\n— Graphiques — modules : un module fermé n’a aucun graphique —');
  r = await setModules(C.token, ['sales', 'stock']);
  const cc = await getCharts(C.token);
  check('C n’a ouvert que Ventes et Stock : trois graphiques seulement', r.status === 200 && cc.ids.slice().sort().join() === 'sales_methods,sales_revenue_6m,stock_flow_6m', cc.ids);
  r = await setModules(A.token, EVERY.filter((m) => m !== 'sales'));
  const noSalesCharts = await getCharts(A.token);
  check('A ferme les Ventes : les deux graphiques des Ventes disparaissent, les 23 autres restent', noSalesCharts.list.length === 23 && !noSalesCharts.by.sales_revenue_6m && !noSalesCharts.by.sales_methods && noSalesCharts.by.stock_flow_6m && noSalesCharts.by.finance_result_6m, noSalesCharts.ids);
  r = await setModules(A.token, ['sales']);
  const onlySalesCharts = await getCharts(A.token);
  check('A ne garde que les Ventes : 2 graphiques', onlySalesCharts.ids.slice().sort().join() === 'sales_methods,sales_revenue_6m', onlySalesCharts.ids);
  r = await setModules(A.token, EVERY);
  const againCharts = await getCharts(A.token);
  check('A rouvre tout : les 25 graphiques reviennent avec les mêmes valeurs', againCharts.list.length === 25 && sameNums(s1(againCharts.by.sales_revenue_6m), [0, 0, 0, 0, 1500, 540]), againCharts.list.length);

  // ═════════════ Droits des membres d'équipe ═════════════
  console.log('\n— Graphiques — équipe : chacun ne reçoit que les graphiques qu’il a le droit de lire —');
  const ckeep = await getCharts(keeper.token);
  check('magasinier : stock, produits, achats, logistique — les chiffres sont ceux de la société', ['stock_flow_6m', 'products_stock_state', 'suggestions_deficit', 'logistics_status', 'purchases_spend_6m'].every((id) => ckeep.ids.includes(id)) && sameParts(parts(ckeep.by.products_stock_state), [['out', 1], ['low', 1], ['ok', 1], ['untracked', 1]]), ckeep.ids);
  const keeperNeverCharts = ['sales_revenue_6m', 'finance_result_6m', 'finance_expenses', 'accounting_entries_6m', 'hr_departments', 'business_margin_6m', 'analytics_top_products'];
  check('magasinier : ni ventes, ni finance, ni comptabilité, ni RH, ni rapports', keeperNeverCharts.every((id) => !ckeep.ids.includes(id)), ckeep.ids.filter((id) => keeperNeverCharts.includes(id)));
  check('magasinier : sa conversation avec l’assistant est la sienne (0 question), pas celle du propriétaire', ckeep.by.ai_questions_7d?.empty === true, ckeep.by.ai_questions_7d);
  check('magasinier : chaque graphique reçu a sa carte', hasCard(ckeep.list, k.list).length === 0, hasCard(ckeep.list, k.list));
  const cseller = await getCharts(seller.token);
  check('commercial : ventes, clients, produits, commandes, factures, stock en lecture', ['sales_revenue_6m', 'clients_new_6m', 'products_stock_state', 'orders_status', 'documents_payment', 'stock_flow_6m'].every((id) => cseller.ids.includes(id)), cseller.ids);
  check('commercial : ni achats, ni fournisseurs, ni RH, ni finance, ni comptabilité', ['purchases_spend_6m', 'suppliers_top', 'hr_departments', 'finance_result_6m', 'finance_expenses', 'accounting_entries_6m'].every((id) => !cseller.ids.includes(id)), cseller.ids);
  check('commercial : chaque graphique reçu a sa carte', hasCard(cseller.list, e.list).length === 0, hasCard(cseller.list, e.list));
  const cacc = await getCharts(accountant.token);
  check('comptable : finance, comptabilité, rapports, factures', ['finance_result_6m', 'finance_expenses', 'accounting_entries_6m', 'business_margin_6m', 'documents_payment'].every((id) => cacc.ids.includes(id)) && hasCard(cacc.list, acc.list).length === 0, cacc.ids);
  const cview = await getCharts(viewer.token);
  check('lecteur : ventes, achats, stock, factures ; mais ni finance, ni comptabilité, ni RH', ['sales_revenue_6m', 'purchases_spend_6m', 'stock_flow_6m', 'documents_payment'].every((id) => cview.ids.includes(id)) && ['finance_result_6m', 'accounting_entries_6m', 'hr_departments'].every((id) => !cview.ids.includes(id)) && hasCard(cview.list, vw.list).length === 0, cview.ids);
  r = await setModules(A.token, EVERY.filter((m) => m !== 'stock'));
  const keepNoStock = await getCharts(keeper.token);
  check('module Stock fermé par le propriétaire : le magasinier perd le graphique des mouvements, garde celui des produits', !keepNoStock.by.stock_flow_6m && keepNoStock.by.products_stock_state, keepNoStock.ids);
  await setModules(A.token, EVERY);

  console.log('\n— Graphiques — administrateur de la plateforme —');
  r = await call('POST', '/auth/login', { body: { email: 'home-admin@test.tn', password: 'Admin#2026-secret' } });
  const admCharts = await getCharts(r.body.access_token);
  check('aucun graphique pour l’administrateur de la plateforme', admCharts.r.status === 200 && admCharts.list.length === 0, admCharts.r);

  // ═════════════ Société D : jeu de données riche (fenêtres de dates, annulés, « Autres », ordre, avancement) ═════════════
  console.log('\n— Graphiques — société D : chaque règle sur un jeu de données riche —');
  const D = await signUp('home-d@test.tn', 'Société D');
  await setModules(D.token, EVERY);
  const mid = (n) => `(date_trunc('month', now()) - interval '${n} months' + interval '14 days 12 hours')`;
  const firstProduct = await call('POST', '/products', { token: D.token, body: { name: 'D-out', sku: 'D-OUT', price: 10, quantity: 0, minStock: 5 } });
  if (firstProduct.status !== 201) throw new Error(`produit D : ${firstProduct.status} ${JSON.stringify(firstProduct.body)}`);
  const pD = firstProduct.body;
  const wD = (await q(`INSERT INTO warehouses ("userId", name, code, "isDefault") VALUES ($1, 'Dépôt D', 'D1', true) RETURNING id`, [D.id])).rows[0];
  // Sept catégories de 7, 6, 5, 4, 3, 2 et 1 produits (stock suffisant : seuil 0), plus 7 produits sans catégorie.
  for (let i = 1; i <= 7; i++) {
    const cat = (await q(`INSERT INTO categories ("userId", name) VALUES ($1, $2) RETURNING id`, [D.id, `Cat ${i}`])).rows[0];
    await q(`INSERT INTO products ("userId","categoryId",name,sku,price,quantity,"minStock") SELECT $1,$2,'P'||$3::text||'-'||g::text,'SKU'||$3::text||'-'||g::text,10,10,0 FROM generate_series(1,$4::int) g`, [D.id, cat.id, i, 8 - i]);
  }
  const lowProduct = (name, qty, min) => q(`INSERT INTO products ("userId",name,sku,price,quantity,"minStock") VALUES ($1,$2,$3,10,$4,$5)`, [D.id, name, name.toUpperCase(), qty, min]);
  await lowProduct('D-low1', 2, 5); await lowProduct('D-low2', 1, 8); await lowProduct('D-low3', 3, 4); await lowProduct('D-low4', 2, 4); await lowProduct('D-low5', 1, 6);
  await q(`INSERT INTO products ("userId",name,sku,price,quantity,"minStock","isStockable") VALUES ($1,'D-service','D-SRV',50,0,0,false)`, [D.id]);
  const pCost = (await q(`UPDATE products SET "avgCost" = 4 WHERE "userId" = $1 AND name = 'P1-1' RETURNING id`, [D.id])).rows[0];

  const addClient = (i, at) => q(`INSERT INTO clients ("userId", name, email, phone, "createdAt") VALUES ($1,$2,$3,'22000000',${at})`, [D.id, `Client D${i}`, `home-d${i}@client.tn`]);
  for (const [i, at] of [[1, mid(5)], [2, mid(5)], [3, mid(3)], [4, mid(0)], [5, mid(0)], [6, mid(0)], [7, mid(0)], [8, mid(6)]]) await addClient(i, at);

  const sessD = (await q(`INSERT INTO cash_sessions ("userId", "openedAt") VALUES ($1, now()) RETURNING id`, [D.id])).rows[0];
  const dSale = (name, method, total, status, at, o = {}) => q(
    `INSERT INTO sales ("userId","productId","productName","clientName",quantity,"unitPrice",total,status,"createdAt","posSessionId","paymentMethod") VALUES ($1,$2,$3,'Client D',$4,$5,$6,$7,${at},$8,$9)`,
    [D.id, o.product ?? pD.id, name, o.qty ?? 1, total / (o.qty ?? 1), total, status, o.pos ?? null, method]);
  await dSale('Prod A', 'cash', 1000, 'completed', mid(5), { qty: 2, product: pCost.id }); // coût moyen 4 × 2 → marge 992
  await dSale('Prod B', 'card', 800, 'completed', mid(4), { product: pOk.id }); // produit de A (coût 4) : la jointure ne l'atteint pas → marge 800
  await dSale('Prod C', 'transfer', 600, 'completed', mid(3));
  await dSale('Prod D', 'check', 400, 'completed', mid(2));
  await dSale('Prod E', 'mobile', 300, 'completed', mid(1));
  await dSale('Prod F', 'draft', 200, 'completed', mid(0));
  await dSale('Prod G', 'other', 100, 'completed', 'now()', { pos: sessD.id });
  await dSale('Prod H', 'cash', 50, 'completed', `(now() - interval '10 days')`, { pos: sessD.id }); // en caisse, mais il y a plus de 7 jours
  await dSale('Prod A', 'cash', 9999, 'cancelled', mid(0)); // annulée : jamais comptée
  await dSale('Prod A', 'cash', 30, 'cancelled', 'now()', { pos: sessD.id }); // annulée en caisse
  await dSale('Prod Z', 'cash', 5000, 'completed', mid(6)); // avant la fenêtre des 6 mois
  const i10 = month6.indexOf((await q(`SELECT to_char(date_trunc('month', now() - interval '10 days'), 'YYYY-MM-DD') AS k`)).rows[0].k);
  const salesByMonth = [1000, 800, 600, 400, 300, 300]; salesByMonth[i10] += 50;
  const marginByMonth = [992, 800, 600, 400, 300, 300]; marginByMonth[i10] += 50;

  const dPurchase = (supplier, total, status, at) => q(`INSERT INTO purchases ("userId","productId",quantity,"unitPrice",total,status,"supplierName","createdAt") VALUES ($1,$2,1,$3,$3,$4,$5,${at})`, [D.id, pD.id, total, status, supplier]);
  await dPurchase('Fournisseur 1', 100, 'received', mid(0)); await dPurchase('fournisseur 1', 50, 'received', mid(1)); await dPurchase(' Fournisseur 2 ', 70, 'received', mid(2));
  await dPurchase('Fournisseur 3', 999, 'cancelled', mid(0)); await dPurchase('Fournisseur 4', 500, 'received', `(now() - interval '400 days')`); await dPurchase(null, 20, 'received', mid(0));
  await dPurchase('Fournisseur 5', 10, 'received', mid(0)); await dPurchase('Fournisseur 6', 9, 'received', mid(0)); await dPurchase('Fournisseur 7', 8, 'received', mid(0)); await dPurchase('Fournisseur 8', 7, 'received', mid(0));

  const orders = [];
  for (const st of ['pending', 'pending', 'processing', 'delivered', 'cancelled', 'pending', 'pending', 'delivered']) {
    const o = await call('POST', '/orders', { token: D.token, body: { clientName: 'Client D', productName: 'P1-1', quantity: 1, unitPrice: 10, status: st } });
    if (o.status !== 201) throw new Error(`commande D : ${o.status} ${JSON.stringify(o.body)}`);
    orders.push(o.body);
  }
  await q(`UPDATE orders SET status = 'confirmed' WHERE id = $1`, [orders[5].id]);
  await q(`UPDATE orders SET status = 'shipped' WHERE id = $1`, [orders[6].id]);
  await q(`UPDATE orders SET "createdAt" = now() - interval '400 days' WHERE id = $1`, [orders[7].id]);

  const dDoc = (type, over) => q(
    `INSERT INTO documents ("userId", type, "partyType", "partyName", "issueDate", status, "paymentStatus", "totalHT", "totalVat", "totalTTC", "balanceDue", "lockedAt")
     VALUES ($1,$2,'client','Client D',${over.issue ?? curDay},$3,$4,$5,0,$5,0,${over.locked === false ? 'NULL' : 'now()'})`, [D.id, type, over.status ?? 'validated', over.pay ?? 'none', over.ttc]);
  await dDoc('invoice', { pay: 'paid', ttc: 1000 }); await dDoc('invoice', { pay: 'partial', ttc: 600 }); await dDoc('invoice', { pay: 'unpaid', ttc: 400 }); await dDoc('invoice', { pay: 'none', ttc: 50 });
  await dDoc('invoice', { pay: 'unpaid', ttc: 300, status: 'cancelled' }); await dDoc('invoice', { pay: 'unpaid', ttc: 200, locked: false }); await dDoc('quote', { pay: 'unpaid', ttc: 150 });
  await dDoc('invoice', { pay: 'unpaid', ttc: 700, issue: '(current_date - 400)' });

  const appt = (title, at, status = 'scheduled') => q(`INSERT INTO appointments ("userId", title, "startAt", "endAt", status) VALUES ($1,$2,${at},${at} + interval '30 minutes',$3)`, [D.id, title, status]);
  await appt('Aujourd’hui', 'now()'); await appt('Dans 2 jours (matin)', `(CURRENT_DATE::timestamp + interval '2 days 9 hours')`); await appt('Dans 2 jours (après-midi)', `(CURRENT_DATE::timestamp + interval '2 days 15 hours')`);
  await appt('Dans 6 jours', `(CURRENT_DATE::timestamp + interval '6 days 10 hours')`); await appt('Dans 7 jours', `(CURRENT_DATE::timestamp + interval '7 days 1 hour')`);
  await appt('Hier', `(now() - interval '1 day')`); await appt('Annulé', `(CURRENT_DATE::timestamp + interval '1 day 9 hours')`, 'cancelled');

  const cashSession = (status, openedAt, variance) => q(`INSERT INTO cash_sessions ("userId","openedAt",status,variance) VALUES ($1,${openedAt},$2,$3)`, [D.id, status, variance]);
  await cashSession('open', `(now() - interval '200 days')`, null); await cashSession('closed', `(now() - interval '5 days')`, 0); await cashSession('closed', `(now() - interval '6 days')`, null);
  await cashSession('closed', `(now() - interval '10 days')`, -5.5); await cashSession('closed', `(now() - interval '100 days')`, 3);

  const ship = (n, status, at = 'now()') => q(`INSERT INTO shipments ("clientId","trackingNumber","clientName",address,status,"createdAt") VALUES ($1,$2,'Client D','Tunis',$3,${at})`, [D.id, `DT${n}`, status]);
  let sn = 0;
  for (const st of ['pending', 'pending', 'in_transit', 'delivered', 'delivered', 'delivered', 'failed', 'returned', 'cancelled']) await ship(++sn, st);
  await ship(++sn, 'delivered', `(now() - interval '400 days')`);

  const mv = (type, qty, at) => q(`INSERT INTO stock_movements ("userId","productId","warehouseId",type,reason,quantity,"createdAt") VALUES ($1,$2,$3,$4,'test',$5,${at})`, [D.id, pD.id, wD.id, type, qty]);
  await mv('in', 10, mid(0)); await mv('in', 5, mid(0)); await mv('out', -4, mid(0)); await mv('out', -6, mid(2)); await mv('in', 20, mid(2)); await mv('in', 8, mid(5));
  await mv('opening', 100, mid(0)); await mv('transfer_in', 7, mid(0)); await mv('transfer_out', -7, mid(0)); await mv('adjustment', 3, mid(0)); await mv('in', 50, mid(6));

  const dExp = (category, amount, at) => q(`INSERT INTO expenses ("userId",amount,"amountHT","taxAmount","taxRate",category,date) VALUES ($1,$2,$2,0,0,$3,${at})`, [D.id, amount, category]);
  await dExp('cat1', 700, mid(0)); await dExp('cat2', 600, mid(0)); await dExp('cat3', 500, mid(1)); await dExp('', 450, mid(0)); await dExp('cat4', 400, mid(2));
  await dExp('cat5', 300, mid(3)); await dExp('cat6', 200, mid(4)); await dExp('cat7', 100, mid(5)); await dExp('cat1', 5000, mid(6));
  const spendByMonth = [0, 0, 0, 70, 50, 154];
  const expenseByMonth = [100, 200, 300, 400, 500, 1750];
  const resultByMonth = salesByMonth.map((v, i) => v - spendByMonth[i] - expenseByMonth[i]);

  const journal = (n, at) => q(`INSERT INTO journal_entries ("userId", journal, number, date, label, "totalDebit", "totalCredit") VALUES ($1,'OD',$2,${at},'Écriture',10,10)`, [D.id, `OD-${n}`]);
  await journal(1, curDay); await journal(2, curDay); await journal(3, `((date_trunc('month', now()) - interval '2 months' + interval '14 days')::date)`); await journal(4, `((date_trunc('month', now()) - interval '7 months' + interval '14 days')::date)`);

  const dEmp = (n, dept, status) => q(`INSERT INTO employees ("userId", name, email, department, salary, status) VALUES ($1,$2,$3,$4,1000,$5)`, [D.id, `Emp D${n}`, `emp-d${n}@test.tn`, dept, status]);
  let en = 0;
  for (const dept of ['Ventes', 'Ventes', 'Ventes', 'Achats', 'Achats', '', 'Admin', 'Compta', 'Logistique', 'Tech']) await dEmp(++en, dept, 'active');
  await dEmp(++en, 'Compta', 'terminated');

  for (const st of ['planned', 'planning', 'active', 'active', 'in_progress', 'on_hold', 'done', 'completed', 'completed', 'cancelled']) await q(`INSERT INTO projects ("userId", name, status) VALUES ($1,$2,$3)`, [D.id, `Projet ${st}`, st]);

  const obj = (title, start, end, target, current, unit = null) => q(`INSERT INTO objectives ("userId", title, metric, "startDate", "endDate", "targetValue", "currentValue", unit) VALUES ($1,$2,'revenue',${start},${end},$3,$4,$5)`, [D.id, title, target, current, unit]);
  await obj('Obj 1', 'current_date - 5', 'current_date + 5', 200, 50, 'DT'); await obj('Obj 2', 'current_date - 5', 'current_date + 10', 100, 150); await obj('Obj 3', 'current_date - 5', 'current_date + 15', 40, 0);
  await obj('Obj 4', 'current_date - 30', 'current_date - 1', 100, 50); await obj('Obj 5', 'current_date + 1', 'current_date + 30', 100, 50); await obj('Obj 6', 'current_date - 5', 'current_date + 12', 0, 0);
  await obj('Obj 7', 'current_date - 5', 'current_date + 20', 1000, 100); await obj('Obj 8', 'current_date - 5', 'current_date + 25', 50, 30); await obj('Obj 9', 'current_date - 5', 'current_date + 30', 100, 90);

  const rep = (n, at) => q(`INSERT INTO saved_reports ("userId", name, type, "createdAt") VALUES ($1,$2,'sales',${at})`, [D.id, `Rapport ${n}`]);
  await rep(1, mid(0)); await rep(2, mid(0)); await rep(3, mid(0)); await rep(4, mid(2)); await rep(5, mid(6));

  await q(`INSERT INTO ia_chats ("userId","actorId",role,content) VALUES ($1,$1,'user','Q1'), ($1,$1,'user','Q2'), ($1,$1,'user','Q3'), ($1,$1,'assistant','R1'), ($1,$2,'user','Question d’une autre personne')`, [D.id, A.id]);
  await q(`INSERT INTO ia_chats ("userId","actorId",role,content,"createdAt") VALUES ($1,$1,'user','Avant-hier', now() - interval '2 days'), ($1,NULL,'user','Ancienne 1', now() - interval '1 day'), ($1,NULL,'user','Ancienne 2', now() - interval '1 day'), ($1,$1,'user','Trop vieille', now() - interval '8 days')`, [D.id]);

  const cd = await getCharts(D.token);
  const dv = (id) => cd.by[id];
  check('D : 25 graphiques, aucun indisponible', cd.list.length === 25 && cd.list.every((x) => !x.unavailable), cd.list.filter((x) => x.unavailable).map((x) => x.id));
  check('D : chiffre d’affaires par mois = 1000, 800, 600, 400, 300, 300 (+50 de la vente en caisse d’il y a 10 jours) ; annulée et ancienne ignorées', sameNums(s1(dv('sales_revenue_6m')), salesByMonth), [s1(dv('sales_revenue_6m')), salesByMonth]);
  check('D : anneau « ventes par moyen de paiement » = 5 plus grands + « Autres » (traite + autre = 300), libellés traduits',
    sameParts(parts(dv('sales_methods')), [['cash', 1050], ['card', 800], ['transfer', 600], ['check', 400], ['mobile', 300], [null, 300]]) && near(dv('sales_methods').total, 3450)
      && dv('sales_methods').slices[0].label.fr === 'Espèces' && dv('sales_methods').slices[4].label.es === 'Móvil' && dv('sales_methods').slices[5].label.fr === 'Autres' && dv('sales_methods').slices[5].tone === 'muted', parts(dv('sales_methods')));
  check('D : ventes par produit = 5 plus grands + « Autres » (F, G, H = 350)', sameParts(parts(dv('analytics_top_products')), [['Prod A', 1000], ['Prod B', 800], ['Prod C', 600], ['Prod D', 400], ['Prod E', 300], [null, 350]]), parts(dv('analytics_top_products')));
  check('D : commandes = 2 en attente, 1 en préparation, 1 confirmée, 1 expédiée, 1 livrée, 1 annulée ; la livrée d’il y a 400 jours est ignorée', sameParts(parts(dv('orders_status')), [['pending', 2], ['confirmed', 1], ['processing', 1], ['shipped', 1], ['delivered', 1], ['cancelled', 1]]), parts(dv('orders_status')));
  check('D : factures = 1000 payées, 600 partielles, 400 impayées, 50 sans suivi ; ni annulée, ni brouillon, ni devis, ni facture de plus d’un an',
    sameParts(parts(dv('documents_payment')), [['paid', 1000], ['partial', 600], ['unpaid', 400], ['none', 50]]) && near(dv('documents_payment').total, 2050), parts(dv('documents_payment')));
  check('D : nouveaux clients = 2, 0, 1, 0, 0, 4 ; le client d’il y a 6 mois est hors fenêtre', sameNums(s1(dv('clients_new_6m')), [2, 0, 1, 0, 0, 4]), s1(dv('clients_new_6m')));
  check('D : rendez-vous = 1 aujourd’hui, 2 dans 2 jours, 1 dans 6 jours ; ni hier, ni dans 7 jours, ni annulé', sameNums(s1(dv('appointments_7d')), [1, 0, 2, 0, 0, 0, 1]), s1(dv('appointments_7d')));
  check('D : caisse = 100 aujourd’hui seulement (l’encaissement d’il y a 10 jours et la vente annulée sont ignorés)', sameNums(s1(dv('pos_7d')), [0, 0, 0, 0, 0, 0, 100]), s1(dv('pos_7d')));
  check('D : sessions de caisse = 2 ouvertes (dont une de plus de 90 jours), 2 sans écart, 1 avec écart ; la clôturée d’il y a 100 jours est ignorée', sameParts(parts(dv('pos_sessions_outcome')), [['open', 2], ['balanced', 2], ['variance', 1]]), parts(dv('pos_sessions_outcome')));
  check('D : achats par mois = 70, 50, 154 (annulé, sans fournisseur compris, et ancien de 400 jours exclus selon la fenêtre)', sameNums(s1(dv('purchases_spend_6m')), spendByMonth), s1(dv('purchases_spend_6m')));
  check('D : classement des fournisseurs = 150 (« Fournisseur 1 » et « fournisseur 1 » réunis), 70, 10, 9, 8 ; 5 au plus, ni annulé, ni sans nom, ni plus d’un an',
    sameParts(parts(dv('suppliers_top')).map(([key, x]) => [key.toLowerCase(), x]), [['fournisseur 1', 150], ['fournisseur 2', 70], ['fournisseur 5', 10], ['fournisseur 6', 9], ['fournisseur 7', 8]]) && near(dv('suppliers_top').total, 247), parts(dv('suppliers_top')));
  check('D : produits = 1 en rupture, 5 en stock bas, 28 suffisants, 1 service non suivi', sameParts(parts(dv('products_stock_state')), [['out', 1], ['low', 5], ['ok', 28], ['untracked', 1]]) && dv('products_stock_state').total === 35, parts(dv('products_stock_state')));
  check('D : produits en manque = 5 plus grands manques (7, 5, 5, 3, 2), à égalité par nom ; le 6e (1) est écarté', sameParts(parts(dv('suggestions_deficit')), [['D-low2', 7], ['D-low5', 5], ['D-out', 5], ['D-low1', 3], ['D-low4', 2]]) && near(dv('suggestions_deficit').total, 22), parts(dv('suggestions_deficit')));
  check('D : produits par catégorie = 7 sans catégorie, 7, 6, 5, 4 puis « Autres » (3 + 2 + 1)',
    sameParts(parts(dv('categories_products')), [['', 7], ['Cat 1', 7], ['Cat 2', 6], ['Cat 3', 5], ['Cat 4', 4], [null, 6]]) && dv('categories_products').total === 35 && dv('categories_products').slices[0].label.fr === 'Sans catégorie', parts(dv('categories_products')));
  check('D : stock = entrées 8, 20, 15 et sorties 6, 4 ; ni ouverture, ni transfert, ni ajustement, ni mouvement hors fenêtre', sameNums(s1(dv('stock_flow_6m')), [8, 0, 0, 20, 0, 15]) && sameNums(s2(dv('stock_flow_6m')), [0, 0, 0, 6, 0, 4]), dv('stock_flow_6m').points);
  check('D : livraisons = 2 en attente, 1 en transit, 3 livrées, 1 échouée, 1 retournée, 1 annulée ; la livrée d’il y a 400 jours est ignorée', sameParts(parts(dv('logistics_status')), [['pending', 2], ['in_transit', 1], ['delivered', 3], ['failed', 1], ['returned', 1], ['cancelled', 1]]), parts(dv('logistics_status')));
  check('D : résultat par mois = ventes − achats − dépenses, avec des mois négatifs', sameNums(s1(dv('finance_result_6m')), resultByMonth) && resultByMonth.some((x) => x < 0), [s1(dv('finance_result_6m')), resultByMonth]);
  check('D : dépenses par catégorie = 5 plus grandes + « Autres » (300 + 200 + 100), la catégorie vide s’appelle « Sans catégorie », la dépense d’il y a 6 mois est ignorée',
    sameParts(parts(dv('finance_expenses')), [['cat1', 700], ['cat2', 600], ['cat3', 500], ['', 450], ['cat4', 400], [null, 600]]) && near(dv('finance_expenses').total, 3250), parts(dv('finance_expenses')));
  check('D : écritures = 1 il y a deux mois, 2 ce mois ; celle d’il y a 7 mois est ignorée', sameNums(s1(dv('accounting_entries_6m')), [0, 0, 0, 1, 0, 2]), s1(dv('accounting_entries_6m')));
  check('D : employés actifs par service = 3 Ventes, 2 Achats, puis 1 « Sans service », 1 Admin, 1 Compta, « Autres » (Logistique + Tech) ; l’employé parti est ignoré',
    sameParts(parts(dv('hr_departments')), [['Ventes', 3], ['Achats', 2], ['', 1], ['Admin', 1], ['Compta', 1], [null, 2]]) && dv('hr_departments').total === 10 && dv('hr_departments').slices[2].label.fr === 'Sans service', parts(dv('hr_departments')));
  check('D : projets = 2 planifiés, 3 en cours, 1 en pause, 3 terminés, 1 annulé (anciens états « planning », « in_progress », « completed » rapprochés)',
    sameParts(parts(dv('projects_status')), [['planned', 2], ['active', 3], ['on_hold', 1], ['done', 3], ['cancelled', 1]]), parts(dv('projects_status')));
  check('D : objectifs en cours = les 5 qui se terminent en premier : 25 %, 100 % (plafonné), 0 %, 10 %, 60 % ; ni expiré, ni futur, ni sans cible, ni le 6e',
    names(dv('objectives_progress')).join() === 'Obj 1,Obj 2,Obj 3,Obj 7,Obj 8' && sameNums(dv('objectives_progress').slices.map((x) => x.value), [25, 100, 0, 10, 60])
      && sameNums(dv('objectives_progress').slices.map((x) => x.current), [50, 150, 0, 100, 30]) && sameNums(dv('objectives_progress').slices.map((x) => x.target), [200, 100, 40, 1000, 50])
      && dv('objectives_progress').slices[0].unit === 'DT' && dv('objectives_progress').slices[1].unit === undefined, dv('objectives_progress').slices);
  check('D : rapports = 1 il y a deux mois, 3 ce mois ; celui d’il y a 6 mois est ignoré', sameNums(s1(dv('reports_month_6m')), [0, 0, 0, 1, 0, 3]), s1(dv('reports_month_6m')));
  check('D : marge brute = coût moyen retiré pour son propre produit (992), pas pour celui d’une autre société (800)', sameNums(s1(dv('business_margin_6m')), marginByMonth), [s1(dv('business_margin_6m')), marginByMonth]);
  check('D : questions à l’assistant = 3 aujourd’hui, 2 anciennes d’hier (sans auteur), 1 d’avant-hier ; ni l’assistant, ni une autre personne, ni plus de 7 jours', sameNums(s1(dv('ai_questions_7d')), [0, 0, 0, 0, 1, 2, 3]), s1(dv('ai_questions_7d')));
  check('D : aucun graphique vide', cd.list.filter((x) => x.empty).length === 0, cd.list.filter((x) => x.empty).map((x) => x.id));
  const ovD = await overview(D.token);
  check('D : chaque graphique a sa carte', hasCard(cd.list, ovD.list).length === 0, hasCard(cd.list, ovD.list));
  const caLast = await getCharts(A.token);
  check('les graphiques de A n’ont toujours pas bougé après l’activité de D', sameNums(s1(caLast.by.sales_revenue_6m), [0, 0, 0, 0, 1500, 540]) && caLast.by.suppliers_top.empty && sameParts(parts(caLast.by.products_stock_state), [['out', 1], ['low', 1], ['ok', 1], ['untracked', 1]]), s1(caLast.by.sales_revenue_6m));

  await db.end();
  console.log(`\n${passes} ok, ${failures} échec(s)`);
  process.exit(failures ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
