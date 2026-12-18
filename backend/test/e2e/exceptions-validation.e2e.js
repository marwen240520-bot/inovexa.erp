// Phase 3 — routes de saisie qui n'ont PAS de DTO (exceptions justifiées dans docs/SECURITE-VALIDATION.md).
// Ces routes valident à la main dans leur service (liste fermée de champs, bornes, listes de valeurs). Cette suite le PROUVE route par route :
//   1. une saisie valide est acceptée ;
//   2. chaque type de valeur absurde (objet, liste, texte à la place d'un nombre, nombre hors bornes, date illisible, choix inconnu,
//      identifiant d'une autre société) est refusé en 400 — jamais 2xx, jamais 5xx ;
//   3. rien n'a été enregistré par les refus (compte des lignes avant / après, valeur relue).
// Un objet envoyé à la place d'un texte n'est plus jamais enregistré sous la forme « [object Object] ».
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
const rows = (b) => (Array.isArray(b) ? b : b && (b.items || b.rows || b.data)) || [];

(async () => {
  const signUp = async (email, companyName, sector) => {
    const r = await call('POST', '/auth/register', { body: { name: 'Gérant', companyName, email, phone: '22 535 181', password: PASSWORD, sector, acceptTerms: true } });
    if (r.status !== 201) throw new Error(`inscription ${email} : ${r.status} ${JSON.stringify(r.body)}`);
    return r.body.access_token;
  };
  const tk = await signUp('exc-a@test.tn', 'Société Exceptions', 'commerce');
  const tkMfg = await signUp('exc-m@test.tn', 'Usine Exceptions', 'manufacturing');
  for (const t of [tk, tkMfg]) {
    const mods = (await call('GET', '/account/modules', { token: t })).body;
    await call('PUT', '/account/modules', { token: t, body: { modules: (mods.modules || []).map((m) => m.key) } });
  }
  const a = (m, p, body) => call(m, p, { token: tk, body });
  const m = (mth, p, body) => call(mth, p, { token: tkMfg, body });
  const iso = new Date(Date.now() + 864e5).toISOString();

  // Une série de refus : chacun doit répondre 400 avec un message, et ne rien enregistrer (le nombre de lignes de `listPath` ne bouge pas).
  const refuseAll = async (title, send, cases, count) => {
    const before = count ? await count() : null;
    const bad = [];
    for (const [label, body] of cases) {
      const r = await send(body);
      if (r.status !== 400) bad.push(`${label} → ${r.status} ${r.text.slice(0, 90)}`);
    }
    const after = count ? await count() : null;
    check(`${title} : ${cases.length} saisies absurdes refusées en 400`, bad.length === 0, bad.slice(0, 6));
    if (count) check(`${title} : aucune ligne enregistrée par ces refus`, before === after, { before, after });
  };

  // ───────────────────────── Rendez-vous ─────────────────────────
  console.log('\n— Rendez-vous —');
  let r = await a('POST', '/appointments', { title: 'RDV valide', startAt: iso, durationMinutes: 30 });
  check('rendez-vous valide : 201', r.status === 201 && r.body.id, r);
  const appt = r.body;
  const apptCount = async () => rows((await a('GET', '/appointments')).body).length;
  await refuseAll('POST /appointments', (b) => a('POST', '/appointments', b), [
    ['objet à la place du titre', { title: { a: 1 }, startAt: iso }], ['liste à la place du titre', { title: ['x', 'y'], startAt: iso }], ['sans titre', { startAt: iso }], ['titre d\'un caractère', { title: 'a', startAt: iso }],
    ['début objet', { title: 'RDV', startAt: { a: 1 } }], ['début illisible', { title: 'RDV', startAt: 'pas une date' }], ['sans début', { title: 'RDV' }],
    ['durée 1 minute', { title: 'RDV', startAt: iso, durationMinutes: 1 }], ['durée 99 999', { title: 'RDV', startAt: iso, durationMinutes: 99999 }], ['durée texte', { title: 'RDV', startAt: iso, durationMinutes: 'abc' }], ['durée objet', { title: 'RDV', startAt: iso, durationMinutes: { a: 1 } }],
    ['fin avant début', { title: 'RDV', startAt: iso, endAt: new Date(Date.now() - 864e5).toISOString() }],
    ['personnes négatives', { title: 'RDV', startAt: iso, partySize: -3 }], ['personnes décimales', { title: 'RDV', startAt: iso, partySize: 1.5 }],
    ['prix négatif', { title: 'RDV', startAt: iso, price: -1 }], ['prix texte', { title: 'RDV', startAt: iso, price: 'abc' }], ['prix objet', { title: 'RDV', startAt: iso, price: { a: 1 } }],
    ['client d\'une autre société / inexistant', { title: 'RDV', startAt: iso, clientId: 999999 }], ['état inconnu', { title: 'RDV', startAt: iso, status: 'zzz' }], ['état objet', { title: 'RDV', startAt: iso, status: { a: 1 } }],
    ['notes objet', { title: 'RDV', startAt: iso, notes: { a: 1 } }], ['ressource liste', { title: 'RDV', startAt: iso, resource: ['x'] }],
  ], apptCount);
  await refuseAll('PUT /appointments/:id et PATCH …/status', (b) => (b.__patch ? a('PATCH', `/appointments/${appt.id}/status`, { status: b.__patch }) : a('PUT', `/appointments/${appt.id}`, b)), [
    ['titre objet', { title: { a: 1 } }], ['début illisible', { startAt: 'x' }], ['durée 1', { durationMinutes: 1 }], ['état inconnu', { status: 'zzz' }], ['prix négatif', { price: -5 }],
    ['PATCH état inconnu', { __patch: 'zzz' }], ['PATCH état objet', { __patch: { a: 1 } }],
  ]);
  r = await a('GET', `/appointments/${appt.id}`);
  check('rendez-vous intact après les refus (titre, état)', r.status === 200 && r.body.title === 'RDV valide' && r.body.status !== 'zzz', r.body);

  // ───────────────────────── Objectifs ─────────────────────────
  console.log('\n— Objectifs —');
  r = await a('POST', '/objectives', { title: 'Objectif valide', metric: 'revenue', targetValue: 1000, period: 'month' });
  check('objectif valide : 201', r.status === 201 && r.body.id, r);
  const obj = r.body;
  const objCount = async () => rows((await a('GET', '/objectives')).body).length;
  await refuseAll('POST /objectives', (b) => a('POST', '/objectives', b), [
    ['sans titre', { metric: 'revenue', targetValue: 1, period: 'month' }], ['titre objet', { title: { a: 1 }, metric: 'revenue', targetValue: 1, period: 'month' }], ['titre liste', { title: ['x'], metric: 'revenue', targetValue: 1, period: 'month' }],
    ['indicateur inconnu', { title: 'O', metric: 'zzz', targetValue: 1, period: 'month' }], ['indicateur objet', { title: 'O', metric: { a: 1 }, targetValue: 1, period: 'month' }],
    ['cible négative', { title: 'O', metric: 'revenue', targetValue: -5, period: 'month' }], ['cible texte', { title: 'O', metric: 'revenue', targetValue: 'abc', period: 'month' }], ['cible 1e15', { title: 'O', metric: 'revenue', targetValue: 1e15, period: 'month' }], ['cible objet', { title: 'O', metric: 'revenue', targetValue: { a: 1 }, period: 'month' }],
    ['période inconnue', { title: 'O', metric: 'revenue', targetValue: 1, period: 'zzz' }], ['période personnalisée sans dates', { title: 'O', metric: 'revenue', targetValue: 1, period: 'custom' }],
    ['dates inversées', { title: 'O', metric: 'revenue', targetValue: 1, period: 'custom', startDate: '2027-02-01', endDate: '2027-01-01' }], ['dates illisibles', { title: 'O', metric: 'revenue', targetValue: 1, period: 'custom', startDate: 'x', endDate: 'y' }],
  ], objCount);
  await refuseAll('PUT /objectives/:id', (b) => a('PUT', `/objectives/${obj.id}`, b), [
    ['cible négative', { title: 'Objectif valide', metric: 'revenue', targetValue: -1, period: 'month' }], ['valeur actuelle négative (objectif libre)', { title: 'Objectif valide', metric: 'manual', targetValue: 10, period: 'month', currentValue: -1 }], ['valeur actuelle texte (objectif libre)', { title: 'Objectif valide', metric: 'manual', targetValue: 10, period: 'month', currentValue: 'abc' }], ['titre objet', { title: { a: 1 }, metric: 'revenue', targetValue: 10, period: 'month' }],
  ]);

  // ───────────────────────── Projets et tâches ─────────────────────────
  console.log('\n— Projets et tâches —');
  r = await a('POST', '/projects', { name: 'Projet valide', budget: 1000, startDate: '2027-01-01', endDate: '2027-03-01' });
  check('projet valide : 201', r.status === 201 && r.body.id, r);
  const proj = r.body;
  const projCount = async () => rows((await a('GET', '/projects')).body).length;
  await refuseAll('POST /projects', (b) => a('POST', '/projects', b), [
    ['sans nom', { description: 'x' }], ['nom objet', { name: { a: 1 } }], ['nom liste', { name: ['x', 'y'] }], ['nom d\'un caractère', { name: 'a' }],
    ['budget négatif', { name: 'Projet', budget: -1 }], ['budget texte', { name: 'Projet', budget: 'abc' }], ['budget objet', { name: 'Projet', budget: { a: 1 } }], ['coût énorme', { name: 'Projet', cost: 1e12 }],
    ['début illisible', { name: 'Projet', startDate: 'pas-date' }], ['début objet', { name: 'Projet', startDate: { a: 1 } }], ['fin avant début', { name: 'Projet', startDate: '2027-05-01', endDate: '2027-01-01' }],
    ['état inconnu', { name: 'Projet', status: 'zzz' }], ['priorité inconnue', { name: 'Projet', priority: 'urgent' }], ['avancement 150', { name: 'Projet', progress: 150 }], ['avancement texte', { name: 'Projet', progress: 'abc' }],
    ['client inexistant', { name: 'Projet', clientId: 999999 }], ['description objet', { name: 'Projet', description: { a: 1 } }],
  ], projCount);
  r = await a('POST', `/projects/${proj.id}/tasks`, { title: 'Tâche valide' });
  check('tâche valide : 201', r.status === 201 && (r.body.tasks || []).length === 1, r);
  const taskId = (r.body.tasks || [])[0]?.id;
  const taskCount = async () => ((await a('GET', `/projects/${proj.id}`)).body.tasks || []).length;
  await refuseAll('POST /projects/:id/tasks', (b) => a('POST', `/projects/${proj.id}/tasks`, b), [
    ['sans titre', {}], ['titre vide', { title: '   ' }], ['titre objet', { title: { a: 1 } }], ['état inconnu', { title: 'T', status: 'zzz' }], ['échéance illisible', { title: 'T', dueDate: 'x' }], ['responsable objet', { title: 'T', assignee: { a: 1 } }],
  ], taskCount);
  await refuseAll('PATCH /projects/:id/tasks/:taskId', (b) => a('PATCH', `/projects/${proj.id}/tasks/${taskId}`, b), [['état inconnu', { status: 'zzz' }], ['titre objet', { title: { a: 1 } }], ['échéance illisible', { dueDate: 'x' }]]);
  await refuseAll('PUT /projects/:id', (b) => a('PUT', `/projects/${proj.id}`, b), [['nom objet', { name: { a: 1 } }], ['avancement -5', { progress: -5 }], ['budget -1', { budget: -1 }], ['état objet', { status: { a: 1 } }]]);
  r = await a('GET', `/projects/${proj.id}`);
  check('projet intact après les refus', r.status === 200 && r.body.name === 'Projet valide' && Number(r.body.budget) === 1000, r.body);

  // ───────────────────────── Transporteurs et expéditions ─────────────────────────
  console.log('\n— Transporteurs et expéditions —');
  r = await a('POST', '/transporteurs', { name: 'Transporteur valide', email: 'exc-trp@test.tn', password: PASSWORD, phone: '22 535 181' });
  check('transporteur valide : 201', r.status === 201 && r.body.id, r);
  const trp = r.body;
  const trpCount = async () => rows((await a('GET', '/transporteurs')).body).length;
  await refuseAll('POST /transporteurs', (b) => a('POST', '/transporteurs', b), [
    ['sans nom', { email: 'x1@test.tn', password: PASSWORD }], ['nom objet', { name: { a: 1 }, email: 'x2@test.tn', password: PASSWORD }], ['nom d\'un caractère', { name: 'a', email: 'x3@test.tn', password: PASSWORD }],
    ['email objet', { name: 'Trans', email: { a: 1 }, password: PASSWORD }], ['email sans @', { name: 'Trans', email: 'pas-un-email', password: PASSWORD }], ['sans mot de passe', { name: 'Trans', email: 'x4@test.tn' }],
    ['mot de passe objet', { name: 'Trans', email: 'x5@test.tn', password: { a: 1 } }], ['mot de passe liste', { name: 'Trans', email: 'x6@test.tn', password: ['Essai#2026ok'] }], ['mot de passe faible', { name: 'Trans', email: 'x7@test.tn', password: 'abc' }],
    ['téléphone objet', { name: 'Trans', email: 'x8@test.tn', password: PASSWORD, phone: { a: 1 } }],
  ], trpCount);
  await refuseAll('PUT /transporteurs/:id', (b) => a('PUT', `/transporteurs/${trp.id}`, b), [['nom objet', { name: { a: 1 }, email: 'exc-trp@test.tn' }], ['email illisible', { name: 'T2', email: 'x' }]]);

  r = await a('POST', '/logistics/client/shipments', { clientName: 'Destinataire valide', address: '1 rue de Carthage', trackingNumber: 'EXC-1', amount: 10 });
  check('expédition valide : 201', r.status === 201 && r.body.id, r);
  const shp = r.body;
  const shpCount = async () => rows((await a('GET', '/logistics/client/shipments')).body).length;
  await refuseAll('POST /logistics/client/shipments', (b) => a('POST', '/logistics/client/shipments', b), [
    ['sans destinataire', { address: '1 rue' }], ['destinataire objet', { clientName: { a: 1 }, address: '1 rue' }], ['destinataire liste', { clientName: ['x'], address: '1 rue' }], ['sans adresse', { clientName: 'D' }], ['adresse objet', { clientName: 'D', address: { a: 1 } }],
    ['adresse trop longue', { clientName: 'D', address: 'x'.repeat(301) }], ['suivi objet', { clientName: 'D', address: '1 rue', trackingNumber: { a: 1 } }],
    ['montant négatif', { clientName: 'D', address: '1 rue', amount: -1 }], ['montant texte', { clientName: 'D', address: '1 rue', amount: 'abc' }], ['montant objet', { clientName: 'D', address: '1 rue', amount: { a: 1 } }], ['montant énorme', { clientName: 'D', address: '1 rue', amount: 1e12 }],
    ['livraison illisible', { clientName: 'D', address: '1 rue', estimatedDelivery: 'pas-date' }], ['état inconnu', { clientName: 'D', address: '1 rue', status: 'zzz' }],
    ['transporteur inexistant', { clientName: 'D', address: '1 rue', transporteurId: 999999 }], ['transporteur texte', { clientName: 'D', address: '1 rue', transporteurId: 'abc' }], ['téléphone objet', { clientName: 'D', address: '1 rue', phone: { a: 1 } }],
  ], shpCount);
  await refuseAll('PUT / assign / status d\'une expédition', (b) => (b.__assign !== undefined ? a('PATCH', `/logistics/client/shipments/${shp.id}/assign`, { transporteurId: b.__assign }) : b.__status !== undefined ? a('PATCH', `/logistics/client/shipments/${shp.id}/status`, { status: b.__status }) : a('PUT', `/logistics/client/shipments/${shp.id}`, b)), [
    ['PUT adresse objet', { address: { a: 1 } }], ['PUT montant négatif', { amount: -1 }], ['assign texte', { __assign: 'abc' }], ['assign inexistant', { __assign: 999999 }], ['assign négatif', { __assign: -4 }],
    ['status inconnu', { __status: 'zzz' }], ['status objet', { __status: { a: 1 } }], ['status liste', { __status: ['delivered'] }],
  ]);
  r = await a('GET', `/logistics/client/shipments/${shp.id}`);
  check('expédition intacte après les refus', r.status === 200 && r.body.address === '1 rue de Carthage' && r.body.status === 'pending' && !r.body.transporteurId, r.body);
  // Le transporteur (compte à part) ne peut changer que le statut des colis qui lui sont confiés, avec un statut connu.
  r = await a('PATCH', `/logistics/client/shipments/${shp.id}/assign`, { transporteurId: trp.id });
  check('assignation valide au transporteur : 200', r.status === 200 && r.body.transporteurId === trp.id, r);
  const login = await call('POST', '/auth/login', { body: { email: 'exc-trp@test.tn', password: PASSWORD } });
  check('le transporteur se connecte', login.status === 200 && login.body.access_token, login);
  const t = (mth, p, body) => call(mth, p, { token: login.body.access_token, body });
  {
    const bad = [];
    for (const [label, status] of [['inconnu', 'zzz'], ['objet', { a: 1 }], ['liste', ['delivered']], ['vide', '']]) {
      const x = await t('PATCH', `/transporteur/shipments/${shp.id}/status`, { status });
      if (x.status !== 400) bad.push(`${label} → ${x.status} ${x.text.slice(0, 80)}`);
    }
    check('PATCH /transporteur/shipments/:id/status : 4 statuts absurdes refusés en 400 (une liste [\'delivered\'] n\'est plus enregistrée sous la forme {"delivered"})', bad.length === 0, bad);
    // Ancienne route /logistics/transporteur/… : le compte transporteur n'y a pas accès (403) ; jamais de 2xx ni de 5xx.
    const old = [];
    for (const status of ['zzz', { a: 1 }, ['delivered'], 'delivered']) {
      const x = await t('PATCH', `/logistics/transporteur/shipments/${shp.id}/status`, { status });
      if (x.status < 400 || x.status >= 500) old.push(`${JSON.stringify(status)} → ${x.status}`);
    }
    check('PATCH /logistics/transporteur/shipments/:id/status : refusée pour le compte transporteur, jamais 2xx ni 5xx', old.length === 0, old);
  }
  r = await a('GET', `/logistics/client/shipments/${shp.id}`);
  check('le colis n\'a pas changé de statut', r.body.status === 'pending', r.body);

  // ───────────────────────── Société, paie, caisse ─────────────────────────
  console.log('\n— Société, paie, caisse —');
  r = await a('PUT', '/company', { legalName: 'Société Exceptions SARL', city: 'Tunis', defaultPaymentTermsDays: 45 });
  check('société valide : 200', r.status === 200 && r.body.legalName === 'Société Exceptions SARL' && r.body.defaultPaymentTermsDays === 45, r);
  await refuseAll('PUT /company', (b) => a('PUT', '/company', b), [
    ['raison sociale objet', { legalName: { a: 1 } }], ['raison sociale null', { legalName: null }], ['adresse liste', { address: ['x'] }], ['ville nombre', { city: 5 }], ['site web booléen', { website: true }], ['nom trop long', { legalName: 'x'.repeat(201) }],
    ['pays inconnu', { countryCode: 'ZZ' }], ['code pays long', { countryCode: 'TUN' }], ['devise inconnue', { currency: 'ZZZ' }], ['devise texte long', { currency: 'euro' }], ['TVA 150', { defaultVatRate: 150 }], ['TVA texte', { defaultVatRate: 'abc' }], ['TVA liste', { defaultVatRate: [] }],
    ['timbre négatif', { stampDutyAmount: -1 }], ['délai décimal', { defaultPaymentTermsDays: 1.5 }], ['délai énorme', { defaultPaymentTermsDays: 99999 }], ['capital énorme', { shareCapital: 1e15 }],
    ['numérotation texte', { numbering: 'FA' }], ['numérotation liste', { numbering: ['FA'] }], ['préfixe objet', { numbering: { invoice: { a: 1 } } }], ['préfixe invalide', { numbering: { invoice: 'fa!' } }],
    ['plan comptable valeur nombre', { accountMap: { receivables: 411 } }], ['plan comptable texte', { accountMap: 'x' }], ['timbre drapeau', { stampDutyEnabled: 'peut-etre' }], ['barème inconnu', { stampScale: 'zzz' }],
    ['TVA liste de taux absurdes', { vatRates: [150] }], ['TVA objet', { vatRates: { a: 1 } }], ['logo pas une image', { logoDataUrl: 'pas-une-image' }], ['logo objet', { logoDataUrl: { a: 1 } }],
  ]);
  r = await a('PUT', '/company', { payrollSettings: { cnssEmployeeRate: 'abc', brackets: 'x' }, legalName: 'Société Exceptions SARL' });
  check('PUT /company ignore payrollSettings (le barème se règle par /hr/payroll/settings)', r.status === 200, r);
  r = await a('GET', '/hr/payroll/settings');
  check('le barème de paie est resté valide (nombres et tranches)', r.status === 200 && typeof r.body.cnssEmployeeRate === 'number' && Array.isArray(r.body.brackets) && r.body.brackets.length > 0, r.body);

  await refuseAll('PUT /hr/payroll/settings', (b) => a('PUT', '/hr/payroll/settings', b), [
    ['taux 150', { cnssEmployeeRate: 150 }], ['taux négatif', { cnssEmployeeRate: -1 }], ['taux texte', { cnssEmployeeRate: 'abc' }], ['taux objet', { cnssEmployeeRate: { a: 1 } }],
    ['barème texte', { brackets: 'x' }], ['barème vide', { brackets: [] }], ['barème [null]', { brackets: [null] }], ['tranche texte', { brackets: ['x'] }], ['tranche sans taux', { brackets: [{ upTo: null }] }], ['plafonds décroissants', { brackets: [{ upTo: 100, rate: 10 }, { upTo: 50, rate: 20 }, { upTo: null, rate: 30 }] }],
    ['13 tranches', { brackets: Array.from({ length: 13 }, (_, i) => ({ upTo: i === 12 ? null : (i + 1) * 100, rate: 10 })) }], ['semaine de travail invalide', { workingWeek: [9] }], ['semaine de travail texte', { workingWeek: 'x' }],
  ]);
  r = await a('PUT', '/hr/payroll/settings', { cnssEmployeeRate: 9.18 });
  check('barème valide : 200', r.status === 200 && Number(r.body.cnssEmployeeRate) === 9.18, r);

  r = await a('POST', '/products', { name: 'Produit caisse', sku: 'EXC-P1', price: 5, quantity: 0 });
  const prod = r.body;
  await a('POST', '/stock/adjustments', { productId: prod.id, quantity: 10, reason: 'opening', unitCost: 2 });
  const stockOf = async () => { const x = rows((await a('GET', '/stock/levels')).body).find((l) => l.productId === prod.id); return x ? Number(x.quantity) : null; };
  const stock0 = await stockOf();
  const line = (o = {}) => ({ productId: prod.id, quantity: 1, ...o });
  await refuseAll('POST /pos/checkout', (b) => a('POST', '/pos/checkout', b), [
    ['sans mode', { lines: [line()] }], ['mode inconnu', { mode: 'zzz', lines: [line()] }], ['mode objet', { mode: { a: 1 }, lines: [line()] }], ['sans lignes', { mode: 'sale' }], ['lignes vides', { mode: 'sale', lines: [] }], ['lignes texte', { mode: 'sale', lines: 'x' }], ['lignes objet', { mode: 'sale', lines: { a: 1 } }],
    ['101 lignes', { mode: 'sale', lines: Array.from({ length: 101 }, () => line()) }], ['ligne texte', { mode: 'sale', lines: ['x'] }], ['ligne nulle', { mode: 'sale', lines: [null] }],
    ['produit 0', { mode: 'sale', lines: [line({ productId: 0 })] }], ['produit texte', { mode: 'sale', lines: [line({ productId: 'abc' })] }], ['produit objet', { mode: 'sale', lines: [line({ productId: { a: 1 } })] }],
    ['quantité 0', { mode: 'sale', lines: [line({ quantity: 0 })] }], ['quantité décimale', { mode: 'sale', lines: [line({ quantity: 1.5 })] }], ['quantité texte', { mode: 'sale', lines: [line({ quantity: 'abc' })] }], ['quantité 100 001', { mode: 'sale', lines: [line({ quantity: 100001 })] }], ['quantité objet', { mode: 'sale', lines: [line({ quantity: { a: 1 } })] }],
    ['prix négatif', { mode: 'sale', lines: [line({ unitPrice: -1 })] }], ['prix texte', { mode: 'sale', lines: [line({ unitPrice: 'abc' })] }], ['prix énorme', { mode: 'sale', lines: [line({ unitPrice: 1e12 })] }],
    ['stock insuffisant', { mode: 'sale', lines: [line({ quantity: 1000 })] }],
  ]);
  check('caisse : le stock n\'a pas bougé après les refus', (await stockOf()) === stock0, { stock0, now: await stockOf() });
  r = await a('POST', '/pos/checkout', { mode: 'sale', lines: [line()] });
  check('encaissement valide : 201', r.status === 201, r);
  check('caisse : le stock baisse de 1 après une vente valide', (await stockOf()) === stock0 - 1, { stock0, now: await stockOf() });

  r = await a('PATCH', '/onboarding', { welcomeSeen: true });
  check('guide de démarrage : saisie valide acceptée', r.status === 200, r);
  const bad = [];
  for (const [label, body] of [['objet vide', {}], ['liste', ['x']], ['texte', 'x'], ['champ inconnu', { zzz: 1 }], ['mauvais types', { welcomeSeen: 'oui', checklistHidden: 'x', tipSeen: { a: 1 }, check: 5 }]]) {
    const x = await a('PATCH', '/onboarding', body);
    if (x.status !== 400) bad.push(`${label} → ${x.status}`);
  }
  check('PATCH /onboarding : rien d\'utilisable → 400 (liste fermée de champs)', bad.length === 0, bad);

  // ───────────────────────── Enregistrements des modules sectoriels ─────────────────────────
  console.log('\n— Modules sectoriels (enregistrements) —');
  const pack = (await m('GET', '/sector/pack')).body;
  const modules = (pack.modules || pack.pack?.modules || []);
  check('le secteur industrie expose ses modules', modules.length >= 5, Object.keys(pack));
  // Un module qui utilise la date, l'échéance, le montant et la quantité : tous les contrôles s'appliquent à lui.
  const mod = modules.find((x) => x.date && x.due && x.amount && x.quantity) || modules.find((x) => x.date && x.amount) || modules[0];
  const numField = (mod.fields || []).find((f) => f.type === 'number' || f.type === 'money');
  const dateField = (mod.fields || []).find((f) => f.type === 'date');
  const selField = (mod.fields || []).find((f) => f.type === 'select');
  const reqFields = (mod.fields || []).filter((f) => f.required);
  const baseData = {};
  for (const f of reqFields) baseData[f.key] = f.type === 'number' ? 1 : f.type === 'date' ? '2027-01-15' : f.type === 'select' ? f.options[0].value : f.type === 'boolean' ? true : 'Valeur';
  r = await m('POST', `/sector/records/${mod.key}`, { title: 'Enregistrement valide', data: baseData });
  check(`enregistrement valide dans « ${mod.key} » : 201`, r.status === 201 && r.body.id, r);
  const recCount = async () => rows((await m('GET', `/sector/records/${mod.key}`)).body).length;
  const cases = [
    ['sans titre', { data: baseData }], ['titre objet', { title: { a: 1 }, data: baseData }], ['titre liste', { title: ['x'], data: baseData }], ['titre trop long', { title: 'x'.repeat(201), data: baseData }],
    ['statut inconnu', { title: 'R', status: 'zzz', data: baseData }], ['statut objet', { title: 'R', status: { a: 1 }, data: baseData }],
  ];
  if (mod.amount) cases.push(['montant texte', { title: 'R', amount: 'abc', data: baseData }], ['montant objet', { title: 'R', amount: { a: 1 }, data: baseData }], ['montant énorme', { title: 'R', amount: 1e30, data: baseData }]);
  if (mod.quantity) cases.push(['quantité texte', { title: 'R', quantity: 'abc', data: baseData }], ['quantité objet', { title: 'R', quantity: { a: 1 }, data: baseData }]);
  if (mod.date) cases.push(['date illisible', { title: 'R', recordDate: 'pas-date', data: baseData }], ['date objet', { title: 'R', recordDate: { a: 1 }, data: baseData }]);
  if (mod.due) cases.push(['échéance illisible', { title: 'R', dueDate: 'pas-date', data: baseData }]);
  if (mod.date && mod.due) cases.push(['échéance avant la date', { title: 'R', recordDate: '2027-05-01', dueDate: '2027-01-01', data: baseData }]);
  if (numField) cases.push([`champ nombre « ${numField.key} » texte`, { title: 'R', data: { ...baseData, [numField.key]: 'abc' } }], [`champ nombre « ${numField.key} » objet`, { title: 'R', data: { ...baseData, [numField.key]: { a: 1 } } }], [`champ nombre « ${numField.key} » énorme`, { title: 'R', data: { ...baseData, [numField.key]: 1e30 } }]);
  if (dateField) cases.push([`champ date « ${dateField.key} » illisible`, { title: 'R', data: { ...baseData, [dateField.key]: 'x' } }]);
  if (selField) cases.push([`champ choix « ${selField.key} » inconnu`, { title: 'R', data: { ...baseData, [selField.key]: 'zzz' } }]);
  await refuseAll(`POST /sector/records/${mod.key}`, (b) => m('POST', `/sector/records/${mod.key}`, b), cases, recCount);
  r = await m('POST', '/sector/records/zzz_inconnu', { title: 'x' });
  check('module inconnu : refusé (404 ou 400), jamais 2xx ni 5xx', [400, 404].includes(r.status), r);

  // ───────────────────────── Administration plateforme (secteurs, catégories, articles, prestations) ─────────────────────────
  console.log('\n— Administration des secteurs (compte plateforme) —');
  const { Client } = require('pg');
  const bcrypt = require('bcrypt');
  const pg = new Client({ connectionString: process.env.SUPER_DATABASE_URL || process.env.DATABASE_URL });
  await pg.connect();
  await pg.query(`INSERT INTO users (email, password, name, role, modules) VALUES ($1, $2, 'Admin', 'admin', '{}') ON CONFLICT DO NOTHING`, ['exc-admin@test.tn', bcrypt.hashSync(PASSWORD, 8)]);
  await pg.end();
  const adm = await call('POST', '/auth/login', { body: { email: 'exc-admin@test.tn', password: PASSWORD } });
  const ad = (mth, p, body) => call(mth, p, { token: adm.body.access_token, body });
  check('compte plateforme connecté', adm.status === 200 && adm.body.access_token, adm);
  r = await ad('POST', '/admin/sectors', { code: 'exc-test', name: 'Secteur de test', description: 'Test' });
  check('secteur valide : 201', r.status === 201 && r.body.id, r);
  const sector = r.body;
  const sectorCount = async () => rows((await ad('GET', '/admin/sectors')).body).length;
  await refuseAll('POST /admin/sectors', (b) => ad('POST', '/admin/sectors', b), [
    ['sans code', { name: 'S' }], ['code objet', { code: { a: 1 }, name: 'S' }], ['code invalide', { code: 'Code Invalide!', name: 'S' }], ['sans nom', { code: 'exc-x1' }], ['nom objet', { code: 'exc-x2', name: { a: 1 } }], ['nom liste', { code: 'exc-x3', name: ['x'] }], ['nom trop long', { code: 'exc-x4', name: 'x'.repeat(121) }],
    ['modules texte', { code: 'exc-x5', name: 'S', modules: 'stock' }], ['module inconnu', { code: 'exc-x6', name: 'S', modules: ['zzz'] }], ['recommandations objet', { code: 'exc-x7', name: 'S', recommendations: [{ a: 1 }] }], ['description objet', { code: 'exc-x8', name: 'S', description: { a: 1 } }],
  ], sectorCount);
  r = await ad('POST', `/admin/sectors/${sector.id}/categories`, { name: 'Catégorie de test' });
  check('catégorie valide : 201', r.status === 201 && r.body.id, r);
  const cat = r.body;
  await refuseAll('catégories de secteur', (b) => (b.__patch ? ad('PATCH', `/admin/sectors/${sector.id}/categories/${cat.id}`, b.__patch) : ad('POST', `/admin/sectors/${sector.id}/categories`, b)), [
    ['sans nom', {}], ['nom objet', { name: { a: 1 } }], ['parent inexistant', { name: 'C', parentId: 999999 }], ['PATCH nom objet', { __patch: { name: { a: 1 } } }],
  ]);
  r = await ad('POST', `/admin/sectors/${sector.id}/items`, { name: 'Article de test', kind: 'product', categoryId: cat.id, purchasePrice: 5, sellingPrice: 10 });
  check('article valide : 201', r.status === 201 && r.body.id, r);
  const item = r.body;
  await refuseAll('articles de secteur', (b) => (b.__patch ? ad('PATCH', `/admin/sectors/${sector.id}/items/${item.id}`, b.__patch) : ad('POST', `/admin/sectors/${sector.id}/items`, b)), [
    ['sans nom', { kind: 'product' }], ['nom objet', { name: { a: 1 }, kind: 'product' }], ['type inconnu', { name: 'A', kind: 'zzz' }], ['catégorie inexistante', { name: 'A', kind: 'product', categoryId: 999999 }],
    ['marge 99999', { name: 'A', kind: 'product', marginPct: 99999 }], ['marge texte', { name: 'A', kind: 'product', marginPct: 'abc' }], ['TVA 12', { name: 'A', kind: 'product', vatRate: 12 }],
    ['prix de vente négatif', { name: 'A', kind: 'product', sellingPrice: -1 }], ['prix de vente texte', { name: 'A', kind: 'product', sellingPrice: 'abc' }], ['prix de vente objet', { name: 'A', kind: 'product', sellingPrice: { a: 1 } }], ['coût négatif', { name: 'A', kind: 'product', purchasePrice: -1 }],
    ['unité objet', { name: 'A', kind: 'product', unit: { a: 1 } }], ['PATCH prix négatif', { __patch: { sellingPrice: -1 } }], ['PATCH nom objet', { __patch: { name: { a: 1 } } }],
  ]);
  r = await ad('POST', '/admin/service-offers', { name: 'Prestation de test', category: 'training', priceUnit: 'one_time', price: 100 });
  check('prestation valide : 201', r.status === 201 && r.body.id, r);
  const offer = r.body;
  await refuseAll('prestations', (b) => (b.__patch ? ad('PATCH', `/admin/service-offers/${offer.id}`, b.__patch) : ad('POST', '/admin/service-offers', b)), [
    ['sans nom', { category: 'training', priceUnit: 'one_time' }], ['nom objet', { name: { a: 1 }, category: 'training', priceUnit: 'one_time' }], ['catégorie inconnue', { name: 'P', category: 'zzz', priceUnit: 'one_time' }], ['unité inconnue', { name: 'P', category: 'training', priceUnit: 'zzz' }],
    ['prix négatif', { name: 'P', category: 'training', priceUnit: 'one_time', price: -1 }], ['prix texte', { name: 'P', category: 'training', priceUnit: 'one_time', price: 'abc' }], ['secteur inconnu', { name: 'P', category: 'training', priceUnit: 'one_time', sectorCode: 'inconnu' }], ['secteur objet', { name: 'P', category: 'training', priceUnit: 'one_time', sectorCode: { a: 1 } }],
    ['PATCH prix objet', { __patch: { price: { a: 1 } } }],
  ]);
  r = await ad('GET', '/admin/sectors');
  const mine = rows(r.body).find((x) => x.id === sector.id);
  check('secteur intact après les refus (nom, nombre de secteurs)', r.status === 200 && mine && mine.name === 'Secteur de test', r.body);

  console.log(`\n${passes} ok, ${failures} échec(s)`);
  process.exit(failures ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
