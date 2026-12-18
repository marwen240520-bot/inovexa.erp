// Phase 3 — validation des entrées : matrice de robustesse.
//  1. CORPS : chaque route d'écriture à corps libre ou typé reçoit des valeurs de MAUVAIS TYPE (objets, tableaux, négatifs, texte,
//     null, booléens, textes énormes) pour chacun des noms de champs que les services lisent : jamais de 5xx (une entrée d'un
//     utilisateur ne doit jamais faire planter le serveur) ;
//  2. __proto__ / constructor : les routes SANS DTO les refusent (400, garde de structure) ; les routes à DTO les retirent
//     (liste blanche) et le serveur reste sain (aucun privilège ne « fuit » vers les autres requêtes) ;
//  3. PARAMÈTRES D'URL de mauvaise forme (tableaux, objets, répétitions, nombres absurdes) sur chaque lecture à paramètres : jamais de 5xx ;
//  4. cas précis corrigés par cette phase (motif de suspension non texte, modules en liste, mot de passe non texte, note de caisse non
//     texte, import qui n'est pas une liste, TTN, rapprochement auto, assistant IA, rapports enregistrés, barème de paie…) ;
//  5. l'ancienne API /admin/clients est CONSERVÉE (aucune route supprimée) et ne se laisse pas détourner (champ role ignoré).
// Lancé par run.sh sur une base neuve créée par les migrations (avec E2E_RLS=1 : API en rôle ordinaire soumis à la RLS).
const { Client } = require('pg');
const bcrypt = require('bcrypt');
const VOCAB = require('./matrix-vocab');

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
    body: opts.raw !== undefined ? opts.raw : opts.body !== undefined ? JSON.stringify(opts.body) : undefined,
  });
  const text = await res.text();
  let body; try { body = JSON.parse(text); } catch { body = text; }
  return { status: res.status, body };
}
const PASSWORD = 'Essai#2026ok';
const today = new Date().toISOString().slice(0, 10);

const fill = (v) => Object.fromEntries(VOCAB.map((k) => [k, typeof v === 'function' ? v(k) : v]));
const BIG = 'x'.repeat(200_000);
const VARIANTS = {
  objets: fill({ a: 1 }), tableaux: fill([1, 'x', null]), negatifs: fill(-1), texte: fill('zzz'), nuls: fill(null), vrai: fill(true),
  gros: { reason: BIG, name: BIG, content: BIG, reference: BIG, note: BIG, notes: BIG, title: BIG, description: BIG, message: BIG },
};
const PROTO = '{"__proto__":{"role":"admin","isAdmin":true},"constructor":{"prototype":{"role":"admin"}}}';

