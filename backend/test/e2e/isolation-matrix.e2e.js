// Phase 3 — matrice d'isolation : « la société B ne peut rien lire ni modifier de ce qui appartient à la société A ».
//  1. LISTES : chaque liste du cœur de l'ERP, lue par B, ne contient aucune donnée de A (marqueur ISOMARK présent dans TOUS les champs texte de A) ;
//  2. FICHES : lecture, modification, changement d'état, suppression et actions (PDF, règlement, validation…) d'une ressource de A par B
//     → 404 (jamais une réponse contenant des données de A, jamais 5xx) ;
//  3. INTÉGRITÉ : après toutes les tentatives de B, les ressources de A sont intactes (même contenu, toujours présentes) ;
//  4. deux sociétés du MÊME secteur (enregistrements des modules sectoriels) ne se voient pas non plus.
// Lancé par run.sh sur une base neuve créée par les migrations (avec E2E_RLS=1 : API en rôle ordinaire soumis à la RLS).
const BASE = process.env.BASE || 'http://127.0.0.1:4101';
let passes = 0, failures = 0;
function check(name, cond, extra) {
  if (cond) { passes++; console.log('  ok  ', name); }
  else { failures++; console.log('  FAIL', name, extra !== undefined ? JSON.stringify(extra).slice(0, 700) : ''); }
}
async function call(method, path, opts = {}) {
  const res = await fetch(BASE + path, {
    method,
    headers: { 'Content-Type': 'application/json', ...(opts.token ? { Authorization: `Bearer ${opts.token}` } : {}) },
    body: opts.body !== undefined ? JSON.stringify(opts.body) : undefined,
  });
  const text = await res.text();
  let body; try { body = JSON.parse(text); } catch { body = text; }
  return { status: res.status, body, text };
}
const PASSWORD = 'Essai#2026ok';
const MARK = 'ISOMARK';
const today = new Date().toISOString().slice(0, 10);

