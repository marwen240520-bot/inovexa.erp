// Parcours de bout en bout : achat → réception → facture fournisseur → règlements ; devis → bon de livraison → facture → règlements
// → avoir → imputation ; caisse ; dépense. À la fin, les INVARIANTS entre modules sont vérifiés à la valeur près :
//   · chaque écriture et la balance sont équilibrées ;
//   · le stock : somme des mouvements = quantité du produit = somme des dépôts ; valeur du stock (CMUP) = solde du compte 370 ;
//   · clients (411) = balance âgée clients = reste dû des factures ; fournisseurs (401) = balance âgée fournisseurs ;
//   · trésorerie (512 banque, 531 caisse) = règlements, ventes de caisse et dépenses ;
//   · TVA collectée et déductible = somme des pièces.
// Puis les modules de SECTEUR : le brouillon de facture créé depuis un module (loyer, mission) est validé, réglé, et se retrouve
// dans la comptabilité ; les mouvements de stock des secteurs laissent le stock cohérent.
const { Client } = require('pg');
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
const near = (a, b, eps = 0.0006) => Math.abs(Number(a) - Number(b)) <= eps;
const PASSWORD = 'Essai#2026ok';
const today = new Date().toISOString().slice(0, 10);
const LEGAL = { legalName: 'Société Flux SARL', legalForm: 'SARL', taxId: '1234567X/A/M/000', tradeRegister: 'B1234562020', address: '12 rue de Carthage', city: 'Tunis', postalCode: '1000', bankName: 'BIAT', bankAccount: '08 006 0123456789012 34', shareCapital: 10000, phone: '71000000', email: 'contact@flux.tn' };

