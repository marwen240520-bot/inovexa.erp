// Phase 7 : les statistiques ventes / commandes / factures, les totaux par client et par fournisseur ne chargent plus toutes les
// lignes en mémoire — la base les calcule. Ces contrôles prouvent que le résultat est EXACTEMENT celui de l'ancien calcul
// (liste complète, puis addition en mémoire), recalculé ici avec les anciennes formules sur les listes renvoyées par l'API,
// y compris aux bornes (premier instant du mois, dernière seconde du mois précédent, 1er janvier…), pour plusieurs sociétés.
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
const PASSWORD = 'Essai#2026ok';
const near = (a, b) => Math.abs(Number(a) - Number(b)) < 1e-6;
const sameObject = (got, want) => Object.keys(want).every((k) => (typeof want[k] === 'number' ? near(got[k], want[k]) : got[k] === want[k])) && Object.keys(got).sort().join() === Object.keys(want).sort().join();

// ── Anciennes formules (référence) : elles travaillent sur la liste complète renvoyée par l'API ──
const refSales = (rows) => {
  const total = rows.reduce((s, r) => s + (Number(r.total) || 0), 0);
  return { total: rows.length, totalAmount: total, averageAmount: rows.length > 0 ? total / rows.length : 0,
    paid: rows.filter((r) => r.status === 'paid' || r.status === 'completed').length, pending: rows.filter((r) => r.status === 'pending').length, cancelled: rows.filter((r) => r.status === 'cancelled').length };
};
const refOrders = (rows) => ({
  total: rows.length, pending: rows.filter((o) => o.status === 'pending').length, processing: rows.filter((o) => o.status === 'processing').length,
  delivered: rows.filter((o) => o.status === 'delivered').length, cancelled: rows.filter((o) => o.status === 'cancelled').length, totalAmount: rows.reduce((s, o) => s + (Number(o.total) || 0), 0),
});
// Le calendrier des statistiques de factures est celui de la SOCIÉTÉ (son fuseau horaire, v18.6) : ni celui du serveur, ni celui de la
// machine qui fait tourner ce test. Le test ne dépend donc plus du fuseau de la machine (la CI tourne en UTC ; un poste en Tunisie, en UTC+1).
// Année, mois, jour et heure MURALE d'un instant dans un fuseau (mois de 0 à 11, comme Date).
const zoneParts = (date, zone) => {
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-US', { timeZone: zone, hourCycle: 'h23', year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric', second: 'numeric' })
    .formatToParts(date).filter((x) => x.type !== 'literal').map((x) => [x.type, Number(x.value)]));
  return { year: p.year, month: p.month - 1, day: p.day, hour: p.hour, minute: p.minute, second: p.second };
};
// Instant dont l'heure murale dans le fuseau est (y, m, d, h, mi, s) ; m et d peuvent déborder (d = 0 : dernier jour du mois précédent, m = 12 : janvier suivant).
const inZone = (zone, y, m, d, h = 12, mi = 0, s = 0) => {
  const wall = Date.UTC(y, m, d, h, mi, s);
  const offsetAt = (t) => { const z = zoneParts(new Date(t), zone); return Date.UTC(z.year, z.month, z.day, z.hour, z.minute, z.second) - Math.floor(t / 1000) * 1000; };
  return new Date(wall - offsetAt(wall - offsetAt(wall)));
};
let ZONE = null; // fuseau de la société S, lu dans son profil (GET /company/profile › timeZone)
const refInvoices = (rows, zone) => {
  const sum = (list) => list.reduce((s, i) => s + (Number(i.amount) || 0), 0);
  const now = zoneParts(new Date(), zone), year = now.year, month = now.month, quarter = Math.floor(month / 3);
  const at = (i) => (i.createdAt ? zoneParts(new Date(i.createdAt), zone) : null);
  const totalAmount = sum(rows), paidAmount = sum(rows.filter((i) => i.status === 'paid'));
  return {
    total: rows.length, paid: rows.filter((i) => i.status === 'paid').length, pending: rows.filter((i) => i.status !== 'paid').length,
    totalAmount, paidAmount, pendingAmount: totalAmount - paidAmount, totalTax: rows.reduce((s, i) => s + (Number(i.taxAmount) || 0), 0),
    debitTotal: sum(rows.filter((i) => i.type === 'debit')), creditTotal: sum(rows.filter((i) => i.type === 'credit')),
    monthlyTotal: sum(rows.filter((i) => at(i) && at(i).month === month && at(i).year === year)),
    quarterlyTotal: sum(rows.filter((i) => at(i) && Math.floor(at(i).month / 3) === quarter && at(i).year === year)),
    yearlyTotal: sum(rows.filter((i) => at(i) && at(i).year === year)),
  };
};