(async () => {
  const signUp = async (email, companyName, sector = 'commerce') => {
    const r = await call('POST', '/auth/register', { body: { name: `Gérant ${MARK}`, companyName, email, phone: '22 535 181', password: PASSWORD, sector, acceptTerms: true } });
    if (r.status !== 201) throw new Error(`inscription ${email} : ${r.status} ${JSON.stringify(r.body)}`);
    return { token: r.body.access_token, id: r.body.user.id };
  };
  const A = await signUp('isomat-a@test.tn', `Société ${MARK} A`);
  // B n'a pas le marqueur dans son nom : toute apparition de ISOMARK dans une réponse destinée à B est une fuite de A.
  const rb = await call('POST', '/auth/register', { body: { name: 'Gérant B', companyName: 'Société B', email: 'isomat-b@test.tn', phone: '22 535 181', password: PASSWORD, sector: 'commerce', acceptTerms: true } });
  const B = { token: rb.body.access_token, id: rb.body.user.id };
  const A2 = await signUp('isomat-a2@test.tn', `Usine ${MARK} A2`, 'manufacturing');
  const rb2 = await call('POST', '/auth/register', { body: { name: 'Gérant B2', companyName: 'Usine B2', email: 'isomat-b2@test.tn', phone: '22 535 181', password: PASSWORD, sector: 'manufacturing', acceptTerms: true } });
  const B2 = { token: rb2.body.access_token, id: rb2.body.user.id };
  check('préparation : deux paires de sociétés connectées', !!(A.token && B.token && A2.token && B2.token));
  const a = (m, p, body) => call(m, p, { token: A.token, body });
  const b = (m, p, body) => call(m, p, { token: B.token, body });

  // Modules optionnels ouverts pour A et B (agenda, logistique, projets…).
  for (const t of [A.token, B.token]) {
    const mods = (await call('GET', '/account/modules', { token: t })).body;
    await call('PUT', '/account/modules', { token: t, body: { modules: (mods.modules || []).map((m) => m.key) } });
  }

  // ── Les données de A : une ressource de chaque type du cœur, tous les champs texte portent le marqueur ──
  console.log('\n— Données de la société A —');
  const mk = async (label, path, body) => {
    const r = await a('POST', path, body);
    const row = r.body && Number.isInteger(r.body.id) ? r.body : r.body && r.body.report && Number.isInteger(r.body.report.id) ? r.body.report : {};
    if (![200, 201].includes(r.status) || !Number.isInteger(row.id)) console.log('  ..   création impossible :', label, r.status, JSON.stringify(r.body).slice(0, 200));
    return row;
  };
  const cli = await mk('client', '/clients', { name: `${MARK} client`, email: 'isomark-c@x.tn', phone: '71 111 111', address: `${MARK} rue` });
  const sup = await mk('fournisseur', '/suppliers', { name: `${MARK} fournisseur`, email: 'isomark-f@x.tn' });
  const cat = await mk('catégorie', '/categories', { name: `${MARK} catégorie` });
  const prod = await mk('produit', '/products', { name: `${MARK} produit`, sku: 'ISOMARK-1', price: 10, quantity: 0, categoryId: cat.id });
  await a('POST', '/stock/adjustments', { productId: prod.id, quantity: 20, reason: 'opening', unitCost: 4 });
  const emp = await mk('salarié', '/employees', { name: `${MARK} salarié`, email: 'isomark-e@x.tn', salary: 1500, status: 'active', createdAt: '2026-01-01' });
  const proj = await mk('projet', '/projects', { name: `${MARK} projet`, description: `${MARK} description` });
  const task = proj.id ? await mk('tâche', `/projects/${proj.id}/tasks`, { title: `${MARK} tâche` }) : {};
  const sale = await mk('vente', '/sales', { productId: prod.id, quantity: 1, unitPrice: 10, clientName: `${MARK} client vente` });
  const purchase = await mk('achat', '/purchases', { productId: prod.id, quantity: 2, unitPrice: 4, supplierName: `${MARK} fournisseur achat` });
  const order = await mk('commande', '/orders', { clientId: cli.id, clientName: cli.name, productId: prod.id, productName: prod.name, quantity: 1, unitPrice: 10 });
  const doc = await mk('devis', '/documents', { type: 'quote', partyId: cli.id, notes: `${MARK} note`, lines: [{ description: `${MARK} ligne`, quantity: 2, unitPriceHT: 50, vatRate: 19 }] });
  const expense = await mk('dépense', '/finance/expenses', { amount: 119, amountHT: 100, taxRate: 19, category: `${MARK} cat`, description: `${MARK} dépense`, date: today, paymentMethod: 'cash', vendor: `${MARK} vendeur` });
  const budget = await mk('budget', '/finance/budgets', { category: `${MARK} budget`, amount: 500, year: new Date().getFullYear() });
  const bank = await mk('compte bancaire', '/finance/accounts', { name: `${MARK} banque` });
  const appt = await mk('rendez-vous', '/appointments', { title: `${MARK} rendez-vous`, startAt: new Date(Date.now() + 864e5).toISOString(), durationMinutes: 30 });
  const obj = await mk('objectif', '/objectives', { title: `${MARK} objectif`, metric: 'revenue', targetValue: 1000, period: 'month' });
  const trp = await mk('transporteur', '/transporteurs', { name: `${MARK} transporteur`, email: 'isomark-t@x.tn', password: PASSWORD, companyName: `${MARK} Trans`, phone: '22 535 181' });
  const shp = await mk('expédition', '/logistics/client/shipments', { clientName: `${MARK} destinataire`, address: `${MARK} adresse`, trackingNumber: 'ISOMARK-TR1' });
  const wh = await mk('dépôt', '/stock/warehouses', { name: `${MARK} dépôt`, code: 'ISO' });
  const pl = await mk('liste de prix', '/crm/price-lists', { name: `${MARK} tarif` });
  const inter = await mk('interaction CRM', '/crm/interactions', { partyType: 'client', partyId: cli.id, kind: 'call', subject: `${MARK} appel`, content: `${MARK} contenu` });
  const entry = await mk('écriture', '/accounting/entries', { date: today, label: `${MARK} écriture`, lines: [{ accountCode: '512', debit: 100 }, { accountCode: '758', credit: 100 }] });
  const account = await mk('compte comptable', '/accounting/accounts', { code: '6099', name: `${MARK} compte`, type: 'expense' });
  const leave = emp.id ? await mk('congé', '/hr/leave-requests', { employeeId: emp.id, kind: 'paid', startDate: '2027-03-01', endDate: '2027-03-02' }) : {};
  const saved = await mk('rapport enregistré', '/reports/saved', { name: `${MARK} rapport`, type: 'sales', data: { note: MARK } });
  await a('POST', '/ia/chat/save', { role: 'user', content: `${MARK} message à l'assistant` });
  const created = { cli, sup, cat, prod, emp, proj, task, sale, purchase, order, doc, expense, budget, bank, appt, obj, trp, shp, wh, pl, inter, entry, account, leave, saved };
  const missing = Object.entries(created).filter(([, v]) => !Number.isInteger(v.id)).map(([k]) => k);
  check('A : une ressource de chaque type du cœur créée (sinon la matrice ne testerait rien)', missing.length === 0, missing);

  // B a aussi ses propres données (la RLS ne doit pas les confondre avec celles de A).
  await b('POST', '/clients', { name: 'Client de B' });
  await b('POST', '/products', { name: 'Produit de B', sku: 'B-1', price: 5, quantity: 3 });

  // ══════════════════ 1. Listes ══════════════════
  console.log('\n— Listes lues par la société B : aucune donnée de A —');
  const lists = [
    '/clients', '/suppliers', '/categories', '/products', '/products?archived=all', '/employees', '/projects', '/sales', '/purchases', '/orders', '/orders/stats', '/documents', '/documents/payments',
    '/documents/reports/aging', '/documents/reports/statement', '/finance/expenses', '/finance/budgets', '/finance/accounts', '/finance/stats', '/appointments', '/appointments/summary', '/objectives',
    '/transporteurs', '/logistics/client/shipments', '/stock/warehouses', '/stock/levels', '/stock/movements', '/stock/valuation', '/stock/alerts', '/stock/lots', '/stock/rotation', '/stock/counts',
    '/crm/price-lists', '/crm/interactions', '/crm/follow-ups', '/accounting/journal', '/accounting/chart', '/accounting/trial-balance', '/accounting/income-statement', '/accounting/vat',
    '/accounting/bank/lines', '/hr/leave-requests', '/hr/payroll', '/hr/payroll/settings', '/reports/saved', '/reports/sales', '/reports/business/sales', '/reports/business/margins', '/ia/chat/history',
    '/ia/alerts', '/ia/forecast', '/notifications', '/audit', '/workspace-search?q=client&limit=20', '/workspace-search?q=produit&limit=20', '/workspace-search?q=fournisseur&limit=20', '/workspace-search?q=note&limit=20', '/company', '/users/profile', '/account', '/account/modules', '/pos/sessions', '/pos/today', '/invoices',
    '/team/members', '/onboarding',
  ];
  const leaks = [];
  const errors = [];
  for (const path of lists) {
    const res = await b('GET', path);
    if (res.status >= 500) errors.push(`${path} → ${res.status}`);
    if (res.text.includes(MARK)) leaks.push(`${path} (${res.status}) : ${res.text.slice(res.text.indexOf(MARK) - 40, res.text.indexOf(MARK) + 60).replace(/\s+/g, ' ')}`);
  }
  check(`${lists.length} listes et vues lues par B : aucune ne contient de donnée de A`, leaks.length === 0, leaks.slice(0, 6));
  check('ces mêmes lectures ne provoquent aucune erreur serveur', errors.length === 0, errors);
  const ownA = [];
  for (const path of ['/clients', '/products', '/suppliers', '/finance/expenses', '/documents', '/projects', '/stock/levels']) {
    const res = await a('GET', path);
    if (res.status !== 200 || !res.text.includes(MARK)) ownA.push(`${path} → ${res.status}`);
  }
  check('contrôle : A, lui, retrouve bien ses propres données (le test de fuite n\'est pas vide de sens)', ownA.length === 0, ownA);
  let r = await b('GET', '/clients');
  check('B ne voit que son propre client', Array.isArray(r.body) ? r.body.length === 1 && r.body[0].name === 'Client de B' : (r.body.items || []).length === 1, r.body);

  // ══════════════════ 2. Fiches : lecture, modification, actions ══════════════════
  console.log('\n— Fiches de A tentées par la société B : 404 partout —');
  const tries = [
    ['GET', `/clients/${cli.id}`], ['PUT', `/clients/${cli.id}`, { name: 'PIRATE' }], ['PATCH', `/clients/${cli.id}/status`, { status: 'inactive' }], ['GET', `/crm/clients/${cli.id}/overview`], ['PUT', `/crm/clients/${cli.id}/conditions`, { paymentTermDays: 5 }], ['DELETE', `/clients/${cli.id}`],
    ['GET', `/suppliers/${sup.id}`], ['PUT', `/suppliers/${sup.id}`, { name: 'PIRATE' }], ['PATCH', `/suppliers/${sup.id}/status`, { status: 'inactive' }], ['GET', `/crm/suppliers/${sup.id}/overview`], ['DELETE', `/suppliers/${sup.id}`],
    ['GET', `/categories/${cat.id}`], ['PUT', `/categories/${cat.id}`, { name: 'PIRATE' }], ['DELETE', `/categories/${cat.id}`],
    ['GET', `/products/${prod.id}`], ['PUT', `/products/${prod.id}`, { name: 'PIRATE' }], ['PATCH', `/products/${prod.id}/archive`], ['PATCH', `/products/${prod.id}/restore`], ['GET', `/stock/card/${prod.id}`],
    ['PATCH', `/stock/products/${prod.id}/cost`, { avgCost: 1 }], ['PATCH', `/stock/products/${prod.id}/settings`, { minStock: 5 }], ['POST', '/stock/adjustments', { productId: prod.id, quantity: 5, reason: 'found' }], ['DELETE', `/products/${prod.id}`],
    ['GET', `/employees/${emp.id}`], ['PUT', `/employees/${emp.id}`, { name: 'PIRATE' }], ['PATCH', `/employees/${emp.id}/status`, { status: 'inactive' }], ['GET', `/hr/leave-balance/${emp.id}`], ['POST', '/hr/leave-requests', { employeeId: emp.id, kind: 'paid', startDate: '2027-04-01', endDate: '2027-04-02' }], ['DELETE', `/employees/${emp.id}`],
    ['POST', `/hr/leave-requests/${leave.id}/approve`], ['POST', `/hr/leave-requests/${leave.id}/reject`], ['POST', `/hr/leave-requests/${leave.id}/cancel`],
    ['GET', `/projects/${proj.id}`], ['PUT', `/projects/${proj.id}`, { name: 'PIRATE' }], ['POST', `/projects/${proj.id}/tasks`, { title: 'pirate' }], ['PATCH', `/projects/${proj.id}/tasks/${task.id}`, { title: 'PIRATE' }], ['DELETE', `/projects/${proj.id}/tasks/${task.id}`], ['DELETE', `/projects/${proj.id}`],
    ['GET', `/sales/${sale.id}`], ['DELETE', `/sales/${sale.id}`],
    ['GET', `/purchases/${purchase.id}`], ['PATCH', `/purchases/${purchase.id}/status`, { status: 'cancelled' }], ['DELETE', `/purchases/${purchase.id}`],
    ['GET', `/orders/${order.id}`], ['PUT', `/orders/${order.id}`, { quantity: 99 }], ['PATCH', `/orders/${order.id}/status`, { status: 'cancelled' }], ['POST', `/orders/${order.id}/convert`], ['DELETE', `/orders/${order.id}`],
    ['GET', `/documents/${doc.id}`], ['PUT', `/documents/${doc.id}`, { notes: 'PIRATE' }], ['GET', `/documents/${doc.id}/pdf`], ['GET', `/documents/${doc.id}/teif`], ['POST', `/documents/${doc.id}/validate`], ['POST', `/documents/${doc.id}/payments`, { amount: 10, method: 'cash' }],
    ['POST', `/documents/${doc.id}/convert`, { to: 'invoice' }], ['PUT', `/documents/${doc.id}/ttn`, { reference: 'TTN-2026-ABC123' }], ['DELETE', `/documents/${doc.id}`],
    ['DELETE', `/finance/expenses/${expense.id}`], ['DELETE', `/finance/budgets/${budget.id}`], ['DELETE', `/finance/accounts/${bank.id}`],
    ['GET', `/appointments/${appt.id}`], ['PUT', `/appointments/${appt.id}`, { title: 'PIRATE' }], ['PATCH', `/appointments/${appt.id}/status`, { status: 'done' }], ['DELETE', `/appointments/${appt.id}`],
    ['PUT', `/objectives/${obj.id}`, { title: 'PIRATE' }], ['DELETE', `/objectives/${obj.id}`],
    ['GET', `/transporteurs/${trp.id}`], ['PUT', `/transporteurs/${trp.id}`, { name: 'PIRATE' }], ['DELETE', `/transporteurs/${trp.id}`],
    ['GET', `/logistics/client/shipments/${shp.id}`], ['PUT', `/logistics/client/shipments/${shp.id}`, { address: 'PIRATE' }], ['PATCH', `/logistics/client/shipments/${shp.id}/assign`, { transporteurId: trp.id }], ['PATCH', `/logistics/client/shipments/${shp.id}/status`, { status: 'delivered' }], ['DELETE', `/logistics/client/shipments/${shp.id}`],
    ['PUT', `/stock/warehouses/${wh.id}`, { name: 'PIRATE' }],
    ['PUT', `/crm/price-lists/${pl.id}`, { name: 'PIRATE' }], ['GET', `/crm/price-lists/${pl.id}/items`], ['PUT', `/crm/price-lists/${pl.id}/items`, { items: [{ productId: prod.id, price: 1 }] }], ['DELETE', `/crm/price-lists/${pl.id}`], ['DELETE', `/crm/interactions/${inter.id}`],
    ['GET', `/accounting/entries/${entry.id}`], ['POST', `/accounting/entries/${entry.id}/reverse`, {}], ['PUT', '/accounting/accounts/6099', { name: 'PIRATE' }],
    ['DELETE', `/reports/saved/${saved.id}`],
  ];
  const wrong = [];
  const bodyLeaks = [];
  for (const [method, path, body] of tries) {
    const res = await b(method, path, body);
    // 404 : la ressource n'existe pas pour B. 403 : un droit refuse avant (acceptable). Une suppression « sans effet » peut répondre 2xx.
    const okStatus = [404, 403].includes(res.status) || (method === 'DELETE' && [200, 204].includes(res.status));
    if (!okStatus) wrong.push(`${method} ${path} → ${res.status} ${res.text.slice(0, 100)}`);
    if (res.text.includes(MARK)) bodyLeaks.push(`${method} ${path}`);
  }
  check(`${tries.length} tentatives de B sur les ressources de A (lecture, modification, état, PDF, règlement, suppression…) : 404 / refusé, jamais accepté`, wrong.length === 0, wrong.slice(0, 8));
  check('aucune réponse faite à B ne contient de donnée de A', bodyLeaks.length === 0, bodyLeaks);

  // ══════════════════ 3. Intégrité de A ══════════════════
  console.log('\n— Après les tentatives de B : A est intacte —');
  const intact = [];
  const same = async (label, path, test) => { const res = await a('GET', path); if (res.status !== 200 || !test(res.body)) intact.push(`${label} (${res.status})`); };
  await same('client', `/clients/${cli.id}`, (x) => x.name === `${MARK} client` && x.status !== 'inactive');
  await same('fournisseur', `/suppliers/${sup.id}`, (x) => x.name === `${MARK} fournisseur`);
  await same('catégorie', `/categories/${cat.id}`, (x) => x.name === `${MARK} catégorie`);
  await same('produit', `/products/${prod.id}`, (x) => x.name === `${MARK} produit` && x.isActive !== false);
  await same('salarié', `/employees/${emp.id}`, (x) => x.name === `${MARK} salarié` && x.status === 'active');
  await same('projet', `/projects/${proj.id}`, (x) => x.name === `${MARK} projet` && (x.tasks || []).some((t) => t.title === `${MARK} tâche`));
  await same('vente', `/sales/${sale.id}`, (x) => x.id === sale.id);
  await same('achat', `/purchases/${purchase.id}`, (x) => x.id === purchase.id && x.status !== 'cancelled');
  await same('commande', `/orders/${order.id}`, (x) => x.id === order.id && x.status !== 'cancelled' && Number(x.quantity) === 1);
  await same('devis', `/documents/${doc.id}`, (x) => x.id === doc.id && x.status === 'draft' && /ISOMARK/.test(JSON.stringify(x)) && !/PIRATE/.test(JSON.stringify(x)));
  await same('rendez-vous', `/appointments/${appt.id}`, (x) => x.title === `${MARK} rendez-vous` && x.status !== 'done');
  await same('transporteur', `/transporteurs/${trp.id}`, (x) => x.name === `${MARK} transporteur`);
  await same('expédition', `/logistics/client/shipments/${shp.id}`, (x) => x.address === `${MARK} adresse` && x.status !== 'delivered' && !x.transporteurId);
  await same('écriture', `/accounting/entries/${entry.id}`, (x) => x.id === entry.id && !x.reversedBy && !x.reversalOf);
  for (const [label, path, key, id] of [['dépense', '/finance/expenses', null, expense.id], ['budget', '/finance/budgets', null, budget.id], ['compte bancaire', '/finance/accounts', null, bank.id], ['objectif', '/objectives', null, obj.id], ['dépôt', '/stock/warehouses', null, wh.id], ['liste de prix', '/crm/price-lists', null, pl.id], ['interaction', '/crm/interactions', null, inter.id], ['rapport enregistré', '/reports/saved', null, saved.id], ['congé', '/hr/leave-requests', null, leave.id]]) {
    const res = await a('GET', path);
    const rows = Array.isArray(res.body) ? res.body : (res.body.items || res.body.rows || []);
    if (res.status !== 200 || !rows.some((x) => x.id === id)) intact.push(`${label} : absent de la liste de A`);
  }
  const stockA = await a('GET', '/stock/levels');
  check('A : toutes ses ressources sont présentes et inchangées', intact.length === 0, intact);
  const lvl = (Array.isArray(stockA.body) ? stockA.body : stockA.body.items || []).find((x) => x.productId === prod.id);
  check('A : son stock n\'a pas bougé (20 d\'ouverture − 1 vente + 2 achat = 21 ; l\'ajustement de +5 tenté par B est refusé)', lvl && Number(lvl.quantity) === 21, lvl);

  // ══════════════════ 4. Même secteur ══════════════════
  console.log('\n— Deux sociétés du même secteur (industrie) ne se voient pas —');
  const a2 = (m, p, body) => call(m, p, { token: A2.token, body });
  const b2 = (m, p, body) => call(m, p, { token: B2.token, body });
  const rec = (await a2('POST', '/sector/records/bom', { title: `${MARK} nomenclature`, notes: `${MARK} notes` })).body;
  const wo = (await a2('POST', '/sector/records/work_orders', { title: `${MARK} ordre`, quantity: 5 })).body;
  check('A2 : enregistrements sectoriels créés', Number.isInteger(rec.id) && Number.isInteger(wo.id), { rec, wo });
  const sectorTries = [
    ['GET', '/sector/records/bom'], ['GET', '/sector/records/work_orders'], ['GET', '/sector/records/bom/export'], ['GET', '/sector/reconciliation'], ['GET', '/sector/alerts'], ['GET', '/sector/pack'],
    ['GET', `/sector/records/bom/${rec.id}/lines`], ['PUT', `/sector/records/bom/${rec.id}`, { title: 'PIRATE' }], ['PUT', `/sector/records/bom/${rec.id}/lines`, { lines: [] }],
    ['GET', `/sector/records/bom/${rec.id}/history`], ['GET', `/sector/records/bom/${rec.id}/pdf`], ['DELETE', `/sector/records/bom/${rec.id}`],
    ['PUT', `/sector/records/work_orders/${wo.id}`, { status: 'released' }], ['POST', `/sector/records/work_orders/${wo.id}/complete`, {}], ['DELETE', `/sector/records/work_orders/${wo.id}`],
  ];
  const sWrong = [], sLeak = [];
  for (const [method, path, body] of sectorTries) {
    const res = await b2(method, path, body);
    const isList = /\/sector\/(records\/[a-z_]+(\/export)?|reconciliation|alerts|pack)$/.test(path) && method === 'GET';
    const okStatus = isList ? [200].includes(res.status) : [404, 403].includes(res.status) || (method === 'DELETE' && [200, 204].includes(res.status));
    if (!okStatus) sWrong.push(`${method} ${path} → ${res.status} ${res.text.slice(0, 80)}`);
    if (res.text.includes(MARK)) sLeak.push(`${method} ${path}`);
  }
  check(`${sectorTries.length} tentatives de B2 sur les enregistrements sectoriels de A2 : listes vides, fiches en 404`, sWrong.length === 0, sWrong.slice(0, 6));
  check('aucune réponse faite à B2 ne contient de donnée de A2', sLeak.length === 0, sLeak);
  r = await a2('GET', `/sector/records/bom/${rec.id}`);
  const list2 = (await a2('GET', '/sector/records/bom')).body;
  const rows2 = Array.isArray(list2) ? list2 : (list2.items || list2.rows || []);
  check('A2 retrouve ses enregistrements intacts', rows2.some((x) => x.id === rec.id && x.title === `${MARK} nomenclature`), list2);

  console.log(`\n${passes} ok, ${failures} échec(s)`);
  process.exit(failures ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
