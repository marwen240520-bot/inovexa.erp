// Tests de bout en bout du guide « Bien démarrer avec Inovexa ERP » 100 % dynamique (GET et PATCH /onboarding?v=2) :
//  1. sans v=2, la liste d'origine reste exactement la même (les anciens écrans ne changent pas) ;
//  2. tous les modules ouverts : 6 tâches de modules ERP, la fiche société en tête ;
//  3. chaque tâche d'un module ERP est interrogée sur la VRAIE base (une requête fausse casserait toute la liste), est « à faire »
//     sur un compte neuf, et se fait d'après les données du module — sans qu'une création automatique (stock initial, vente, achat) compte ;
//  4. quelques modules ouverts : les tâches des modules ouverts, complétées par celles du métier ;
//  5. aucun module ERP ouvert : les tâches viennent des modules du métier (sector_records), avec leurs libellés dans les trois langues ;
//  6. une tâche faite le reste ; passer / reprendre une tâche ; clés inconnues refusées ; l'état est partagé avec la liste d'origine ;
//  7. isolation entre sociétés (RLS) et membre d'équipe sans guide.
// Lancé par run.sh sur une base neuve créée par les migrations (DATABASE_URL, BASE), sans serveur d'emails.
const { Client } = require('pg');
const BASE = process.env.BASE || 'http://127.0.0.1:4101';
let passes = 0, failures = 0;
function check(name, cond, extra) {
  if (cond) { passes++; console.log('  ok  ', name); }
  else { failures++; console.log('  FAIL', name, extra !== undefined ? JSON.stringify(extra).slice(0, 700) : ''); }
}
/** `ip` simule des visiteurs différents (le serveur lit X-Forwarded-For derrière UN relais) : l'inscription est limitée par adresse. */
async function call(method, path, opts = {}) {
  const res = await fetch(BASE + path, {
    method,
    headers: { 'Content-Type': 'application/json', ...(opts.token ? { Authorization: `Bearer ${opts.token}` } : {}), ...(opts.ip ? { 'X-Forwarded-For': opts.ip } : {}) },
    body: opts.body !== undefined ? JSON.stringify(opts.body) : undefined,
  });
  const text = await res.text();
  let body; try { body = JSON.parse(text); } catch { body = text; }
  return { status: res.status, body };
}
const PASSWORD = 'Essai#2026ok';
let ipCounter = 0;
const nextIp = () => `10.40.0.${++ipCounter}`;
const keys = (view) => (view?.checklist?.steps || []).map((s) => s.key);
const step = (view, key) => view?.checklist?.steps?.find((s) => s.key === key);