// Instants saisis : l'heure murale est celle de la société (ZONE). Les colonnes « createdAt » (timestamp sans fuseau) se lisent et s'écrivent à
// l'heure de la machine, la même pour le serveur et pour ce test : pgLocal écrit donc l'heure murale de la machine, qui redonne le même instant.
const local = (y, m, d, h = 12, mi = 0, s = 0) => inZone(ZONE, y, m, d, h, mi, s);
const pgLocal = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')} ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}:${String(d.getSeconds()).padStart(2, '0')}`;

(async () => {
  const db = new Client({ connectionString: process.env.SUPER_DATABASE_URL || process.env.DATABASE_URL });
  await db.connect();
  const signUp = async (email, companyName) => {
    const r = await call('POST', '/auth/register', { body: { name: 'Sami Trabelsi', companyName, email, phone: '22 535 181', password: PASSWORD, sector: 'commerce', acceptTerms: true } });
    if (r.status !== 201) throw new Error(`inscription ${email} : ${r.status} ${JSON.stringify(r.body)}`);
    return { token: r.body.access_token, id: r.body.user.id };
  };
  const S = await signUp('stats-s@test.tn', 'Société Stats S');
  const T = await signUp('stats-t@test.tn', 'Société Stats T (vide)');
  const U = await signUp('stats-u@test.tn', 'Société Stats U (autre société)');

  // Fuseau de la société S (sans pays : celui de la Tunisie) : lu dans son profil, comme le fait l'interface.
  const profile = await call('GET', '/company/profile', { token: S.token });
  ZONE = profile.body && profile.body.timeZone;
  check('le profil de la société S donne son fuseau horaire (nom IANA)', profile.status === 200 && typeof ZONE === 'string' && ZONE.length > 0 && zoneParts(new Date(), ZONE).year > 2000, profile.body);
  if (!ZONE) throw new Error('fuseau de la société introuvable : suite interrompue');
  const now = zoneParts(new Date(), ZONE), Y = now.year, M = now.month; // année et mois EN COURS dans le calendrier de la société
  const q0 = Math.floor(M / 3) * 3; // premier mois du trimestre en cours
  const sale = (u, total, status, at, client) => db.query(`INSERT INTO sales ("userId","productId","clientName",quantity,"unitPrice",total,status,"createdAt") VALUES ($1,1,$5,1,$2,$2,$3,$4)`, [u, total, status, pgLocal(at), client ?? null]);
  const order = (u, total, status, at) => db.query(`INSERT INTO orders ("userId",quantity,"unitPrice",total,status,"createdAt") VALUES ($1,1,$2,$2,$3,$4)`, [u, total, status, pgLocal(at)]);
  let n = 0;
  const invoice = (u, amount, tax, status, type, at) => db.query(`INSERT INTO invoices ("userId","operationNumber",reference,amount,"taxAmount",status,type,"createdAt") VALUES ($1,$2,$2,$3,$4,$5,$6,$7)`, [u, `ST-${u}-${++n}`, amount, tax, status, type, pgLocal(at)]);

  // ═════════════ Ventes ═════════════
  console.log('\n— Ventes : /sales/stats = ancien calcul sur /sales —');
  for (const [t, st] of [[10.5, 'completed'], [20.25, 'paid'], [7.125, 'pending'], [99.999, 'cancelled'], [0, 'completed'], [1234567.891, 'paid'], [3.333, 'pending'], [0.005, 'completed'], [5, 'weird-status']]) await sale(S.id, t, st, local(Y, M, 3));
  await sale(U.id, 1000, 'completed', local(Y, M, 3)); // autre société : ne doit rien changer chez S
  let list = await call('GET', '/sales', { token: S.token });
  let stats = await call('GET', '/sales/stats', { token: S.token });
  check('liste des ventes : 9 lignes (celles de S seulement)', list.status === 200 && list.body.length === 9, list.body.length);
  check('statistiques de ventes identiques à l’ancien calcul (9 ventes, 6 statuts, décimales)', stats.status === 200 && sameObject(stats.body, refSales(list.body)), { got: stats.body, want: refSales(list.body) });
  check('« completed » compte comme payée, « weird-status » dans aucune catégorie', stats.body.paid === 5 && stats.body.pending === 2 && stats.body.cancelled === 1, stats.body);
  check('moyenne = total / nombre', near(stats.body.averageAmount, stats.body.totalAmount / 9), stats.body);
  stats = await call('GET', '/sales/stats', { token: T.token });
  check('société sans vente : zéros, moyenne 0 (pas de NaN)', stats.status === 200 && sameObject(stats.body, { total: 0, totalAmount: 0, averageAmount: 0, paid: 0, pending: 0, cancelled: 0 }), stats.body);

  // ═════════════ Commandes ═════════════
  console.log('\n— Commandes : /orders/stats = ancien calcul sur /orders —');
  for (const [t, st] of [[10, 'pending'], [20.5, 'processing'], [30.25, 'delivered'], [40, 'cancelled'], [50, 'pending'], [60.125, 'shipped']]) await order(S.id, t, st, local(Y, M, 3));
  await order(U.id, 999, 'pending', local(Y, M, 3));
  list = await call('GET', '/orders', { token: S.token });
  stats = await call('GET', '/orders/stats', { token: S.token });
  check('statistiques de commandes identiques à l’ancien calcul (6 lignes, 5 statuts)', stats.status === 200 && list.body.length === 6 && sameObject(stats.body, refOrders(list.body)), { got: stats.body, want: refOrders(list.body) });
  stats = await call('GET', '/orders/stats', { token: T.token });
  check('société sans commande : zéros', stats.status === 200 && sameObject(stats.body, { total: 0, pending: 0, processing: 0, delivered: 0, cancelled: 0, totalAmount: 0 }), stats.body);

  // ═════════════ Factures (ancien module) ═════════════
  console.log('\n— Factures : /invoices/stats = ancien calcul, bornes du mois, du trimestre et de l’année comprises —');
  const firstOfMonth = local(Y, M, 1, 0, 0, 0);
  const lastSecondPrevMonth = local(Y, M, 0, 23, 59, 59);
  const lastSecondOfMonth = local(Y, M + 1, 0, 23, 59, 59);
  const firstOfNextMonth = local(Y, M + 1, 1, 0, 0, 0);
  const firstOfQuarter = local(Y, q0, 1, 0, 0, 0);
  const lastSecondPrevQuarter = local(Y, q0, 0, 23, 59, 59);
  const firstOfYear = local(Y, 0, 1, 0, 0, 0);
  const lastSecondPrevYear = local(Y - 1, 11, 31, 23, 59, 59);
  const cases = [
    [100.1, 19.01, 'paid', 'debit', local(Y, M, 10)], [200.2, 38.02, 'pending', 'debit', local(Y, M, 11)], [50.05, 9.5, 'overdue', 'credit', local(Y, M, 12)],
    [11.11, 2.11, 'paid', 'credit', firstOfMonth], [22.22, 4.22, 'pending', 'debit', lastSecondPrevMonth], [33.33, 6.33, 'paid', 'debit', lastSecondOfMonth],
    [44.44, 8.44, 'pending', 'credit', firstOfNextMonth], [55.55, 10.55, 'paid', 'debit', firstOfQuarter], [66.66, 12.66, 'paid', 'debit', lastSecondPrevQuarter],
    [77.77, 14.77, 'pending', 'debit', firstOfYear], [88.88, 16.88, 'paid', 'credit', lastSecondPrevYear], [99.99, 18.99, 'paid', 'other', local(Y - 2, 5, 5)],
    [1000.01, 190.01, 'paid', 'debit', local(Y, M, 20)],
  ];
  for (const c of cases) await invoice(S.id, ...c);
  await invoice(U.id, 5000, 950, 'paid', 'debit', local(Y, M, 10));
  list = await call('GET', '/invoices', { token: S.token });
  stats = await call('GET', '/invoices/stats', { token: S.token });
  const wantInv = refInvoices(list.body, ZONE);
  check('13 factures de S (celles de U exclues)', list.status === 200 && list.body.length === 13, list.body.length);
  check('statistiques de factures identiques à l’ancien calcul (12 champs)', stats.status === 200 && sameObject(stats.body, wantInv), { got: stats.body, want: wantInv });
  // Attendu recalculé À PARTIR DES INSTANTS saisis (pas de la liste) : il ne dépend donc pas du mois où le test tourne
  // (en janvier, avril, juillet ou octobre, le 1er du mois est aussi le 1er du trimestre, voire de l'année).
  const sumWhere = (inRange) => cases.filter((c) => inRange(c[4])).reduce((s, c) => s + c[0], 0);
  const wantMonth = sumWhere((d) => d >= firstOfMonth && d < firstOfNextMonth);
  const wantQuarter = sumWhere((d) => d >= firstOfQuarter && d < local(Y, q0 + 3, 1, 0, 0, 0));
  const wantYear = sumWhere((d) => d >= firstOfYear && d < local(Y + 1, 0, 1, 0, 0, 0));
  check('mois en cours : bornes comprises (1er instant, dernière seconde), voisines exclues', near(stats.body.monthlyTotal, wantMonth), { got: stats.body.monthlyTotal, want: wantMonth });
  check('trimestre en cours : bornes comprises, trimestre précédent exclu', near(stats.body.quarterlyTotal, wantQuarter), { got: stats.body.quarterlyTotal, want: wantQuarter });
  check('année en cours : 1er janvier compris, dernière seconde de l’an passé exclue', near(stats.body.yearlyTotal, wantYear), { got: stats.body.yearlyTotal, want: wantYear });
  check('reste à encaisser = total − payé', near(stats.body.pendingAmount, stats.body.totalAmount - stats.body.paidAmount), stats.body);
  stats = await call('GET', '/invoices/stats', { token: T.token });
  check('société sans facture : zéros', stats.status === 200 && Object.values(stats.body).every((v) => v === 0), stats.body);

  // ═════════════ Totaux par client / par fournisseur (page de 50 lignes) ═════════════
  console.log('\n— Clients et fournisseurs : le total d’une page = le total de la liste complète —');
  for (const nm of ['Alpha', 'Bêta', 'Gamma', 'Delta', 'Epsilon', 'Zêta']) await call('POST', '/clients', { token: S.token, body: { name: nm, email: `${nm.toLowerCase().replace(/[^a-z]/g, '')}@x.tn` } });
  await call('POST', '/clients', { token: S.token, body: { name: 'alpha', email: 'alpha2@x.tn' } }); // même nom, autre casse : même total
  const spend = [['Alpha', 100, 'completed'], ['ALPHA', 50.5, 'paid'], ['Alpha', 70, 'cancelled'], ['bêta', 30.25, 'completed'], ['Gamma', 12, 'pending'], ['Inconnu', 999, 'completed']];
  for (const [nm, t, st] of spend) await sale(S.id, t, st, local(Y, M, 4), nm);
  const full = await call('GET', '/clients', { token: S.token });
  const byId = new Map(full.body.map((c) => [c.id, Number(c.totalSpent)]));
  const pages = [];
  for (let off = 0; off < full.body.length; off += 3) pages.push(...(await call('GET', `/clients?limit=3&offset=${off}`, { token: S.token })).body.items);
  check('7 clients, 3 pages de 3 lignes : toutes les lignes retrouvées', full.body.length === 7 && pages.length === 7, { full: full.body.length, pages: pages.length });
  check('chaque ligne paginée porte le MÊME total dépensé que la liste complète', pages.every((c) => near(c.totalSpent, byId.get(c.id))), pages.map((c) => [c.name, c.totalSpent, byId.get(c.id)]));
  const alpha = full.body.filter((c) => c.name.toLowerCase() === 'alpha');
  check('« Alpha » et « alpha » partagent le total (150,5 : annulée exclue, casse ignorée)', alpha.length === 2 && alpha.every((c) => near(c.totalSpent, 150.5)), alpha.map((c) => c.totalSpent));
  const found = await call('GET', '/clients?limit=50&search=gam', { token: S.token });
  check('recherche paginée : « Gamma » avec son total (pending compte, 12)', found.body.items.length === 1 && near(found.body.items[0].totalSpent, 12), found.body);
  check('client sans vente : total 0', near(pages.find((c) => c.name === 'Epsilon').totalSpent, 0), pages.map((c) => [c.name, c.totalSpent]));

  const prod = await call('POST', '/products', { token: S.token, body: { name: 'Article de test', sku: 'ST-1', price: 10, quantity: 0 } });
  const purchase = (u, total, status, supplier) => db.query(`INSERT INTO purchases ("userId","productId","supplierName",quantity,"unitPrice",total,status) VALUES ($1,$5,$4,1,$2,$2,$3)`, [u, total, status, supplier, prod.body.id]);
  for (const nm of ['Fourn A', 'Fourn B', 'Fourn C']) await call('POST', '/suppliers', { token: S.token, body: { name: nm, email: `${nm.replace(/\W/g, '').toLowerCase()}@x.tn` } });
  for (const [nm, t, st] of [['Fourn A', 40, 'received'], ['FOURN A', 10.5, 'pending'], ['Fourn A', 5, 'cancelled'], ['Fourn B', 7.75, 'received']]) await purchase(S.id, t, st, nm);
  const fullS = await call('GET', '/suppliers', { token: S.token });
  const pagesS = [];
  for (let off = 0; off < fullS.body.length; off += 2) pagesS.push(...(await call('GET', `/suppliers?limit=2&offset=${off}`, { token: S.token })).body.items);
  const sById = new Map(fullS.body.map((s) => [s.id, Number(s.totalPurchases)]));
  check('3 fournisseurs retrouvés en pages de 2', fullS.body.length === 3 && pagesS.length === 3, { full: fullS.body.length, pages: pagesS.length });
  check('chaque fournisseur paginé porte le MÊME total d’achats que la liste complète', pagesS.every((s) => near(s.totalPurchases, sById.get(s.id))), pagesS.map((s) => [s.name, s.totalPurchases, sById.get(s.id)]));
  check('« Fourn A » : 40 + 10,5 (annulé exclu, casse ignorée) ; « Fourn C » : 0', near(pagesS.find((s) => s.name === 'Fourn A').totalPurchases, 50.5) && near(pagesS.find((s) => s.name === 'Fourn C').totalPurchases, 0), pagesS.map((s) => [s.name, s.totalPurchases]));

  // ═════════════ Isolation ═════════════
  console.log('\n— Isolation entre sociétés —');
  const u1 = await call('GET', '/sales/stats', { token: U.token });
  check('la société U ne voit que sa vente (1000) : rien de S', u1.body.total === 1 && near(u1.body.totalAmount, 1000), u1.body);
  const u2 = await call('GET', '/invoices/stats', { token: U.token });
  check('la société U ne voit que sa facture (5000)', u2.body.total === 1 && near(u2.body.totalAmount, 5000), u2.body);

  await db.end();
  console.log(`\n${passes} réussis, ${failures} échecs`);
  process.exit(failures ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
