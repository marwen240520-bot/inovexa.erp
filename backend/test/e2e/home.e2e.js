// Accueil unique (GET /home/overview, GET /home/activity) sur une VRAIE base : schéma créé par les migrations, RLS actif avec E2E_RLS=1.
//  1. les 79 indicateurs s'exécutent sur le vrai schéma (une colonne fausse = un indicateur vide) et donnent les bonnes valeurs ;
//  2. isolation entre sociétés ; 3. modules fermés = indicateurs absents ; 4. droits des membres d'équipe ; 5. activité par période.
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

  await db.end();
  console.log(`\n${passes} ok, ${failures} échec(s)`);
  process.exit(failures ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