(async () => {
  const db = new Client({ connectionString: process.env.DATABASE_URL });
  await db.connect();

  /** Inscription minimale, puis configuration du compte (comme le fait l'interface) : modules ouverts = `enabledModules` (absent : ceux du secteur). */
  const signUp = async (email, over = {}) => {
    const reg = await call('POST', '/auth/register', { ip: nextIp(), body: { email, password: PASSWORD, acceptTerms: true } });
    if (reg.status !== 201) throw new Error(`inscription ${email} : ${reg.status} ${JSON.stringify(reg.body)}`);
    const token = reg.body.access_token;
    const setup = await call('POST', '/account/setup', { token, body: { name: 'Sami Trabelsi', phone: '22 535 181', companyName: `Société ${email}`, sector: 'commerce', language: 'fr', ...over } });
    if (setup.status !== 200) throw new Error(`configuration ${email} : ${setup.status} ${JSON.stringify(setup.body)}`);
    return { token, id: reg.body.user.id };
  };
  const v2 = (who, qs = '') => call('GET', `/onboarding?v=2&lang=fr${qs}`, { token: who.token });
  /** Le propriétaire ouvre exactement ces modules (plus ceux de base). */
  const open = async (who, list) => {
    const r = await call('PUT', '/account/modules', { token: who.token, body: { modules: list } });
    if (r.status !== 200) throw new Error(`PUT /account/modules ${JSON.stringify(list)} : ${r.status} ${JSON.stringify(r.body)}`);
  };

  // La liste des modules que le serveur propose (clés ouvrables), pour « tous les modules ouverts ».
  const probe = await signUp('tasks.sonde@test.tn');
  const catalog = (await call('GET', '/account/modules', { token: probe.token })).body.modules.map((m) => m.key);
  check('le serveur propose des modules à ouvrir (dont clients, stock, hr, logistics)', ['clients', 'stock', 'hr', 'logistics', 'pos', 'objectives'].every((k) => catalog.includes(k)) && catalog.length >= 15, catalog);

  console.log('\n— La liste d’origine ne change pas (sans v=2) —');
  const A = await signUp('tasks.a@test.tn', { sector: 'hospitality', enabledModules: catalog });
  let r = await call('GET', '/onboarding?lang=fr', { token: A.token });
  check('sans v : 6 étapes d’origine — photo, société, client, produit, devis/facture, assistant IA', r.status === 200 && JSON.stringify(keys(r.body)) === JSON.stringify(['avatar', 'company', 'client', 'product', 'document', 'ai']) && r.body.checklist.total === 6 && r.body.checklist.source === undefined, r.body.checklist);
  for (const v of ['1', '3', '0', 'abc', '02', '2.0', '']) {
    r = await call('GET', `/onboarding?v=${v}&lang=fr`, { token: A.token });
    check(`v=${JSON.stringify(v)} : liste d’origine`, r.status === 200 && JSON.stringify(keys(r.body)) === JSON.stringify(['avatar', 'company', 'client', 'product', 'document', 'ai']), keys(r.body));
  }

  console.log('\n— Tous les modules ouverts : 6 tâches de modules ERP —');
  r = await v2(A);
  check('v=2 : fiche société d’abord, puis client, produit, devis, vente, achat', r.status === 200 && JSON.stringify(keys(r.body)) === JSON.stringify(['company', 'client', 'product', 'document', 'sale', 'purchase']), keys(r.body));
  check('6 tâches, aucune faite, source « modules », guide visible', r.body.checklist.total === 6 && r.body.checklist.done === 0 && r.body.checklist.completed === false && r.body.checklist.hidden === false && r.body.checklist.source === 'modules', r.body.checklist);
  check('chaque tâche dit d’où elle vient (kind, module) — aucune ne porte de libellé de métier', r.body.checklist.steps.every((s) => ['setup', 'module'].includes(s.kind) && !('label' in s) && !('one' in s)) && step(r.body, 'client').module === 'clients' && step(r.body, 'company').kind === 'setup', r.body.checklist.steps);
  check('l’accueil (visite, astuces) est inchangé', r.body.enabled === true && r.body.isOwner === true && r.body.showWelcome === true && r.body.tips?.enabled === true, r.body);

  console.log('\n— Chaque tâche est interrogée sur la vraie base : « à faire » sur un compte neuf —');
  // Un module ouvert à la fois : sa tâche passe juste après la fiche société. Une requête fausse ferait échouer (500) toute la liste.
  const TASKS = [
    ['client', ['clients']], ['product', ['products']], ['document', ['invoices']], ['sale', ['sales']], ['sale', ['pos']], ['purchase', ['purchases']],
    ['supplier', ['suppliers']], ['stock', ['stock']], ['finance', ['finance']], ['hr', ['hr']], ['ai', ['ai']], ['order', ['orders']],
    ['appointment', ['appointments']], ['project', ['projects']], ['shipment', ['logistics']], ['objective', ['objectives']], ['report', ['reports']], ['category', ['categories']],
  ];
  for (const [task, mods] of TASKS) {
    await open(A, mods);
    r = await v2(A);
    check(`module « ${mods[0]} » seul : tâche « ${task} » en deuxième place, à faire`, r.status === 200 && keys(r.body)[0] === 'company' && keys(r.body)[1] === task && step(r.body, task)?.done === false && step(r.body, task)?.manual === false, { status: r.status, keys: keys(r.body), body: r.status === 200 ? undefined : r.body });
  }
  await open(A, ['analytics']);
  r = await v2(A);
  check('« analytics » seul ne propose aucune tâche (il ne fait que lire) : les modules du métier suivent la fiche société', JSON.stringify(keys(r.body)) === JSON.stringify(['company', 'sector:bookings', 'sector:rooms', 'sector:agencies', 'sector:packages', 'sector:guest_requests']), keys(r.body));
  await open(A, catalog);

  console.log('\n— Les tâches se font d’après les données de chaque module —');
  const mk = async (method, path, body, label, status = [200, 201]) => {
    const x = await call(method, path, { token: A.token, body });
    check(`création : ${label}`, status.includes(x.status), x);
    return x.body;
  };
  r = await call('PUT', '/company', { token: A.token, body: { legalName: 'Hôtel Carthage SARL', taxId: '1234567X/A/M/000', address: '12 rue de Carthage', city: 'Tunis' } });
  check('fiche société complétée', r.status === 200, r);
  const client = await mk('POST', '/clients', { name: 'Client Un', email: 'un@client.tn', phone: '71 000 001' }, 'client');
  const product = await mk('POST', '/products', { name: 'Chambre double', sku: 'TSK-1', price: 100, quantity: 20 }, 'produit avec stock initial');
  const stockReasons = async () => (await db.query(`SELECT DISTINCT "reason" FROM stock_movements WHERE "userId" = $1`, [A.id])).rows.map((x) => x.reason).sort();
  check('le stock initial du produit a créé un mouvement « opening » (mouvement automatique)', (await stockReasons()).includes('opening'), await stockReasons());
  await mk('POST', '/sales', { productId: product.id, quantity: 1, unitPrice: 100, status: 'paid', clientName: 'Client Un' }, 'vente');
  await mk('POST', '/purchases', { productId: product.id, quantity: 5, unitPrice: 60, supplierName: 'Fournisseur Un', status: 'received' }, 'achat reçu');
  const autoReasons = await stockReasons();
  check('la vente et l’achat ont eux aussi créé des mouvements de stock (automatiques)', autoReasons.some((x) => x !== 'opening'), autoReasons);

  await open(A, ['stock']);
  r = await v2(A);
  check('stock : ni le stock initial, ni une vente, ni un achat ne comptent comme une tâche faite', step(r.body, 'stock')?.done === false, r.body.checklist);
  await open(A, catalog);
  await mk('POST', '/stock/adjustments', { productId: product.id, quantity: -1, reason: 'loss' }, 'ajustement de stock (perte)');

  await mk('POST', '/categories', { name: 'Chambres' }, 'catégorie');
  await mk('POST', '/suppliers', { name: 'Fournisseur Un', email: 'f1@test.tn', phone: '71 000 002' }, 'fournisseur');
  await mk('POST', '/documents', { type: 'quote', partyId: client.id, lines: [{ productId: product.id, quantity: 1 }] }, 'devis');
  await mk('POST', '/orders', { clientName: 'Client Un', productName: 'Chambre double', quantity: 1, unitPrice: 100, status: 'pending' }, 'commande');
  await mk('POST', '/finance/expenses', { amount: 119, amountHT: 100, taxAmount: 19, taxRate: 19, category: 'Loyer', description: 'Loyer', date: new Date().toISOString().slice(0, 10), paymentMethod: 'transfer', vendor: 'SCI' }, 'dépense');
  await mk('POST', '/employees', { name: 'Ali Ben Salah', email: 'ali@test.tn', position: 'Réceptionniste', salary: 1500, status: 'active', createdAt: '2026-01-01' }, 'employé');
  await mk('POST', '/appointments', { title: 'Visite', resource: 'Salle 1', startAt: new Date(Date.UTC(2031, 5, 10, 9)).toISOString(), durationMinutes: 30 }, 'rendez-vous');
  await mk('POST', '/projects', { name: 'Rénovation' }, 'projet');
  await mk('POST', '/logistics/client/shipments', { clientName: 'Destinataire', address: '1 rue de Carthage', trackingNumber: 'TSK-1', amount: 10 }, 'envoi');
  await mk('POST', '/objectives', { title: 'Objectif', metric: 'revenue', targetValue: 1000, period: 'month' }, 'objectif');
  await mk('POST', '/reports/saved', { name: 'Rapport', type: 'sales', data: { total: 1 } }, 'rapport sauvegardé');

  const DONE = TASKS.filter(([task]) => task !== 'ai');
  for (const [task, mods] of DONE) {
    await open(A, mods);
    r = await v2(A);
    check(`module « ${mods[0]} » : la tâche « ${task} » est faite d’après les données (pas « passée »)`, r.status === 200 && step(r.body, task)?.done === true && step(r.body, task)?.manual === false, { keys: keys(r.body), step: step(r.body, task) });
  }
  await open(A, ['stock']);
  r = await v2(A);
  check('stock : un ajustement fait dans le module compte', step(r.body, 'stock')?.done === true && step(r.body, 'stock')?.manual === false, r.body.checklist);
  await open(A, ['ai']);
  r = await v2(A);
  check('assistant IA : encore à faire (aucune conversation)', step(r.body, 'ai')?.done === false, r.body.checklist);
  r = await call('PATCH', '/onboarding?v=2', { token: A.token, body: { aiUsed: true } });
  check('première conversation signalée par le navigateur : tâche faite (pas « passée »)', r.status === 200 && step(r.body, 'ai')?.done === true && step(r.body, 'ai')?.manual === false, r.body.checklist);

  await open(A, catalog);
  r = await v2(A);
  check('tous les modules ouverts, données saisies : les six tâches sont faites, le guide est terminé', r.body.checklist.done === 6 && r.body.checklist.total === 6 && r.body.checklist.completed === true, r.body.checklist);
  r = await call('DELETE', `/clients/${client.id}`, { token: A.token });
  r = await v2(A);
  check('une tâche faite le reste, même si la donnée est supprimée ensuite', step(r.body, 'client')?.done === true && r.body.checklist.completed === true, r.body.checklist);

  console.log('\n— Quelques modules ouverts : les modules ouverts d’abord, puis le métier —');
  await open(A, ['clients', 'products', 'invoices']);
  r = await v2(A);
  check('trois modules : fiche société, client, produit, devis, puis deux modules du métier (hôtellerie)', JSON.stringify(keys(r.body)) === JSON.stringify(['company', 'client', 'product', 'document', 'sector:bookings', 'sector:rooms']), keys(r.body));
  check('source « mixed » ; ce qui était fait le reste, le métier est à faire', r.body.checklist.source === 'mixed' && step(r.body, 'client').done && step(r.body, 'product').done && step(r.body, 'document').done && step(r.body, 'company').done && !step(r.body, 'sector:bookings').done && r.body.checklist.done === 4, r.body.checklist);
  await open(A, ['hr']);
  r = await v2(A);
  check('on ferme des modules, on en ouvre un autre : la liste est recomposée (fiche société, RH, puis le métier)', JSON.stringify(keys(r.body)) === JSON.stringify(['company', 'hr', 'sector:bookings', 'sector:rooms', 'sector:agencies', 'sector:packages']), keys(r.body));
  await open(A, catalog);
  r = await v2(A);
  check('on rouvre tout : la liste d’origine du module revient, avec ce qui était déjà fait', JSON.stringify(keys(r.body)) === JSON.stringify(['company', 'client', 'product', 'document', 'sale', 'purchase']) && r.body.checklist.completed === true, r.body.checklist);

  console.log('\n— Aucun module ERP ouvert : les tâches viennent des modules du métier —');
  const B = await signUp('tasks.b@test.tn', { sector: 'hospitality', enabledModules: [] });
  r = await v2(B);
  check('hôtellerie sans module ERP : fiche société, puis les cinq modules du métier dans l’ordre du secteur', r.status === 200 && JSON.stringify(keys(r.body)) === JSON.stringify(['company', 'sector:bookings', 'sector:rooms', 'sector:agencies', 'sector:packages', 'sector:guest_requests']), keys(r.body));
  check('source « sector », rien de fait, 6 tâches', r.body.checklist.source === 'sector' && r.body.checklist.total === 6 && r.body.checklist.done === 0, r.body.checklist);
  const first = step(r.body, 'sector:bookings');
  check('une tâche du métier porte son module et ses libellés dans les trois langues', first.kind === 'sector' && first.module === 'bookings' && first.label?.fr === 'Réservations' && typeof first.label?.en === 'string' && typeof first.label?.es === 'string' && typeof first.one?.fr === 'string' && typeof first.one?.en === 'string' && typeof first.one?.es === 'string', first);
  check('… sans exposer le code interne ni la requête', !('code' in first) && !JSON.stringify(r.body).includes('sector_records'), first);

  r = await call('POST', '/sector/records/bookings', { token: B.token, body: { title: 'Réservation de Mme Ben Ali' } });
  check('premier enregistrement du module « Réservations » créé', r.status === 201, r);
  const booking = r.body;
  r = await v2(B);
  check('« Réservations » : tâche faite d’après le premier enregistrement ; les autres modules du métier restent à faire', step(r.body, 'sector:bookings')?.done === true && step(r.body, 'sector:bookings')?.manual === false && step(r.body, 'sector:rooms')?.done === false && r.body.checklist.done === 1, r.body.checklist);
  r = await call('DELETE', `/sector/records/bookings/${booking.id}`, { token: B.token });
  check('l’enregistrement est archivé', r.status === 200, r);
  r = await v2(B);
  check('… la tâche reste faite (archivé ou non)', step(r.body, 'sector:bookings')?.done === true, r.body.checklist);

  r = await call('PATCH', '/onboarding?v=2', { token: B.token, body: { check: 'sector:rooms' } });
  check('un module du métier se passe à la main (« manual »)', r.status === 200 && step(r.body, 'sector:rooms')?.done === true && step(r.body, 'sector:rooms')?.manual === true && r.body.checklist.done === 2, r.body.checklist);
  r = await call('PATCH', '/onboarding?v=2', { token: B.token, body: { uncheck: 'sector:rooms' } });
  check('… et se reprend', r.status === 200 && step(r.body, 'sector:rooms')?.done === false && r.body.checklist.done === 1, r.body.checklist);
  for (const bad of ['sector:pirate', 'sector:work_orders', 'sector:', 'pirate', 'sector:Bookings']) {
    r = await call('PATCH', '/onboarding?v=2', { token: B.token, body: { check: bad } });
    check(`clé ${JSON.stringify(bad)} refusée (400) : pas un module de ce secteur`, r.status === 400, r);
  }
  r = await call('PATCH', '/onboarding?v=2', { token: B.token, body: { uncheck: 'sector:pirate' } });
  check('reprendre une clé inconnue : refusé (400)', r.status === 400, r);
  const stored = (await db.query(`SELECT "onboarding" FROM users WHERE id = $1`, [B.id])).rows[0].onboarding;
  check('rien d’inconnu n’est gardé en base ; la tâche constatée l’est (reached)', JSON.stringify(stored.checked || []) === '[]' && JSON.stringify(stored.reached) === JSON.stringify(['sector:bookings']), stored);

  console.log('\n— Un secteur de trois modules et la photo de profil —');
  const C = await signUp('tasks.c@test.tn', { sector: 'other', enabledModules: [] });
  r = await v2(C);
  check('secteur polyvalent sans module ERP : fiche société, trois modules du métier, photo de profil', JSON.stringify(keys(r.body)) === JSON.stringify(['company', 'sector:contracts', 'sector:assets', 'sector:requests', 'avatar']) && r.body.checklist.total === 5, keys(r.body));
  check('la photo de profil est à faire sur un compte neuf', step(r.body, 'avatar')?.done === false && step(r.body, 'avatar')?.kind === 'setup', r.body.checklist);
  await db.query(`UPDATE users SET avatar = '/uploads/avatars/test.png' WHERE id = $1`, [C.id]);
  r = await v2(C);
  check('… et faite dès qu’une photo existe', step(r.body, 'avatar')?.done === true, r.body.checklist);
  r = await call('PUT', '/company', { token: C.token, body: { legalName: 'Société C SARL', taxId: '7654321X/A/M/000', address: '1 avenue Habib Bourguiba', city: 'Tunis' } });
  r = await v2(C);
  check('fiche société complétée : tâche faite', step(r.body, 'company')?.done === true, r.body.checklist);

  console.log('\n— État partagé avec la liste d’origine —');
  r = await call('GET', '/onboarding?lang=fr', { token: A.token });
  check('liste d’origine d’un compte qui a utilisé v=2 : ses étapes constatées sont faites (client, produit, devis, assistant IA)', ['company', 'client', 'product', 'document', 'ai'].every((k) => step(r.body, k)?.done === true) && step(r.body, 'avatar')?.done === false, r.body.checklist);
  r = await call('PATCH', '/onboarding', { token: B.token, body: { tipSeen: 'clients' } });
  check('une modification faite par l’ancien écran réussit…', r.status === 200, r);
  const keep = (await db.query(`SELECT "onboarding" FROM users WHERE id = $1`, [B.id])).rows[0].onboarding;
  check('… et ne fait pas perdre les tâches du nouveau (reached « sector:bookings »)', Array.isArray(keep.reached) && keep.reached.includes('sector:bookings') && JSON.stringify(keep.tips) === '["clients"]', keep);
  r = await call('PATCH', '/onboarding?v=2', { token: B.token, body: { checklistHidden: true } });
  check('guide masqué (v=2)', r.status === 200 && r.body.checklist?.hidden === true && r.body.checklist.total === 6, r.body.checklist);
  r = await call('PATCH', '/onboarding?v=2', { token: B.token, body: { checklistHidden: false } });
  check('… puis réaffiché, avec ses tâches', r.status === 200 && r.body.checklist?.hidden === false && r.body.checklist.done === 1, r.body.checklist);
  r = await call('PATCH', '/onboarding?v=2', { token: B.token, body: {} });
  check('requête vide refusée (400)', r.status === 400, r);

  console.log('\n— Isolation entre sociétés —');
  const D = await signUp('tasks.d@test.tn', { sector: 'hospitality', enabledModules: catalog });
  r = await v2(D);
  check('une société neuve ne voit aucune donnée des autres : six tâches, aucune faite (A en a saisi dans tous les modules)', JSON.stringify(keys(r.body)) === JSON.stringify(['company', 'client', 'product', 'document', 'sale', 'purchase']) && r.body.checklist.done === 0, r.body.checklist);
  const leaks = [];
  for (const [task, mods] of TASKS) {
    await open(D, mods);
    r = await v2(D);
    if (r.status !== 200 || step(r.body, task)?.done !== false) leaks.push({ task, status: r.status, step: step(r.body, task) });
  }
  check(`société neuve : chacune des ${TASKS.length} tâches de module reste « à faire », malgré les données saisies par A dans tous ses modules`, leaks.length === 0, leaks);
  const E = await signUp('tasks.e@test.tn', { sector: 'hospitality', enabledModules: [] });
  r = await v2(E);
  check('les enregistrements de métier de B ne comptent pas pour une autre société du même secteur', step(r.body, 'sector:bookings')?.done === false && r.body.checklist.done === 0, r.body.checklist);
  r = await call('PATCH', '/onboarding?v=2', { token: E.token, body: { check: 'sector:bookings' } });
  r = await v2(B);
  check('passer une tâche chez E ne change rien chez B', step(r.body, 'sector:bookings')?.manual === false && r.body.checklist.done === 1, r.body.checklist);

  console.log('\n— Membre d’équipe et sans jeton —');
  r = await call('POST', '/team/members', { token: A.token, body: { email: 'tasks-vendeur@test.tn', name: 'Vendeur A', role: 'sales', password: 'Vendeur#2026' } });
  check('membre d’équipe créé', r.status === 201, r);
  r = await call('POST', '/auth/login', { body: { email: 'tasks-vendeur@test.tn', password: 'Vendeur#2026' } });
  const seller = r.body.access_token;
  r = await call('GET', '/onboarding?v=2&lang=fr', { token: seller });
  check('membre : pas de guide de démarrage (celui de la société est au propriétaire)', r.status === 200 && r.body.isOwner === false && r.body.checklist === null, r.body);
  r = await call('PATCH', '/onboarding?v=2', { token: seller, body: { check: 'hr' } });
  check('membre : ne peut pas passer une tâche (400)', r.status === 400, r);
  r = await call('PATCH', '/onboarding?v=2', { token: seller, body: { check: 'sector:bookings' } });
  check('membre : ni une tâche du métier (400)', r.status === 400, r);
  r = await call('GET', '/onboarding?v=2');
  check('sans jeton : 401', r.status === 401, r);

  await db.end();
  console.log(`\n${passes} ok, ${failures} échec(s)`);
  process.exit(failures ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