(async () => {
  const db = new Client({ connectionString: process.env.SUPER_DATABASE_URL || process.env.DATABASE_URL });
  await db.connect();
  const signUp = async (email, companyName, sector) => {
    const r = await call('POST', '/auth/register', { body: { name: 'Sami Trabelsi', companyName, email, phone: '22 535 181', password: PASSWORD, sector, acceptTerms: true } });
    if (r.status !== 201) throw new Error(`inscription ${email} : ${r.status} ${JSON.stringify(r.body)}`);
    const t = r.body.access_token;
    const c = await call('PUT', '/company', { token: t, body: { ...LEGAL, legalName: companyName } });
    if (c.status !== 200) throw new Error(`société ${email} : ${c.status} ${JSON.stringify(c.body)}`);
    return { token: t, id: r.body.user.id };
  };
  /** Solde d'un compte, sur toute la période : { debit, credit, net = débit − crédit }. */
  const ledger = async (tok) => {
    const tb = await call('GET', '/accounting/trial-balance?from=2000-01-01&to=2100-12-31', { token: tok });
    const row = (code) => { const a = (tb.body.accounts || []).find((x) => x.code === code); const debit = Number(a?.debit || 0), credit = Number(a?.credit || 0); return { debit, credit, net: Math.round((debit - credit) * 1000) / 1000 }; };
    return { tb: tb.body, row };
  };
  const allBalanced = async (tok) => {
    const j = await call('GET', '/accounting/journal?from=2000-01-01&to=2100-12-31&limit=1000', { token: tok });
    const bad = (j.body.entries || []).filter((e) => !near(e.totalDebit, e.totalCredit) || !near(e.lines.reduce((s, l) => s + l.debit, 0), e.lines.reduce((s, l) => s + l.credit, 0)) || !near(e.totalDebit, e.lines.reduce((s, l) => s + l.debit, 0)));
    return { n: (j.body.entries || []).length, bad: bad.map((e) => e.number), entries: j.body.entries || [] };
  };

  // ═══════════════════════════════════════════════════════════════════════════
  // PARTIE 1 — Société de négoce : tout le cycle, avec les invariants à la fin
  // ═══════════════════════════════════════════════════════════════════════════
  const F = await signUp('flux-core@test.tn', 'Société Flux SARL', 'commerce');
  const t = F.token;
  const api = (m, p, body) => call(m, p, { token: t, body });
  console.log('\n— Données de base —');
  const mk = async (body) => (await api('POST', '/products', body)).body;
  const chair = await mk({ name: 'Chaise', sku: 'CH-1', price: 100, quantity: 0, vatRate: 19 });
  const table = await mk({ name: 'Table', sku: 'TB-1', price: 300, quantity: 0, vatRate: 19 });
  const svc = await mk({ name: 'Livraison', sku: 'SV-1', price: 20, quantity: 0, vatRate: 19, isStockable: false });
  const client = (await api('POST', '/clients', { name: 'Client Flux', email: 'cf@client.tn', phone: '22000000', address: '5 avenue Habib Bourguiba', taxId: '7654321B', paymentTermsDays: 30 })).body;
  const supplier = (await api('POST', '/suppliers', { name: 'Bois SARL', email: 'bois@fourn.tn', phone: '23000000', address: 'Zone industrielle', taxId: '1111111A' })).body;
  check('produits, client et fournisseur créés', chair.id && table.id && svc.id && client.id && supplier.id, [chair, table, svc, client, supplier]);

  console.log('\n— Apport en capital (trésorerie de départ) —');
  let r = await api('POST', '/accounting/entries', { date: today, label: 'Apport en capital', lines: [{ accountCode: '512', debit: 20000 }, { accountCode: '101', credit: 20000 }] });
  check('écriture manuelle équilibrée : banque 20 000 / capital 20 000', r.status === 201, r);

  console.log('\n— Achat : bon de commande → réception → facture fournisseur → règlements —');
  r = await api('POST', '/documents', { type: 'purchase_order', partyId: supplier.id, lines: [{ productId: chair.id, quantity: 50, unitPriceHT: 40 }, { productId: table.id, quantity: 10, unitPriceHT: 150 }] });
  const po = r.body;
  check('bon de commande : HT 3500, TVA 665, TTC 4165', near(po.totalHT, 3500) && near(po.totalVat, 665) && near(po.totalTTC, 4165), po);
  await api('POST', `/documents/${po.id}/validate`);
  r = await api('POST', `/documents/${po.id}/convert`, { to: 'goods_receipt' });
  const br = r.body;
  r = await api('POST', `/documents/${br.id}/validate`);
  check('réception validée : stock 50 / 10 au coût 40 / 150', r.status === 201, r);
  let prods = (await api('GET', '/products')).body;
  const P = (id) => prods.find((p) => p.id === id);
  check('quantités reçues et coût moyen', near(P(chair.id).quantity, 50) && near(P(table.id).quantity, 10) && near(P(chair.id).avgCost, 40) && near(P(table.id).avgCost, 150), prods.map((p) => [p.name, p.quantity, p.avgCost]));
  let L = await ledger(t);
  check('la réception seule n’écrit rien en comptabilité (370 vide) : le stock est en avance sur les livres jusqu’à la facture', L.row('370').net === 0 && L.row('401').net === 0, [L.row('370'), L.row('401')]);
  r = await api('POST', `/documents/${br.id}/convert`, { to: 'supplier_invoice' });
  const ff = r.body;
  r = await api('POST', `/documents/${ff.id}/validate`);
  check('facture fournisseur : net à payer 4166 (timbre 1)', r.status === 201 && near(r.body.netToPay, 4166) && r.body.paymentStatus === 'unpaid', r.body);
  L = await ledger(t);
  check('écriture d’achat : 370 débit 3500, TVA déductible 665, timbre 647 : 1, fournisseurs 401 crédit 4166',
    near(L.row('370').debit, 3500) && near(L.row('4366').debit, 665) && near(L.row('647').debit, 1) && near(L.row('401').credit, 4166), [L.row('370'), L.row('4366'), L.row('647'), L.row('401')]);
  r = await api('POST', `/documents/${ff.id}/payments`, { amount: 2000, method: 'transfer', reference: 'VIR-1' });
  check('premier règlement 2000 (partiel)', r.status === 201 && r.body.document.paymentStatus === 'partial' && near(r.body.document.balanceDue, 2166), r.body);
  r = await api('POST', `/documents/${ff.id}/payments`, { amount: 2166, method: 'transfer', reference: 'VIR-2' });
  check('second règlement 2166 : facture soldée', r.status === 201 && r.body.document.paymentStatus === 'paid' && near(r.body.document.balanceDue, 0), r.body);
  r = await api('POST', `/documents/${ff.id}/payments`, { amount: 1, method: 'cash' });
  check('règlement d’une facture soldée refusé (400)', r.status === 400, r);
  // Seconde facture fournisseur, un service (non stocké), laissée impayée.
  r = await api('POST', '/documents', { type: 'supplier_invoice', partyId: supplier.id, lines: [{ productId: svc.id, quantity: 1, unitPriceHT: 200 }] });
  const ff2 = r.body;
  r = await api('POST', `/documents/${ff2.id}/validate`);
  check('facture fournisseur de service : HT 200, TVA 38, timbre 1 → 239, impayée', r.status === 201 && near(r.body.netToPay, 239) && r.body.paymentStatus === 'unpaid', r.body);

  console.log('\n— Vente : devis → bon de livraison → facture → règlements —');
  r = await api('POST', '/documents', { type: 'quote', partyId: client.id, lines: [{ productId: chair.id, quantity: 20 }, { productId: table.id, quantity: 3 }, { productId: svc.id, quantity: 1 }] });
  const quote = r.body;
  check('devis : HT 2920, TVA 554,8, TTC 3474,8', near(quote.totalHT, 2920) && near(quote.totalVat, 554.8) && near(quote.totalTTC, 3474.8), quote);
  await api('POST', `/documents/${quote.id}/validate`);
  await api('POST', `/documents/${quote.id}/accept`);
  r = await api('POST', `/documents/${quote.id}/convert`, { to: 'delivery_note' });
  const bl = r.body;
  r = await api('POST', `/documents/${bl.id}/validate`);
  check('bon de livraison validé', r.status === 201 && r.body.status === 'delivered', r.body);
  prods = (await api('GET', '/products')).body;
  check('stock après livraison : 30 chaises, 7 tables', near(P(chair.id).quantity, 30) && near(P(table.id).quantity, 7), prods.map((p) => [p.name, p.quantity]));
  L = await ledger(t);
  check('la livraison seule n’écrit rien : le coût des ventes n’est constaté qu’à la facture', L.row('607').net === 0 && L.row('411').net === 0, [L.row('607'), L.row('411')]);
  r = await api('POST', `/documents/${bl.id}/convert`, { to: 'invoice' });
  const fa1 = r.body;
  r = await api('POST', `/documents/${fa1.id}/validate`);
  check('facture : net à payer 3475,8 (timbre 1)', r.status === 201 && near(r.body.netToPay, 3475.8), r.body);
  L = await ledger(t);
  check('écriture de vente : 411 débit 3475,8 ; 701 crédit 2900 ; 706 crédit 20 ; TVA collectée 554,8 ; timbre 4368 : 1',
    near(L.row('411').debit, 3475.8) && near(L.row('701').credit, 2900) && near(L.row('706').credit, 20) && near(L.row('4367').credit, 554.8) && near(L.row('4368').credit, 1), [L.row('411'), L.row('701'), L.row('706'), L.row('4367'), L.row('4368')]);
  check('coût des ventes 607 = 20 × 40 + 3 × 150 = 1250, sorti du compte 370', near(L.row('607').debit, 1250) && near(L.row('370').credit, 1250), [L.row('607'), L.row('370')]);
  r = await api('POST', `/documents/${fa1.id}/payments`, { amount: 3000, method: 'transfer', reference: 'VIR-C1' });
  check('encaissement 3000 par virement', r.status === 201 && near(r.body.document.balanceDue, 475.8), r.body);
  r = await api('POST', `/documents/${fa1.id}/payments`, { amount: 475.8, method: 'cash' });
  check('encaissement 475,80 en espèces : facture soldée', r.status === 201 && r.body.document.paymentStatus === 'paid', r.body);

  console.log('\n— Avoir (retour de 2 chaises) et seconde facture —');
  const lineChair = fa1.lines.find((l) => l.productId === chair.id);
  r = await api('POST', `/documents/${fa1.id}/convert`, { to: 'credit_note', creditLines: [{ lineId: lineChair.id, quantity: 2 }] });
  const cn = r.body;
  check('avoir : HT 200, TVA 38, TTC 238, pas de timbre', r.status === 201 && near(cn.totalHT, 200) && near(cn.totalVat, 38) && near(cn.netToPay, 238) && near(cn.stampDuty, 0), cn);
  r = await api('POST', `/documents/${cn.id}/validate`);
  check('avoir validé', r.status === 201, r.body);
  prods = (await api('GET', '/products')).body;
  check('2 chaises reviennent en stock (32)', near(P(chair.id).quantity, 32), P(chair.id).quantity);
  r = await api('POST', '/documents', { type: 'invoice', partyId: client.id, lines: [{ productId: chair.id, quantity: 5 }] });
  const fa2 = r.body;
  check('seconde facture : HT 500, TVA 95, timbre 1 → 596', near(fa2.totalHT, 500) && near(fa2.netToPay, 596), fa2);
  r = await api('POST', `/documents/${fa2.id}/validate`);
  prods = (await api('GET', '/products')).body;
  check('sa validation sort 5 chaises du stock (27)', r.status === 201 && near(P(chair.id).quantity, 27), [r.status, P(chair.id).quantity]);
  r = await api('POST', `/documents/${cn.id}/apply`, { invoiceId: fa2.id });
  check('l’avoir de 238 est imputé sur la seconde facture (reste 358)', r.status === 201 && near(r.body.payment.amount, 238), r.body);
  r = await api('POST', `/documents/${fa2.id}/payments`, { amount: 100, method: 'cash' });
  check('acompte de 100 en espèces : reste dû 258', r.status === 201 && near(r.body.document.balanceDue, 258) && r.body.document.paymentStatus === 'partial', r.body);

  console.log('\n— Caisse et dépense —');
  r = await api('POST', '/pos/sessions/open', { openingFloat: 100 });
  check('caisse ouverte', r.status === 201, r.body);
  r = await api('POST', '/pos/checkout', { mode: 'sale', lines: [{ productId: chair.id, quantity: 1 }], paymentMethod: 'cash' });
  check('vente en caisse : 1 chaise à 100 (les prix de caisse sont TTC : 84,034 HT + 15,966 de TVA)', r.status === 201 && near(r.body.total, 100), r.body);
  r = await api('POST', '/pos/sessions/close', { countedCash: 200 });
  check('clôture de caisse sans écart (100 de fond + 100 de ventes)', r.status === 201 && near(r.body.variance, 0), r.body);
  r = await api('POST', '/finance/expenses', { amount: 119, amountHT: 100, taxAmount: 19, taxRate: 19, category: 'Loyer', description: 'Loyer du local', date: today, paymentMethod: 'transfer', vendor: 'SCI Carthage' });
  check('dépense de 119 TTC par virement', r.status === 201 && r.body.journalEntry, r.body);

  // ───────────────────────────── INVARIANTS ─────────────────────────────
  console.log('\n— Invariants : comptabilité —');
  L = await ledger(t);
  const bal = await allBalanced(t);
  check(`les ${bal.n} écritures sont toutes équilibrées (débit = crédit, entête et lignes)`, bal.n >= 12 && bal.bad.length === 0, bal.bad);
  check('la balance générale est équilibrée', L.tb.balanced === true, L.tb.totals);
  check('total des débits = total des crédits = 38 245,60', near(L.tb.totals.debit, 38245.6) && near(L.tb.totals.credit, 38245.6), L.tb.totals);
  check('chaque numéro d’écriture est unique', new Set(bal.entries.map((e) => e.number)).size === bal.n, bal.n);
  const acc = (c) => L.row(c);
  check('411 clients : 3475,8 + 596 − 3000 − 475,8 − 238 (avoir) − 100 = 258', near(acc('411').net, 258), acc('411'));
  check('401 fournisseurs : 4166 + 239 − 2000 − 2166 = 239 dû', near(acc('401').net, -239), acc('401'));
  check('512 banque : 20 000 + 3 000 − 2 000 − 2 166 − 119 = 18 715', near(acc('512').net, 18715), acc('512'));
  check('531 caisse : 475,8 + 100 + 100 = 675,8 (le fond de caisse n’est pas un produit)', near(acc('531').net, 675.8), acc('531'));
  check('701 ventes : 2900 + 500 + 84,034 (caisse HT) − 200 (avoir) = 3284,034 ; 706 services : 20', near(acc('701').net, -3284.034) && near(acc('706').net, -20), [acc('701'), acc('706')]);
  check('607 coût des ventes : 1250 + 200 + 40 − 80 (retour) = 1410', near(acc('607').net, 1410), acc('607'));
  check('616 achats non stockés et loyer : 200 + 100 = 300 ; 647 timbres : 2', near(acc('616').net, 300) && near(acc('647').net, 2), [acc('616'), acc('647')]);
  const vat = (await api('GET', '/accounting/vat?from=2000-01-01&to=2100-12-31')).body;
  check('rapport de TVA : collectée 627,766 (554,8 + 95 + 15,966 de caisse − 38) et déductible 722 (665 + 38 + 19 de dépense)', near(vat.collected.vat, 627.766) && near(vat.deductible.vat, 722), [vat.collected, vat.deductible]);
  check('le rapport de TVA retombe sur le grand livre : collectée = −solde 4367, déductible = solde 4366', near(vat.collected.vat, -acc('4367').net) && near(vat.deductible.vat, acc('4366').net), [vat.collected.vat, acc('4367'), vat.deductible.vat, acc('4366')]);
  check('détail par origine : factures 611,8 + caisse 15,966 ; achats 703 + dépenses 19', near(vat.sources.collected.documents.vat, 611.8) && near(vat.sources.collected.pos.vat, 15.966) && near(vat.sources.deductible.documents.vat, 703) && near(vat.sources.deductible.expenses.vat, 19) && near(vat.sources.deductible.pos.vat, 0), vat.sources);
  check('TVA à payer = 627,766 − 722 : crédit de TVA de 94,234', near(vat.vatCredit, 94.234) && vat.vatPayable === 0, [vat.vatPayable, vat.vatCredit]);
  const inc = (await api('GET', '/accounting/income-statement?from=2000-01-01&to=2100-12-31')).body;
  check('compte de résultat : ventes 3284,034, services 20', near(inc.income.find((a) => a.code === '701')?.amount, 3284.034) && near(inc.income.find((a) => a.code === '706')?.amount, 20), inc.income);

  console.log('\n— Invariants : créances, dettes et règlements —');
  const agingC = (await api('GET', '/documents/reports/aging?side=client')).body;
  const agingS = (await api('GET', '/documents/reports/aging?side=supplier')).body;
  check('balance âgée clients (258) = compte 411', near(agingC.totals.total, 258) && near(agingC.totals.total, acc('411').net), [agingC.totals, acc('411')]);
  check('balance âgée fournisseurs (239) = compte 401', near(agingS.totals.total, 239) && near(agingS.totals.total, -acc('401').net), [agingS.totals, acc('401')]);
  const docs = (await api('GET', '/documents?limit=200')).body;
  const list = docs.items || docs;
  const dueClients = list.filter((d) => ['invoice'].includes(d.type) && d.status !== 'cancelled' && d.number).reduce((s, d) => s + Number(d.balanceDue || 0), 0);
  check('reste dû des factures clients (258) = compte 411', near(dueClients, 258), dueClients);
  const pays = (await api('GET', '/documents/payments?limit=200')).body;
  const payList = pays.items || pays;
  const byMethod = (m, side) => payList.filter((p) => p.method === m && (side ? p.partyType === side : true) && !p.voidedAt).reduce((s, p) => s + Number(p.amount), 0);
  check('règlements : virements reçus 3000, virements versés 4166, espèces reçues 575,8 (475,8 + 100), avoir imputé 238',
    near(byMethod('transfer', 'client'), 3000) && near(byMethod('transfer', 'supplier'), 4166) && near(byMethod('cash', 'client'), 575.8) && near(byMethod('credit_note'), 238),
    payList.map((p) => [p.method, p.partyType, p.amount]));
  const fin = (await api('GET', `/finance/stats?year=${today.slice(0, 4)}`)).body;
  check('synthèse Finances : créances 258 (= 411) et dépenses 119', near(fin.documents.receivables, 258) && near(fin.totalExpenses, 119), fin.documents);

  console.log('\n— Invariants : stock —');
  const rc = (await api('GET', '/stock/reconcile')).body;
  check('contrôle de cohérence stock produit / dépôts : aucun écart', rc.checked === true && rc.drift.length === 0, rc);
  prods = (await api('GET', '/products')).body;
  check('quantités finales : 26 chaises (50 − 20 + 2 − 5 − 1), 7 tables', near(P(chair.id).quantity, 26) && near(P(table.id).quantity, 7), [P(chair.id).quantity, P(table.id).quantity]);
  const mv = await db.query(`SELECT "productId", SUM(quantity)::float AS total, COUNT(*)::int AS n FROM stock_movements WHERE "userId" = $1 GROUP BY "productId"`, [F.id]);
  const mvOf = (id) => mv.rows.find((x) => x.productId === id);
  check('journal des mouvements : la somme (signée) de chaque produit = sa quantité', near(mvOf(chair.id)?.total, 26) && near(mvOf(table.id)?.total, 7), mv.rows);
  check('le service n’a aucun mouvement de stock', !mvOf(svc.id), mv.rows);
  const run = await db.query(`SELECT "productId", id, quantity::float AS q, "totalAfter"::float AS after FROM stock_movements WHERE "userId" = $1 ORDER BY "productId", id`, [F.id]);
  let drift = [], cur = null, sum = 0;
  for (const m of run.rows) { if (m.productId !== cur) { cur = m.productId; sum = 0; } sum += m.q; if (!near(sum, m.after, 0.001)) drift.push([m.productId, m.id, sum, m.after]); }
  check(`le solde « après mouvement » de chacun des ${run.rows.length} mouvements est exact (cumul = totalAfter)`, drift.length === 0, drift.slice(0, 3));
  const lv = await db.query(`SELECT "productId", SUM(quantity)::float AS q FROM stock_levels WHERE "userId" = $1 GROUP BY "productId"`, [F.id]);
  check('somme des dépôts = quantité du produit', near(lv.rows.find((x) => x.productId === chair.id)?.q, 26) && near(lv.rows.find((x) => x.productId === table.id)?.q, 7), lv.rows);
  const val = (await api('GET', '/stock/valuation')).body;
  check('valeur du stock (CMUP) = 26 × 40 + 7 × 150 = 2090', near(val.totalValue, 2090), val.totalValue);
  check('valeur du stock = solde du compte 370 : le stock et les livres sont d’accord', near(val.totalValue, acc('370').net), [val.totalValue, acc('370')]);
  r = await api('POST', `/documents/${fa1.id}/validate`);
  check('revalider une facture validée est refusé (409), sans nouvelle écriture ni mouvement', r.status === 409, r);
  const after = await allBalanced(t);
  check('… le nombre d’écritures est inchangé', after.n === bal.n, [after.n, bal.n]);

  // ── Rapprochement stock ↔ comptabilité : ce que la comptabilité écrit d'elle-même, et ce qu'elle n'écrit pas ──
  console.log('\n— Rapprochement stock ↔ comptabilité (lecture seule) —');
  const ov = (s, k) => s.origins.find((o) => o.origin === k);
  const stockCheck = async (tok = t) => (await call('GET', '/accounting/stock-check', { token: tok })).body;
  let sc = await stockCheck();
  check('stock-check : valeur du stock 2090 = solde du compte 370 → écart nul, statut « aligned »', sc.stockAccount === '370' && near(sc.stockValue, 2090) && near(sc.accountBalance, 2090) && near(sc.difference, 0) && sc.status === 'aligned' && near(sc.unexplained, 0), sc);
  check('origines : réceptions/livraisons 3500 − 1250 = 2250 (écrites à la facture) ; pièces validées −120 (avoir +80, facture −200) ; caisse −40 ; rien d’ajusté à la main',
    near(ov(sc, 'documents_pending').value, 2250) && near(ov(sc, 'documents_posted').value, -120) && near(ov(sc, 'pos').value, -40) && ov(sc, 'adjustments').movements === 0 && near(sc.unpostedValue, 0), sc.origins);
  check('la somme des mouvements valorisés retombe sur la valeur du stock (aucune réévaluation de coût)', near(sc.origins.reduce((s, o) => s + o.value, 0), sc.stockValue, 0.002), [sc.origins.map((o) => o.value), sc.stockValue]);
  r = await api('POST', '/stock/adjustments', { productId: chair.id, quantity: 4, reason: 'found', note: 'Chaises retrouvées en réserve' });
  check('ajustement manuel : 4 chaises retrouvées', r.status === 201, r.body);
  sc = await stockCheck();
  check('la comptabilité n’écrit RIEN pour un ajustement : stock 2250, compte 370 inchangé (2090), écart 160 = mouvements « jamais écrits »',
    near(sc.stockValue, 2250) && near(sc.accountBalance, 2090) && near(sc.difference, 160) && sc.status === 'differences' && near(sc.unpostedValue, 160) && near(sc.unexplained, 0) && near(ov(sc, 'adjustments').value, 160), sc);
  r = await api('POST', '/documents', { type: 'delivery_note', partyId: client.id, lines: [{ productId: chair.id, quantity: 1 }] });
  const bl2 = r.body;
  r = await api('POST', `/documents/${bl2.id}/validate`);
  check('bon de livraison seul : 1 chaise sort du stock (−40) sans écriture', r.status === 201, r.body);
  sc = await stockCheck();
  check('livraison pas encore facturée : écart 120 ; « unexplained » = −40 (la livraison attend sa facture)', near(sc.stockValue, 2210) && near(sc.difference, 120) && near(sc.unexplained, -40) && near(ov(sc, 'documents_pending').value, 2210), sc);
  r = await api('POST', `/documents/${bl2.id}/convert`, { to: 'invoice' });
  r = await api('POST', `/documents/${r.body.id}/validate`);
  check('livraison facturée', r.status === 201, r.body);
  sc = await stockCheck();
  check('une fois facturée, la livraison est écrite (370 : −40) : écart de nouveau 160 et « unexplained » = 0', near(sc.accountBalance, 2050) && near(sc.difference, 160) && near(sc.unexplained, 0), sc);
  r = await api('POST', '/accounting/entries', { date: today, label: 'Régularisation du stock retrouvé', lines: [{ accountCode: '370', debit: 160, credit: 0 }, { accountCode: '607', debit: 0, credit: 160 }] });
  check('écriture manuelle de régularisation (OD) : 370 débit 160 / 607 crédit 160', r.status === 201, r.body);
  sc = await stockCheck();
  check('après régularisation : écart nul, statut « aligned » ; les 160 passés à la main sont déduits (unexplained = 0)', near(sc.difference, 0) && sc.status === 'aligned' && near(sc.manualEntries, 160) && near(sc.unexplained, 0) && near(sc.stockValue, sc.accountBalance), sc);
  check('le contrôle de cohérence interne du stock reste sans écart', (await api('GET', '/stock/reconcile')).body.drift.length === 0);
  check('toutes les écritures restent équilibrées', (await allBalanced(t)).bad.length === 0 && (await ledger(t)).tb.balanced === true);
  r = await call('GET', '/accounting/stock-check');
  check('stock-check sans connexion : refusé (401)', r.status === 401, r);

  // ═══════════════════════════════════════════════════════════════════════════
  // PARTIE 2 — Modules de secteur → facture → comptabilité
  // ═══════════════════════════════════════════════════════════════════════════
  console.log('\n— Immobilier : loyer → brouillon de facture → validation → règlement → écritures —');
  const RE = await signUp('flux-re@test.tn', 'Foncière Flux', 'realestate');
  const reApi = (m, p, body) => call(m, p, { token: RE.token, body });
  const tenant = (await reApi('POST', '/clients', { name: 'Locataire Mansouri', email: 'loc@client.tn', phone: '22000003', address: '1 rue du Lac', taxId: '7654321B' })).body;
  r = await reApi('POST', '/sector/records/rent', { title: 'Loyer janvier', amount: 800, clientId: tenant.id, status: 'due' });
  const rent = r.body;
  check('loyer saisi (800, dû)', r.status === 201 && rent.status === 'due', r.body);
  r = await reApi('POST', `/sector/records/rent/${rent.id}/invoice`);
  const draft = r.body;
  check('« Facturer » crée un BROUILLON : pas de numéro, aucune écriture', r.status === 200 && draft.documentId > 0, r);
  let LR = await ledger(RE.token);
  check('avant validation : aucune écriture comptable', LR.row('411').net === 0 && LR.row('706').net === 0, [LR.row('411'), LR.row('706')]);
  r = await reApi('POST', `/documents/${draft.documentId}/validate`);
  check('validation par la personne habilitée : numéro attribué, net à payer 953 (800 + TVA 152 + timbre 1)', r.status === 201 && /^FA-/.test(r.body.number) && near(r.body.netToPay, 953), r.body);
  LR = await ledger(RE.token);
  check('écriture de vente : 411 débit 953 ; 706 prestations crédit 800 ; TVA collectée 152 ; timbre 1', near(LR.row('411').net, 953) && near(LR.row('706').net, -800) && near(LR.row('4367').net, -152) && near(LR.row('4368').net, -1), [LR.row('411'), LR.row('706'), LR.row('4367'), LR.row('4368')]);
  r = await reApi('GET', '/sector/reconciliation');
  check('rapprochement du secteur : le loyer facturé correspond au document', r.status === 200 && r.body.checked >= 1 && r.body.issues.length === 0, r.body);
  r = await reApi('POST', `/documents/${draft.documentId}/payments`, { amount: 953, method: 'transfer', reference: 'VIR-LOYER' });
  check('encaissement du loyer : facture soldée', r.status === 201 && r.body.document.paymentStatus === 'paid', r.body);
  LR = await ledger(RE.token);
  check('après règlement : 411 soldé, banque 953', LR.row('411').net === 0 && near(LR.row('512').net, 953), [LR.row('411'), LR.row('512')]);
  check('écritures et balance de la société équilibrées', (await allBalanced(RE.token)).bad.length === 0 && LR.tb.balanced === true, LR.tb.totals);
  r = await reApi('POST', `/sector/records/rent/${rent.id}/invoice`);
  check('un loyer ne se facture qu’une fois (409), aucune seconde écriture', r.status === 409 && (await allBalanced(RE.token)).n === 2, r);

  console.log('\n— Services : mission → facture → règlement partiel —');
  const SV = await signUp('flux-sv@test.tn', 'Conseil Flux', 'services');
  const svApi = (m, p, body) => call(m, p, { token: SV.token, body });
  const cli = (await svApi('POST', '/clients', { name: 'Client Conseil', email: 'cc@client.tn', phone: '22000009', address: '3 rue du Port', taxId: '7654321B' })).body;
  r = await svApi('POST', '/sector/records/engagements', { title: 'Audit', amount: 2500, clientId: cli.id, status: 'confirmed' });
  const eng = r.body;
  r = await svApi('POST', `/sector/records/engagements/${eng.id}/invoice`);
  const eDraft = r.body;
  r = await svApi('POST', `/documents/${eDraft.documentId}/validate`);
  check('mission facturée : 2500 + TVA 475 + timbre 1 = 2976', r.status === 201 && near(r.body.netToPay, 2976), r.body);
  r = await svApi('POST', `/documents/${eDraft.documentId}/payments`, { amount: 1000, method: 'cash' });
  check('acompte de 1000 en espèces : reste 1976', r.status === 201 && near(r.body.document.balanceDue, 1976), r.body);
  const LS = await ledger(SV.token);
  const agS = (await svApi('GET', '/documents/reports/aging?side=client')).body;
  check('411 = 1976 = balance âgée ; caisse 1000', near(LS.row('411').net, 1976) && near(agS.totals.total, 1976) && near(LS.row('531').net, 1000), [LS.row('411'), agS.totals, LS.row('531')]);
  r = await svApi('GET', '/sector/reconciliation');
  check('rapprochement : mission et facture concordent', r.status === 200 && r.body.issues.length === 0, r.body);
  await svApi('PUT', `/sector/records/engagements/${eng.id}`, { amount: 3000 });
  r = await svApi('GET', '/sector/reconciliation');
  check('si le montant de la mission change APRÈS facturation, l’écart est signalé (la facture validée, elle, ne bouge pas)', r.body.issues.some((i) => /Écart/.test(i.problem)) && near((await ledger(SV.token)).row('411').net, 1976), r.body);

  console.log('\n— Restauration : stock d’ouverture et pertes, hors pièces comptables —');
  const RS = await signUp('flux-rs@test.tn', 'Bistrot Flux', 'restaurant');
  const rsApi = (m, p, body) => call(m, p, { token: RS.token, body });
  const tomate = (await rsApi('POST', '/products', { name: 'Tomate', sku: 'TOM-1', price: 3 })).body;
  await rsApi('POST', '/stock/adjustments', { productId: tomate.id, quantity: 50, reason: 'opening', unitCost: 1.5 });
  r = await rsApi('POST', '/sector/records/waste', { title: 'Tomates abîmées', quantity: 5, productId: tomate.id, status: 'recorded' });
  r = await rsApi('POST', `/sector/records/waste/${r.body.id}/stock`, {});
  check('perte : 5 tomates sortent du stock (50 → 45)', r.status === 200 && r.body.direction === 'out', r.body);
  const scR = (await rsApi('GET', '/accounting/stock-check')).body;
  check('stock 67,5 ; compte 370 : 0 (aucune écriture) ; écart 67,5 = stock d’ouverture 75 − perte 7,5, signalé comme « jamais écrit »',
    near(scR.stockValue, 67.5) && near(scR.accountBalance, 0) && near(scR.difference, 67.5) && near(ov(scR, 'opening').value, 75) && near(ov(scR, 'adjustments').value, -7.5) && near(scR.unpostedValue, 67.5) && near(scR.unexplained, 0) && scR.status === 'differences', scR);
  check('le contrôle de cohérence du stock reste sans écart (produit = dépôts = mouvements)', (await rsApi('GET', '/stock/reconcile')).body.drift.length === 0);
  check('le secteur n’a écrit aucune écriture comptable : journal vide, balance équilibrée', (await allBalanced(RS.token)).n === 0 && (await ledger(RS.token)).tb.balanced === true);
  const scOther = (await stockCheck(SV.token));
  check('isolation : une autre société voit ses propres chiffres (services : pas de stock, écart nul)', near(scOther.stockValue, 0) && near(scOther.accountBalance, 0) && scOther.status === 'aligned', scOther);

  await db.end();
  console.log(`\n${passes} ok, ${failures} échec(s)`);
  process.exit(failures ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(2); });