(async () => {
  const db = new Client({ connectionString: process.env.SUPER_DATABASE_URL || process.env.DATABASE_URL });
  await db.connect();

  const signUp = async (email, companyName, sector = 'commerce') => {
    const r = await call('POST', '/auth/register', { body: { name: 'Sami Trabelsi', companyName, email, phone: '22 535 181', password: PASSWORD, sector, acceptTerms: true } });
    if (r.status !== 201) throw new Error(`inscription ${email} : ${r.status} ${JSON.stringify(r.body)}`);
    return { token: r.body.access_token, id: r.body.user.id };
  };

  // ── Société A (commerce, tous modules ouverts), B (industrie), C (immobilier), D (restaurant) et l'administrateur de la plateforme
  const A = await signUp('matrice-a@test.tn', 'Société A');
  const B = await signUp('matrice-b@test.tn', 'Usine B', 'manufacturing');
  const C = await signUp('matrice-c@test.tn', 'Agence C', 'realestate');
  const D = await signUp('matrice-d@test.tn', 'Resto D', 'restaurant');
  await db.query(`INSERT INTO users (email,password,name,role,modules) VALUES ($1,$2,'Admin','admin','{}')`, ['matrice-admin@test.tn', await bcrypt.hash('Admin#2026-secret', 10)]);
  const adminLogin = await call('POST', '/auth/login', { body: { email: 'matrice-admin@test.tn', password: 'Admin#2026-secret' } });
  const ADM = adminLogin.body.access_token;
  check('préparation : 4 sociétés et un administrateur connectés', !!(A.token && B.token && C.token && D.token && ADM), adminLogin.status);
  const a = (m, p, body, raw) => call(m, p, { token: A.token, body, raw });
  const adm = (m, p, body, raw) => call(m, p, { token: ADM, body, raw });

  const mods = (await a('GET', '/account/modules')).body;
  const moduleKeys = (mods.modules || []).map((m) => m.key);
  let r = await a('PUT', '/account/modules', { modules: moduleKeys });
  check('PUT /account/modules : la liste de noms (ce que le site envoie) ouvre les modules', r.status === 200, r.body);

  // ── Ressources réelles sur lesquelles porter les requêtes (un identifiant inexistant court-circuiterait la lecture du corps)
  const mk = async (token, path, body) => (await call('POST', path, { token, body })).body;
  const cli = await mk(A.token, '/clients', { name: 'Client Matrice' });
  const doc = await mk(A.token, '/documents', { type: 'invoice', partyId: cli.id, lines: [{ description: 'x', quantity: 1, unitPriceHT: 10, vatRate: 19 }] });
  const appt = await mk(A.token, '/appointments', { title: 'RDV matrice', startAt: new Date(Date.now() + 864e5).toISOString(), durationMinutes: 30 });
  const obj = await mk(A.token, '/objectives', { title: 'Objectif', metric: 'revenue', targetValue: 1000, period: 'month' });
  const trp = await mk(A.token, '/transporteurs', { name: 'Transporteur M', email: 'matrice-trp@test.tn', password: PASSWORD, companyName: 'Trans SA', phone: '22 535 181' });
  const shp = await mk(A.token, '/logistics/client/shipments', { clientName: 'Destinataire M', address: 'Tunis', trackingNumber: 'TR-MATRICE-1' });
  const proj = await mk(A.token, '/projects', { name: 'Projet M' });
  const task = proj.id ? await mk(A.token, `/projects/${proj.id}/tasks`, { title: 'Tâche M' }) : {};
  const sec = await mk(ADM, '/admin/sectors', { code: 'sonde-matrice', name: 'Secteur sonde' });
  const cat = sec.id ? await mk(ADM, `/admin/sectors/${sec.id}/categories`, { name: 'Catégorie M' }) : {};
  const itm = sec.id ? await mk(ADM, `/admin/sectors/${sec.id}/items`, { name: 'Article M', kind: 'product' }) : {};
  const off = await mk(ADM, '/admin/service-offers', { name: 'Offre matrice', price: 10 });
  const adminCli = await mk(ADM, '/admin/clients', { email: 'matrice-ac@test.tn', password: PASSWORD, name: 'Client admin', companyName: 'AC SA' });
  const acId = adminCli.client && adminCli.client.id;
  // Secteurs spécialisés : de vrais enregistrements, pour que le code qui lit le corps s'exécute vraiment.
  const mkProd = async (token, name, sku, qty = 0) => {
    const p = await mk(token, '/products', { name, sku, price: 3 });
    if (qty && p.id) await call('POST', '/stock/adjustments', { token, body: { productId: p.id, quantity: qty, reason: 'opening', unitCost: 1.5 } });
    return p;
  };
  const farine = await mkProd(B.token, 'Farine', 'FAR-1', 100);
  const pain = await mkProd(B.token, 'Pain', 'PAI-1');
  const bom = await mk(B.token, '/sector/records/bom', { title: 'Nomenclature pain', productId: pain.id });
  const wo = await mk(B.token, '/sector/records/work_orders', { title: 'Pain 20 u', quantity: 20, productId: pain.id, parentId: bom.id });
  const cliC = await mk(C.token, '/clients', { name: 'Locataire M' });
  const lease = await mk(C.token, '/sector/records/leases', { title: 'Appartement M', amount: 800, recordDate: '2026-01-15', dueDate: '2027-12-31', clientId: cliC.id });
  const tomate = await mkProd(D.token, 'Tomates', 'TOM-1', 50);
  const waste = await mk(D.token, '/sector/records/waste', { title: 'Tomates abîmées', quantity: 5, productId: tomate.id, status: 'recorded', data: { reason: 'expired' } });
  const recipe = await mk(D.token, '/sector/records/recipes', { title: 'Salade' });
  const created = { cli: cli.id, doc: doc.id, appt: appt.id, obj: obj.id, trp: trp.id, shp: shp.id, proj: proj.id, task: task.id, sec: sec.id, cat: cat.id, itm: itm.id, off: off.id, acId, bom: bom.id, wo: wo.id, lease: lease.id, waste: waste.id, recipe: recipe.id };
  check('préparation : toutes les ressources réelles existent (sinon la matrice ne testerait rien)', Object.values(created).every((v) => Number.isInteger(v)), created);

  // Compte transporteur (connexion) pour les routes réservées aux transporteurs
  const trpLogin = await call('POST', '/auth/login', { body: { email: 'matrice-trp@test.tn', password: PASSWORD } });
  const TRP = trpLogin.body.access_token;

  // ══════════════════ 1 et 2. Corps de requête ══════════════════
  console.log('\n— Corps de requête : mauvais types (aucun 5xx) et __proto__ —');
  // untyped : route SANS DTO (corps libre validé par le service) → la garde de structure répond 400 à __proto__.
  // mail : route qui envoie un email → 502/503 acceptés quand l'envoi n'est pas configuré (environnement, pas une erreur de saisie).
  const T = { A: A.token, B: B.token, C: C.token, D: D.token, ADM, TRP };
  const routes = [
    // Compte et SaaS
    ['PUT', '/account/modules', 'A'], ['PUT', '/account/sector', 'A'],
    ['PATCH', `/admin/clients/${acId}/modules`, 'ADM'], ['POST', '/admin/clients', 'ADM'], ['PATCH', `/admin/clients/${acId}`, 'ADM'],
    ['POST', `/admin/accounts/${acId}/suspend`, 'ADM'], ['POST', `/admin/accounts/${acId}/close`, 'ADM'], ['POST', `/admin/accounts/${acId}/resend-verification`, 'ADM', { mail: true }],
    ['POST', '/admin/sectors', 'ADM', { untyped: true }], ['PATCH', `/admin/sectors/${sec.id}`, 'ADM', { untyped: true }],
    ['POST', `/admin/sectors/${sec.id}/categories`, 'ADM', { untyped: true }], ['PATCH', `/admin/sectors/${sec.id}/categories/${cat.id}`, 'ADM', { untyped: true }],
    ['POST', `/admin/sectors/${sec.id}/items`, 'ADM', { untyped: true }], ['PATCH', `/admin/sectors/${sec.id}/items/${itm.id}`, 'ADM', { untyped: true }],
    ['POST', '/admin/service-offers', 'ADM', { untyped: true }], ['PATCH', `/admin/service-offers/${off.id}`, 'ADM', { untyped: true }],
    ['POST', '/admin/maintenance/test-email', 'ADM', { mail: true }], ['PUT', `/client-modules/client/${acId}`, 'ADM'],
    ['POST', '/products/suggestions/import', 'A'],
    // Agenda, objectifs, projets (validés dans le service)
    ['POST', '/appointments', 'A', { untyped: true }], ['PUT', `/appointments/${appt.id}`, 'A', { untyped: true }], ['PATCH', `/appointments/${appt.id}/status`, 'A', { untyped: true }],
    ['POST', '/objectives', 'A', { untyped: true }], ['PUT', `/objectives/${obj.id}`, 'A', { untyped: true }],
    ['POST', '/projects', 'A', { untyped: true }], ['PUT', `/projects/${proj.id}`, 'A', { untyped: true }],
    ['POST', `/projects/${proj.id}/tasks`, 'A', { untyped: true }], ['PATCH', `/projects/${proj.id}/tasks/${task.id}`, 'A', { untyped: true }],
    // Société, paie, onboarding
    // PUT /company a un DTO depuis la phase 3 : la liste blanche retire __proto__ en silence (200) au lieu de refuser ; aucune pollution (vérifiée plus bas).
    ['PUT', '/company', 'A'], ['PUT', '/hr/payroll/settings', 'A', { untyped: true }], ['PATCH', '/onboarding', 'A', { untyped: true }],
    // Logistique
    ['POST', '/logistics/client/shipments', 'A', { untyped: true }], ['PUT', `/logistics/client/shipments/${shp.id}`, 'A', { untyped: true }],
    ['PATCH', `/logistics/client/shipments/${shp.id}/assign`, 'A', { untyped: true }], ['PATCH', `/logistics/client/shipments/${shp.id}/status`, 'A', { untyped: true }],
    ['PATCH', `/logistics/transporteur/shipments/${shp.id}/status`, 'TRP', { untyped: true }], ['PATCH', `/transporteur/shipments/${shp.id}/status`, 'TRP', { untyped: true }],
    ['POST', '/transporteurs', 'A', { untyped: true }], ['PUT', `/transporteurs/${trp.id}`, 'A', { untyped: true }],
    // Caisse
    ['POST', '/pos/checkout', 'A', { untyped: true }], ['POST', '/pos/sessions/open', 'A'], ['POST', '/pos/sessions/close', 'A'],
    // Imports
    ['POST', '/clients/import', 'A'], ['POST', '/suppliers/import', 'A'], ['POST', '/employees/import', 'A'], ['POST', '/products/import', 'A'],
    ['POST', '/sales/import', 'A'], ['POST', '/purchases/import', 'A'], ['POST', '/invoices/import', 'A'],
    // Documents, comptabilité, divers
    ['PUT', `/documents/${doc.id}/ttn`, 'A'], ['POST', '/accounting/bank/auto-match', 'A'], ['PATCH', `/invoices/${doc.id}/pay`, 'A'], ['PATCH', '/invoices/number/FA-1/pay', 'A'],
    ['POST', '/ia/chat/save', 'A'], ['POST', '/reports/saved', 'A'],
    // PATCH /users/change-password n'est pas dans la matrice en masse : la route est limitée à 10 appels par 10 minutes (anti force brute) ;
    // ses cas de mauvais types sont testés un par un plus bas, dans la limite autorisée.
    // Secteurs spécialisés (enregistrements réels)
    ['POST', '/sector/records/bom', 'B', { untyped: true }], ['PUT', `/sector/records/bom/${bom.id}`, 'B', { untyped: true }], ['PUT', `/sector/records/bom/${bom.id}/lines`, 'B', { untyped: true }],
    ['POST', '/sector/records/work_orders', 'B', { untyped: true }], ['PUT', `/sector/records/work_orders/${wo.id}`, 'B', { untyped: true }], ['POST', `/sector/records/work_orders/${wo.id}/complete`, 'B', { untyped: true }],
    ['POST', `/sector/records/leases/${lease.id}/schedule`, 'C', { untyped: true }], ['PUT', `/sector/records/leases/${lease.id}`, 'C', { untyped: true }],
    ['POST', `/sector/records/waste/${waste.id}/stock`, 'D', { untyped: true }], ['POST', `/sector/records/recipes/${recipe.id}/serve`, 'D', { untyped: true }], ['POST', `/sector/records/recipes/${recipe.id}/stock`, 'D', { untyped: true }],
    // Dernière : les réglages de la plateforme (restaurés ensuite)
    ['PUT', '/admin/settings', 'ADM'],
  ];
  const bad = [];
  const protoNot400 = [];
  const protoStatus = {};
  let probed = 0;
  for (const [method, path, who, opt = {}] of routes) {
    const token = T[who];
    const seen = [];
    for (const [vn, v] of Object.entries(VARIANTS)) {
      const res = await call(method, path, { token, body: v });
      seen.push(res.status);
      const mailOk = opt.mail && [502, 503].includes(res.status);
      if (res.status >= 500 && !mailOk) bad.push(`${method} ${path} [${vn}] → ${res.status} ${JSON.stringify(res.body).slice(0, 150)}`);
    }
    const proto = await call(method, path, { token, raw: PROTO });
    protoStatus[`${method} ${path}`] = proto.status;
    if (proto.status >= 500 && !(opt.mail && [502, 503].includes(proto.status))) bad.push(`${method} ${path} [__proto__] → ${proto.status}`);
    // Sans DTO, le corps libre ne doit pas passer : 400. (403/404 : la route a refusé avant, par droit ou ressource absente.)
    if (opt.untyped && ![400, 403, 404].includes(proto.status)) protoNot400.push(`${method} ${path} → ${proto.status}`);
    probed++;
  }
  // Rétablit les réglages touchés par la matrice.
  await adm('PUT', '/admin/settings', { requireEmailVerification: false, supportEmail: null, supportPhone: null, supportWhatsapp: null });
  check(`${probed} routes d'écriture : aucune valeur de mauvais type ne provoque de 5xx (${VOCAB.length} noms de champs × 7 variantes + __proto__)`, bad.length === 0, bad.slice(0, 8));
  check('routes sans DTO : le corps avec __proto__ / constructor est refusé (400) ou la route est fermée avant (403/404)', protoNot400.length === 0, protoNot400);
  // Un sous-ensemble doit répondre 400 pour de bon (pas seulement 403/404) : la garde de structure agit bien.
  const real400 = ['POST /appointments', 'POST /objectives', 'POST /projects', 'POST /pos/checkout', 'POST /transporteurs', 'POST /logistics/client/shipments', 'PUT /hr/payroll/settings']
    .filter((k) => !Object.entries(protoStatus).some(([route, st]) => route === k && st === 400));
  check('__proto__ : 400 effectif sur les créations sans DTO (agenda, objectifs, projets, caisse, transporteurs, expéditions, paie)', real400.length === 0, real400);

  check('PUT /company (DTO) : __proto__ est retiré par la liste blanche, la fiche reste intacte (200)', protoStatus['PUT /company'] === 200, protoStatus['PUT /company']);

  // Le serveur reste sain : rien n'a « fui » entre requêtes (un Object.prototype pollué ferait de tout le monde un administrateur).
  r = await a('GET', '/admin/accounts');
  check('après les charges __proto__, une société cliente reste refusée sur les routes administrateur (403)', r.status === 403, r.status);
  r = await a('GET', '/account');
  check('après les charges __proto__, le compte de la société reste « client »', r.status === 200 && (r.body.role === undefined || r.body.role === 'client') && !JSON.stringify(r.body).includes('"isAdmin":true'), r.body);
  const polluted = await db.query(`SELECT 1 FROM users WHERE role = 'admin' AND email <> 'matrice-admin@test.tn'`);
  check('aucun compte n\'est devenu administrateur', polluted.rowCount === 0);
  const roles = await db.query(`SELECT role FROM users WHERE id = $1`, [acId]);
  check('POST /admin/clients : le rôle reste « client » (champ role ignoré)', roles.rows[0]?.role === 'client', roles.rows);

  // ══════════════════ 3. Paramètres d'URL ══════════════════
  console.log('\n— Paramètres d\'URL de mauvaise forme (aucun 5xx) —');
  const QN = ['action', 'actorId', 'asOf', 'by', 'check', 'days', 'download', 'end', 'entity', 'entityId', 'expiringInDays', 'expiryDays', 'fix', 'from', 'lang', 'limit', 'lot', 'lowOnly', 'month',
    'offset', 'partyId', 'partyType', 'period', 'productId', 'q', 'reason', 'refId', 'refType', 'scenario', 'search', 'sector', 'side', 'start', 'to', 'token', 'type', 'unread', 'warehouseId', 'year',
    'account', 'bankAccountId', 'documentId', 'employeeId', 'journal', 'kind', 'method', 'overdue', 'paymentStatus', 'resource', 'sort', 'source', 'status', 'total', 'userId', 'archived', 'page', 'order'];
  const mkq = (fn) => QN.map(fn).join('&');
  const QV = {
    tableaux: mkq((n) => `${n}[]=a&${n}[]=b`),
    objets: mkq((n) => `${n}[k]=v&${n}[z][y]=1`),
    repetes: mkq((n) => `${n}=a&${n}=b`),
    scalaires: mkq((n, i) => `${n}=${['%00', '-1', '1e999', 'NaN', "'%20OR%201=1--", '%EF%BF%BD', '99999999999999999999', '0'][i % 8]}`),
    vides: mkq((n) => `${n}=`),
  };
  const getRoutes = [
    ['/account/suggestions', 'A'], ['/accounting/bank/lines', 'A'], ['/accounting/export/journal', 'A'], ['/accounting/income-statement', 'A'], ['/accounting/journal', 'A'],
    ['/accounting/ledger/512', 'A'], ['/accounting/trial-balance', 'A'], ['/accounting/vat', 'A'], ['/admin/accounts', 'ADM'], ['/admin/audit', 'ADM'], ['/admin/overview', 'ADM'],
    ['/appointments', 'A'], ['/audit', 'A'], ['/auth/invitation', null], ['/clients', 'A'], ['/crm/follow-ups', 'A'], ['/crm/interactions', 'A'], ['/documents', 'A'],
    [`/documents/${doc.id}/pdf`, 'A'], [`/documents/${doc.id}/teif`, 'A'], ['/documents/payments', 'A'], ['/documents/reports/aging', 'A'], ['/documents/reports/statement', 'A'],
    ['/employees', 'A'], ['/finance/budgets', 'A'], ['/finance/expenses', 'A'], ['/finance/stats', 'A'], ['/hr/leave-requests', 'A'], ['/hr/payroll', 'A'], ['/ia/forecast', 'A'],
    ['/notifications', 'A'], ['/onboarding', 'A'], ['/orders', 'A'], ['/products', 'A'], ['/projects', 'A'], ['/public/service-offers', null], ['/purchases', 'A'],
    ['/reports/business/export/sales', 'A'], ['/reports/business/margins', 'A'], ['/reports/business/sales', 'A'], ['/reports/sales', 'A'], ['/sales', 'A'], ['/sector/availability', 'B'],
    ['/sector/lookup/clients', 'B'], ['/sector/records/work_orders', 'B'], [`/sector/records/work_orders/${wo.id}/pdf`, 'B'], ['/sector/records/work_orders/export', 'B'], ['/sector/trace', 'B'],
    ['/stock/alerts', 'A'], [`/stock/card/${farine.id}`, 'B'], ['/stock/levels', 'A'], ['/stock/lots', 'A'], ['/stock/movements', 'A'], ['/stock/rotation', 'A'], ['/suppliers', 'A'], ['/workspace-search', 'A'],
  ];
  const badQ = [];
  let nq = 0;
  for (const [path, who] of getRoutes) {
    for (const [vn, qs] of Object.entries(QV)) {
      const res = await call('GET', `${path}?${qs}`, { token: who ? T[who] : undefined });
      nq++;
      if (res.status >= 500) badQ.push(`GET ${path} [${vn}] → ${res.status} ${JSON.stringify(res.body).slice(0, 140)}`);
    }
  }
  check(`${getRoutes.length} lectures × ${Object.keys(QV).length} formes de paramètres (${nq} requêtes) : aucun 5xx`, badQ.length === 0, badQ.slice(0, 8));

  // Identifiants de chemin qui ne sont pas des nombres : 400 propre, jamais 5xx.
  const pathBad = [];
  const pathChecks = [
    ['GET', '/purchases/abc', 'A'], ['PATCH', '/purchases/abc/status', 'A', { status: 'received' }], ['DELETE', '/purchases/abc', 'A'], ['GET', '/invoices/abc', 'A'], ['PATCH', '/invoices/abc/pay', 'A', {}],
    ['GET', '/categories/abc', 'A'], ['PUT', '/categories/abc', 'A', { name: 'x' }], ['DELETE', '/categories/abc', 'A'], ['GET', '/transporteurs/abc', 'A'], ['PUT', '/transporteurs/abc', 'A', { name: 'xx' }],
    ['DELETE', '/transporteurs/abc', 'A'], ['GET', '/client-modules/client/abc', 'ADM'], ['PUT', '/client-modules/client/abc', 'ADM', {}], ['DELETE', '/client-modules/client/abc/reset', 'ADM'],
    ['GET', '/purchases/99999999999999999999', 'A'], ['GET', '/clients/99999999999999999999', 'A'], ['GET', '/products/-1', 'A'], ['GET', '/documents/1e3', 'A'], ['GET', '/admin/accounts/abc', 'ADM'],
    ['DELETE', '/clients/abc', 'A'], ['DELETE', '/suppliers/99999999999999999999', 'A'], ['DELETE', '/products/abc', 'A'], ['DELETE', '/employees/abc', 'A'], ['PATCH', '/products/abc/archive', 'A'],
  ];
  for (const [m, p, who, body] of pathChecks) {
    const res = await call(m, p, { token: T[who], body });
    if (res.status >= 500 || ![400, 404].includes(res.status)) pathBad.push(`${m} ${p} → ${res.status}`);
  }
  check(`identifiants de chemin absurdes (${pathChecks.length} cas) : 400 ou 404 propre, jamais 5xx`, pathBad.length === 0, pathBad);

  // ══════════════════ 4. Cas précis corrigés ══════════════════
  console.log('\n— Motif de suspension / fermeture —');
  for (const [label, reason] of [['objet', { a: 1 }], ['tableau', ['x']], ['nombre', 42], ['booléen', true], ['négatif', -1]]) {
    r = await adm('POST', `/admin/accounts/${acId}/suspend`, { reason });
    check(`suspend : motif ${label} → 400 (c'était un 500)`, r.status === 400, r.body);
    r = await adm('POST', `/admin/accounts/${acId}/close`, { reason });
    check(`close : motif ${label} → 400 (c'était un 500)`, r.status === 400, r.body);
  }
  r = await adm('POST', `/admin/accounts/${acId}/suspend`, { reason: 'x'.repeat(501) });
  check('suspend : motif de 501 caractères → 400', r.status === 400, r.body);
  r = await adm('POST', `/admin/accounts/${acId}/suspend`, { reason: 'Facture impayée' });
  check('suspend : motif texte → 200', r.status === 200, r.body);
  r = await adm('POST', `/admin/accounts/${acId}/reactivate`);
  check('le compte se réactive', r.status === 200, r.body);
  r = await adm('POST', `/admin/accounts/${acId}/suspend`, {});
  check('suspend sans motif → 200 (motif facultatif, comme avant)', r.status === 200, r.body);
  r = await adm('POST', `/admin/accounts/${acId}/reactivate`);

  console.log('\n— Modules et secteur du compte —');
  r = await a('PUT', '/account/modules', { modules: Object.fromEntries(moduleKeys.map((k) => [k, true])) });
  check('modules : une table clé→booléen au lieu d\'une liste → 400', r.status === 400, r.body);
  r = await a('PUT', '/account/modules', { modules: ['stock', 'inconnu-xyz'] });
  check('modules : nom inconnu → 400 avec le nom fautif', r.status === 400 && /inconnu/i.test(JSON.stringify(r.body)), r.body);
  r = await a('PUT', '/account/modules', { modules: [1, 2] });
  check('modules : éléments qui ne sont pas du texte → 400', r.status === 400, r.body);
  r = await a('PUT', '/account/modules', { modules: moduleKeys });
  check('modules : la liste valide fonctionne toujours', r.status === 200, r.body);
  r = await a('PUT', '/account/sector', { sector: { x: 1 } });
  check('secteur : valeur non texte → 400', r.status === 400, r.body);
  r = await a('PUT', '/account/sector', { sector: 'commerce', applyModules: 'oui-peut-etre' });
  check('secteur : applyModules non booléen → 400', r.status === 400, r.body);
  r = await a('PUT', '/account/sector', { sector: 'commerce' });
  check('secteur : valide → 200', r.status === 200, r.body);

  console.log('\n— Mot de passe, caisse, imports —');
  for (const [label, body] of [['objet', { oldPassword: { a: 1 }, newPassword: 'Nouveau#2026ok' }], ['nombre', { oldPassword: PASSWORD, newPassword: 12345678 }], ['absent', {}], ['tableau', { oldPassword: [PASSWORD], newPassword: ['Nouveau#2026ok'] }]]) {
    r = await a('PATCH', '/users/change-password', body);
    check(`change-password : ${label} → 400`, r.status === 400, r.body);
  }
  r = await a('PATCH', '/users/change-password', { oldPassword: 'faux-mot-de-passe', newPassword: 'Nouveau#2026ok' });
  check('change-password : ancien mot de passe faux → 401 (inchangé)', r.status === 401, r.body);

  r = await a('POST', '/pos/sessions/close', { countedCash: 0 });
  check('caisse : la session éventuellement ouverte par la matrice est clôturée (200/201 ou 404 « aucune session »)', [200, 201, 404].includes(r.status), r.body);
  for (const [label, body] of [['note numérique', { openingFloat: 10, note: 123 }], ['note objet', { note: { a: 1 } }], ['fond de caisse texte', { openingFloat: 'beaucoup' }], ['fond négatif', { openingFloat: -5 }]]) {
    r = await a('POST', '/pos/sessions/open', body);
    check(`caisse, ouverture : ${label} → 400 (c'était un 500 pour une note non texte)`, r.status === 400, r.body);
  }
  r = await a('POST', '/pos/sessions/close', { note: 'x' });
  check('caisse, clôture sans montant compté → 400', r.status === 400, r.body);
  r = await a('POST', '/pos/sessions/open', { openingFloat: 50, note: 'Matin' });
  check('caisse, ouverture valide → 201', r.status === 201, r.body);
  r = await a('POST', '/pos/sessions/close', { countedCash: 'beaucoup' });
  check('caisse, clôture : montant texte → 400', r.status === 400, r.body);
  r = await a('POST', '/pos/sessions/close', { countedCash: 50, note: { x: 1 } });
  check('caisse, clôture : note objet → 400', r.status === 400, r.body);
  r = await a('POST', '/pos/sessions/close', { countedCash: '50,00', note: 'Fin de journée' });
  check('caisse, clôture valide (montant saisi « 50,00 ») → 200 ou 201', [200, 201].includes(r.status), r.body);

  for (const [route, key] of [['/clients/import', 'clients'], ['/suppliers/import', 'suppliers'], ['/employees/import', 'employees'], ['/products/import', 'products'], ['/sales/import', 'sales'], ['/purchases/import', 'purchases'], ['/invoices/import', 'invoices']]) {
    const results = [];
    results.push((await a('POST', route, { [key]: 'pas une liste' })).status);
    results.push((await a('POST', route, { [key]: { a: 1 } })).status);
    results.push((await a('POST', route, { [key]: [1, 'x', null] })).status);
    results.push((await a('POST', route, {})).status);
    results.push((await a('POST', route, { [key]: [] })).status);
    results.push((await a('POST', route, { [key]: Array.from({ length: 10_001 }, () => ({})) })).status);
    check(`${route} : texte, objet, lignes non objets, absent, vide, 10 001 lignes → 400 partout`, results.every((s) => s === 400), results);
  }

  console.log('\n— TTN, rapprochement, assistant IA, rapports, paie —');
  r = await a('PUT', `/documents/${doc.id}/ttn`, { reference: { a: 1 } });
  check('TTN : référence non texte → 400', r.status === 400, r.body);
  r = await a('PUT', `/documents/${doc.id}/ttn`, { reference: 'TTN-2026-ABC123', validatedAt: 'pas-une-date' });
  check('TTN : date de validation invalide → 400', r.status === 400, r.body);
  r = await a('PUT', `/documents/${doc.id}/ttn`, { reference: 'TTN-2026-ABC123' });
  check('TTN : facture non validée → 400 (message métier inchangé)', r.status === 400 && /Validez la facture/.test(JSON.stringify(r.body)), r.body);
  for (const body of [{}, { bankAccountId: 'abc' }, { bankAccountId: -3 }, { bankAccountId: { a: 1 } }, { bankAccountId: 1.5 }]) {
    r = await a('POST', '/accounting/bank/auto-match', body);
    check(`auto-match : ${JSON.stringify(body)} → 400`, r.status === 400, r.body);
  }
  r = await a('POST', '/accounting/bank/auto-match', { bankAccountId: 999999 });
  check('auto-match : compte bancaire inconnu ou d\'une autre société → rien rapproché (0 ligne examinée), jamais 5xx', [200, 201].includes(r.status) && r.body.examined === 0 && r.body.matched === 0, r.body);

  for (const [label, body] of [['rôle inconnu', { role: 'system', content: 'x' }], ['contenu numérique', { role: 'user', content: 12 }], ['contenu objet', { role: 'user', content: { a: 1 } }], ['absent', {}], ['trop long', { role: 'user', content: 'x'.repeat(20_001) }], ['vide', { role: 'user', content: '   ' }]]) {
    r = await a('POST', '/ia/chat/save', body);
    check(`assistant IA, enregistrement : ${label} → 400`, r.status === 400, r.body);
  }
  r = await a('POST', '/ia/chat/save', { role: 'user', content: '  Bonjour  ' });
  check('assistant IA : message valide → 201 et texte conservé tel quel', [200, 201].includes(r.status) && r.body.content === '  Bonjour  ', r.body);

  for (const [label, body] of [['nom numérique', { name: 5, type: 'sales', data: {} }], ['type objet', { name: 'R', type: { a: 1 }, data: {} }], ['nom vide', { name: ' ', type: 'sales' }], ['nom trop long', { name: 'x'.repeat(161), type: 'sales' }]]) {
    r = await a('POST', '/reports/saved', body);
    check(`rapport enregistré : ${label} → 400`, r.status === 400, r.body);
  }
  r = await a('POST', '/reports/saved', { name: 'Ventes de novembre', type: 'sales', data: { total: 12.5, rows: [1, 2] } });
  check('rapport enregistré : valide → 201, contenu libre conservé', [200, 201].includes(r.status) && r.body.report?.data?.total === 12.5, r.body);

  r = await a('PUT', '/hr/payroll/settings', { brackets: [null] });
  check('paie : barème dont une tranche est null → 400 (c\'était un 500)', r.status === 400, r.body);
  r = await a('PUT', '/hr/payroll/settings', { brackets: ['x', 3, []] });
  check('paie : tranches qui ne sont pas des objets → 400', r.status === 400, r.body);
  r = await a('PUT', '/hr/payroll/settings', { brackets: 'abc' });
  check('paie : barème qui n\'est pas une liste → 400', r.status === 400, r.body);

  console.log('\n— L\'ancienne API /admin/clients est conservée —');
  r = await adm('POST', '/admin/clients', { email: 'matrice-legacy@test.tn', password: PASSWORD, name: 'Legacy', companyName: 'Legacy SA', role: 'admin', isActive: true, id: 1 });
  const legacyId = r.body.client && r.body.client.id;
  check('POST /admin/clients : toujours disponible (201) et un champ « role » envoyé est ignoré', r.status === 201 && !!legacyId, r.body);
  const lr = await db.query(`SELECT role FROM users WHERE id = $1`, [legacyId]);
  check('POST /admin/clients : le compte créé est un client, pas un administrateur', lr.rows[0]?.role === 'client', lr.rows);
  r = await adm('POST', '/admin/clients', { email: 'matrice-legacy2@test.tn', password: { a: 1 }, name: 'L2', companyName: 'L2 SA' });
  check('POST /admin/clients : mot de passe non texte → 400', r.status === 400, r.body);
  r = await adm('POST', '/admin/clients', { email: { a: 1 }, password: PASSWORD, name: 'L2', companyName: 'L2 SA' });
  check('POST /admin/clients : email non texte → 400', r.status === 400, r.body);
  r = await adm('PATCH', `/admin/clients/${legacyId}`, { name: 'Legacy renommé', isActive: true, role: 'admin', password: 'x' });
  check('PATCH /admin/clients/:id : modification du nom (200), role et password ignorés', r.status === 200, r.body);
  const lr2 = await db.query(`SELECT name, role FROM users WHERE id = $1`, [legacyId]);
  check('PATCH /admin/clients/:id : le nom change, le rôle non', lr2.rows[0]?.name === 'Legacy renommé' && lr2.rows[0]?.role === 'client', lr2.rows);
  r = await adm('PATCH', `/admin/clients/${legacyId}/modules`, { modules: { stock: true, hr: false, inconnu: true } });
  check('PATCH /admin/clients/:id/modules : table clé→booléen (ancien format) toujours acceptée', r.status === 200, r.body);
  r = await adm('PATCH', `/admin/clients/${legacyId}/modules`, { modules: ['stock'] });
  check('PATCH /admin/clients/:id/modules : une liste au lieu d\'une table → 400', r.status === 400, r.body);
  r = await adm('PUT', `/client-modules/client/${legacyId}`, { stock: true, hr: 'oui' });
  check('PUT /client-modules/client/:id : valeur non booléenne → 400', r.status === 400, r.body);
  r = await adm('PUT', `/client-modules/client/${legacyId}`, { stock: true, hr: false });
  check('PUT /client-modules/client/:id : valide → 200', r.status === 200, r.body);
  for (const m of ['GET /admin/clients', `GET /admin/clients/${legacyId}`, 'GET /admin/stats', `GET /admin/users/${legacyId}/modules`]) {
    const [mm, pp] = m.split(' ');
    r = await adm(mm, pp);
    check(`${m} : toujours disponible (200)`, r.status === 200, r.status);
  }
  r = await a('POST', '/admin/clients', { email: 'matrice-pirate@test.tn', password: PASSWORD, name: 'Pirate', companyName: 'P SA' });
  check('une société cliente ne peut pas créer de client par l\'ancienne API (403)', r.status === 403, r.status);

  console.log('\n— Réglages de la plateforme —');
  r = await adm('PUT', '/admin/settings', { supportEmail: { a: 1 } });
  check('réglages : email de support non texte → 400', r.status === 400, r.body);
  r = await adm('PUT', '/admin/settings', { supportEmail: 'pas-un-email' });
  check('réglages : email de support invalide → 400', r.status === 400, r.body);
  r = await adm('PUT', '/admin/settings', { requireEmailVerification: 'peut-etre' });
  check('réglages : vérification email non booléenne → 400', r.status === 400, r.body);
  r = await adm('PUT', '/admin/settings', { supportEmail: 'aide@test.tn', supportPhone: '22 535 181' });
  check('réglages : valides → 200 et enregistrés', r.status === 200 && r.body.supportEmail === 'aide@test.tn', r.body);
  r = await adm('PUT', '/admin/settings', { supportEmail: null, supportPhone: null });
  check('réglages : null efface les valeurs', r.status === 200 && r.body.supportEmail === null, r.body);

  await db.end();
  console.log(`\n${passes} ok, ${failures} échec(s)`);
  process.exit(failures ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
