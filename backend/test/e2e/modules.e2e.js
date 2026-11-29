// Tests de bout en bout — Inovexa ERP est GRATUIT et 100 % en ligne :
//  1. secteur et modules choisis par le client lui-même : TOUS les modules sont gratuits, aucune formule ne les limite ;
//  2. agenda (rendez-vous) et projets : règles métier, isolation entre sociétés, droits liés aux modules.
// Lancé par run.sh sur une base neuve créée par les migrations (DATABASE_URL, BASE). Le serveur de l'ERP est démarré avec
// SMTP_* pointant vers le faux serveur d'emails démarré ci-dessous (voir fakes.js) : aucun vrai email, aucun accès à Internet.
const { Client } = require('pg');
const bcrypt = require('bcrypt');
const { startFakeSmtp } = require('./fakes');

const BASE = process.env.BASE || 'http://127.0.0.1:4101';
let passes = 0, failures = 0;
function check(name, cond, extra) {
  if (cond) { passes++; console.log('  ok  ', name); }
  else { failures++; console.log('  FAIL', name, extra !== undefined ? JSON.stringify(extra).slice(0, 600) : ''); }
}
async function call(method, path, opts = {}) {
  const res = await fetch(BASE + path, {
    method,
    headers: { 'Content-Type': 'application/json', ...(opts.token ? { Authorization: `Bearer ${opts.token}` } : {}), ...(opts.headers || {}) },
    body: opts.body !== undefined ? JSON.stringify(opts.body) : undefined,
  });
  const text = await res.text();
  let body; try { body = JSON.parse(text); } catch { body = text; }
  return { status: res.status, body };
}
const PASSWORD = 'Essai#2026ok';
const signup = (over = {}) => ({ name: 'Sami Trabelsi', companyName: 'Société', email: 'x@test.tn', phone: '22 535 181', password: PASSWORD, sector: 'commerce', acceptTerms: true, ...over });
const slot = (h, m = 0) => new Date(Date.UTC(2031, 5, 10, h, m)).toISOString();

(async () => {
  const db = new Client({ connectionString: process.env.DATABASE_URL });
  await db.connect();
  const one = async (sql, params) => (await db.query(sql, params)).rows[0];
  const smtp = await startFakeSmtp(Number(process.env.FAKE_SMTP_PORT));

  /** Inscrit une société puis confirme son adresse avec le code reçu par email, comme le ferait le client. */
  const signUp = async (over) => {
    const seen = smtp.mails.length;
    const r = await call('POST', '/auth/register', { body: signup(over) });
    if (r.status !== 201) return { r };
    const user = { token: r.body.access_token, id: r.body.user.id, r, account: r.body.account };
    if (r.body.verification?.required) {
      const code = await smtp.codeFor(over.email, seen);
      user.verify = await call('POST', '/auth/verify-email-code', { token: user.token, body: { code } });
    }
    return user;
  };

  await db.query(`INSERT INTO users (email,password,name,role,modules) VALUES ($1,$2,'Admin','admin','{}')`, ['admin@test.tn', await bcrypt.hash('Admin#2026-secret', 10)]);
  let r = await call('POST', '/auth/login', { body: { email: 'admin@test.tn', password: 'Admin#2026-secret' } });
  const admin = r.body.access_token;
  let row;
  // Un commerce : l'agenda n'est pas dans son secteur (voir plus bas, droits liés aux modules).
  const P1 = await signUp({ email: 'p1@test.tn', companyName: 'Commerce P1', sector: 'commerce' });
  check('inscription gratuite : compte ouvert tout de suite, sans essai ni échéance', P1.r.status === 201 && P1.account.status === 'ACTIVE' && P1.account.free === true && !('endsAt' in P1.account) && !('trialEndsAt' in P1.account) && P1.verify?.body?.account?.blocked === false, P1.r.body);

  // ═════════════════════════ 1. Secteur et modules choisis par le client ═════════════════════════
  console.log('— Le client choisit lui-même son secteur et ses modules (tous gratuits)');
  const M1 = await signUp({ email: 'm1@test.tn', companyName: 'Restaurant M1', sector: 'restaurant' });
  const mod = (view, key) => view.modules.find((m) => m.key === key);
  r = await call('GET', '/account/modules', { token: M1.token });
  check('aucune formule : rien ne limite les modules, 15 secteurs au choix, modules conseillés pour le secteur', r.status === 200 && r.body.sector === 'restaurant' && !('plan' in r.body) && !('trial' in r.body) && r.body.modules.every((m) => !('included' in m)) && r.body.sectors.length === 15 && !r.body.modules.some((m) => ['dashboard', 'profile', 'settings'].includes(m.key)), r.body);
  check('restaurant : caisse, stock et agenda ouverts et conseillés ; projets et logistique fermés ; plus de module Production', mod(r.body, 'pos').enabled && mod(r.body, 'pos').recommended && mod(r.body, 'appointments').enabled && !mod(r.body, 'projects').enabled && !mod(r.body, 'logistics').enabled && !r.body.modules.some((m) => m.key === 'production') && !mod(r.body, 'projects').recommended, r.body.modules.map((m) => [m.key, m.enabled, m.recommended]));
  r = await call('POST', '/projects', { token: M1.token, body: { name: 'Saisi depuis la comptabilité' } });
  check('Projets n’est pas dans le secteur, mais la Comptabilité ouverte permet encore d’y écrire (compatibilité avec l’ancien écran)', r.status === 201 && r.body.userId === M1.id, r);
  r = await call('PUT', '/account/modules', { token: M1.token, body: { modules: ['sales', 'stock'] } });
  check('le client ferme tout sauf Ventes et Stock', r.status === 200 && mod(r.body, 'sales').enabled && mod(r.body, 'stock').enabled && !mod(r.body, 'finance').enabled && !mod(r.body, 'projects').enabled && !mod(r.body, 'pos').enabled, r.body.modules?.map((m) => [m.key, m.enabled]));
  r = await call('POST', '/projects', { token: M1.token, body: { name: 'Rénovation de la salle' } });
  check('ni Projets ni Comptabilité : écriture refusée (403 MODULE_DISABLED), sans parler d’abonnement', r.status === 403 && r.body.code === 'MODULE_DISABLED' && r.body.module === 'projects' && !/abonnement|formule/i.test(r.body.message), r);
  r = await call('PUT', '/account/modules', { token: M1.token, body: { modules: 'projects' } });
  check('liste de modules mal formée : 400', r.status === 400, r);
  r = await call('PUT', '/account/modules', { token: M1.token, body: { modules: ['sales', 'astrologie'] } });
  check('module inconnu : 400 avec son nom', r.status === 400 && /astrologie/.test(String(r.body.message)), r);
  const every = ['products', 'categories', 'stock', 'sales', 'purchases', 'pos', 'orders', 'clients', 'suppliers', 'invoices', 'hr', 'finance', 'logistics', 'appointments', 'projects', 'ai', 'reports', 'analytics', 'objectives'];
  r = await call('PUT', '/account/modules', { token: M1.token, body: { modules: every } });
  check('ERP gratuit : le client ouvre TOUS les modules lui-même, aucun n’est refusé', r.status === 200 && r.body.modules.length === 19 && r.body.modules.every((m) => m.enabled), r.body.modules?.map((m) => [m.key, m.enabled]));
  r = await call('PUT', '/account/modules', { token: M1.token, body: { modules: ['sales', 'stock', 'projects', 'logistics'] } });
  check('puis il garde Ventes, Stock, Projets et Logistique et ferme la caisse', r.status === 200 && mod(r.body, 'projects').enabled && mod(r.body, 'logistics').enabled && !mod(r.body, 'pos').enabled && mod(r.body, 'sales').enabled, r.body.modules?.map((m) => [m.key, m.enabled]));
  r = await call('GET', '/auth/me', { token: M1.token });
  check('l’ERP reflète ce choix tout de suite ; tableau de bord, profil et réglages restent toujours ouverts', r.body.modules.projects === true && r.body.modules.pos === false && r.body.modules.dashboard === true && r.body.modules.profile === true && r.body.modules.settings === true, r.body.modules);
  r = await call('POST', '/projects', { token: M1.token, body: { name: 'Rénovation de la salle' } });
  check('Projets ouvert : le projet se crée', r.status === 201 && r.body.userId === M1.id, r);
  r = await call('POST', '/team/members', { token: M1.token, body: { email: 'm1v@test.tn', name: 'Lecteur M1', role: 'viewer', password: 'Viewer#2026' } });
  r = await call('POST', '/auth/login', { body: { email: 'm1v@test.tn', password: 'Viewer#2026' } });
  const m1Viewer = r.body.access_token;
  r = await call('PUT', '/account/modules', { token: m1Viewer, body: { modules: ['sales', 'stock', 'projects', 'logistics', 'hr'] } });
  check('un membre d’équipe ne change pas les modules de la société (403)', r.status === 403, r);
  r = await call('PUT', '/account/sector', { token: m1Viewer, body: { sector: 'services' } });
  check('ni son secteur (403)', r.status === 403, r);
  r = await call('GET', '/account/modules', { token: m1Viewer });
  check('mais il peut les consulter', r.status === 200 && r.body.sector === 'restaurant', r);

  r = await call('PUT', '/account/sector', { token: M1.token, body: { sector: 'astrologie' } });
  check('secteur inconnu : 400', r.status === 400, r);
  r = await call('PUT', '/account/sector', { token: M1.token, body: { sector: 'construction' } });
  check('changement de secteur sans toucher aux modules : le secteur change, les modules choisis restent', r.status === 200 && r.body.sector === 'construction' && mod(r.body, 'projects').enabled && mod(r.body, 'logistics').enabled && !mod(r.body, 'pos').enabled, r.body.modules?.map((m) => [m.key, m.enabled]));
  r = await call('PUT', '/account/sector', { token: M1.token, body: { sector: 'construction', applyModules: true } });
  check('avec « reprendre les modules conseillés » : les modules deviennent ceux du secteur', r.status === 200 && r.body.modules.every((m) => m.enabled === m.recommended) && r.body.modules.some((m) => m.enabled), r.body.modules?.map((m) => [m.key, m.enabled, m.recommended]));
  row = await one('SELECT sector FROM users WHERE id = $1', [M1.id]);
  check('secteur enregistré', row.sector === 'construction', row);
  r = await call('GET', `/admin/audit?userId=${M1.id}&action=modules_changed`, { token: admin });
  const r2 = await call('GET', `/admin/audit?userId=${M1.id}&action=sector_changed`, { token: admin });
  check('journal : les changements de modules et de secteur du client sont tracés', r.body.total >= 3 && r2.body.total === 2, [r.body.total, r2.body.total]);

  // Équipe illimitée : plus aucune limite d'utilisateurs, même pour un compte qui en avait une avec une ancienne formule.
  await db.query(`UPDATE users SET "userLimit" = 2, "planCode" = 'starter' WHERE id = $1`, [M1.id]);
  for (let i = 0; i < 3; i++) {
    r = await call('POST', '/team/members', { token: M1.token, body: { email: `m1e${i}@test.tn`, name: `Équipier ${i}`, role: 'viewer', password: 'Viewer#2026' } });
    check(`collaborateur ${i + 2} invité : aucune limite d’utilisateurs (ancienne formule ignorée)`, r.status === 201, r);
  }
  r = await call('GET', '/account', { token: M1.token });
  check('GET /account : compte gratuit, équipe comptée, aucun champ de paiement', r.status === 200 && r.body.account.free === true && r.body.users.used === 5 && !('limit' in r.body.users) && !('payment' in r.body) && !('plan' in r.body) && !('renewal' in r.body), r.body);

  // ═════════════════════════ 2. Agenda et projets ═════════════════════════
  console.log('— Agenda : rendez-vous et réservations');
  const A1 = await signUp({ email: 'a1@test.tn', companyName: 'Cabinet Conseil A1', sector: 'services' });
  const A2 = await signUp({ email: 'a2@test.tn', companyName: 'Clinique A2', sector: 'healthcare' });
  check('cabinet de services : agenda et projets ouverts d’emblée', A1.r.body.user.modules.appointments === true && A1.r.body.user.modules.projects === true, A1.r.body.user?.modules);
  r = await call('PUT', '/account/modules', { token: A2.token, body: { modules: ['appointments', 'projects', 'clients'] } });
  check('A2 (clinique) ouvre aussi l’agenda, les projets et les clients', r.status === 200 && mod(r.body, 'appointments').enabled && mod(r.body, 'projects').enabled, r);

  r = await call('POST', '/appointments', { token: A1.token, body: { title: 'Consultation Mme Ben Ali', resource: 'Salle 1', service: 'Consultation', startAt: slot(9), durationMinutes: 45, clientName: 'Mme Ben Ali', clientPhone: '22 111 333', price: 80 } });
  check('rendez-vous créé : 45 min, 80 $, état « scheduled »', r.status === 201 && r.body.userId === A1.id && r.body.status === 'scheduled' && new Date(r.body.endAt).getTime() - new Date(r.body.startAt).getTime() === 45 * 60_000 && r.body.price === 80, r);
  const ap1 = r.body;
  r = await call('POST', '/appointments', { token: A1.token, body: { title: 'Autre client', resource: 'salle 1', startAt: slot(9, 30), durationMinutes: 30 } });
  check('même ressource (casse ignorée), créneau qui chevauche : 409 SLOT_TAKEN avec le rendez-vous en cause', r.status === 409 && r.body.code === 'SLOT_TAKEN' && r.body.conflictId === ap1.id, r);
  r = await call('POST', '/appointments', { token: A1.token, body: { title: 'Suivant', resource: 'Salle 1', startAt: slot(9, 45), durationMinutes: 30 } });
  check('créneau qui commence à la fin du précédent : accepté', r.status === 201, r);
  const ap2 = r.body;
  r = await call('POST', '/appointments', { token: A1.token, body: { title: 'Autre salle', resource: 'Salle 2', startAt: slot(9, 30), durationMinutes: 30 } });
  check('autre ressource, même heure : accepté', r.status === 201, r);
  r = await call('POST', '/appointments', { token: A1.token, body: { title: 'Surréservation voulue', resource: 'Salle 1', startAt: slot(9, 30), durationMinutes: 15, allowOverlap: true } });
  check('chevauchement volontaire (allowOverlap) : accepté', r.status === 201, r);
  r = await call('PATCH', `/appointments/${ap1.id}/status`, { token: A1.token, body: { status: 'cancelled' } });
  check('rendez-vous annulé', r.status === 200 && r.body.status === 'cancelled', r);
  r = await call('POST', '/appointments', { token: A1.token, body: { title: 'Nouveau créneau', resource: 'Salle 1', startAt: slot(9), durationMinutes: 20 } });
  check('un rendez-vous annulé libère la ressource', r.status === 201, r);
  const apNew = r.body;
  r = await call('PATCH', `/appointments/${ap1.id}/status`, { token: A1.token, body: { status: 'scheduled' } });
  check('le rouvrir alors que le créneau est repris : 409 SLOT_TAKEN', r.status === 409 && r.body.code === 'SLOT_TAKEN', r);
  r = await call('PATCH', `/appointments/${ap1.id}/status`, { token: A1.token, body: { status: 'inconnu' } });
  check('état inconnu : 400', r.status === 400, r);
  r = await call('PUT', `/appointments/${ap2.id}`, { token: A1.token, body: { startAt: slot(9, 10) } });
  check('déplacer un rendez-vous sur un créneau pris (Salle 1) : 409', r.status === 409 && r.body.code === 'SLOT_TAKEN', r);
  r = await call('PUT', `/appointments/${ap2.id}`, { token: A1.token, body: { startAt: slot(11), notes: 'Apporter le dossier' } });
  check('déplacer sur un créneau libre : accepté, la durée est conservée', r.status === 200 && new Date(r.body.endAt).getTime() - new Date(r.body.startAt).getTime() === 30 * 60_000 && r.body.notes === 'Apporter le dossier', r);
  for (const [label, body] of [['objet trop court', { title: 'x', startAt: slot(12) }], ['sans date', { title: 'Sans date' }], ['fin avant le début', { title: 'Fin avant début', startAt: slot(12), endAt: slot(11) }], ['durée trop courte', { title: 'Trop court', startAt: slot(12), durationMinutes: 2 }], ['durée de plus de 7 jours', { title: 'Trop long', startAt: slot(12), endAt: new Date(Date.UTC(2031, 5, 25)).toISOString() }], ['nombre de personnes invalide', { title: 'Table', startAt: slot(12), partySize: 0 }], ['montant négatif', { title: 'Montant', startAt: slot(12), price: -5 }]]) {
    r = await call('POST', '/appointments', { token: A1.token, body });
    check(`rendez-vous refusé : ${label} (400)`, r.status === 400, r);
  }
  r = await call('POST', '/clients', { token: A1.token, body: { name: 'Mme Ben Ali', phone: '22 111 333', email: 'ba@a1.tn' } });
  const clientA1 = r.body;
  r = await call('POST', '/appointments', { token: A1.token, body: { title: 'RDV sur fiche client', clientId: clientA1.id, startAt: slot(14), durationMinutes: 30 } });
  check('rendez-vous rattaché à une fiche client : nom et téléphone repris de la fiche', r.status === 201 && r.body.clientId === clientA1.id && r.body.clientName === 'Mme Ben Ali' && r.body.clientPhone === '22 111 333', r);
  r = await call('GET', '/appointments?from=2031-06-10&to=2031-06-10', { token: A1.token });
  check('liste d’une journée : 6 rendez-vous, triés par heure', r.status === 200 && r.body.length === 6 && r.body.every((a, i, all) => i === 0 || new Date(all[i - 1].startAt) <= new Date(a.startAt)), r.body.map((a) => [a.title, a.startAt]));
  r = await call('GET', '/appointments?from=2031-06-10&to=2031-06-10&status=cancelled', { token: A1.token });
  check('filtre par état', r.body.length === 1 && r.body[0].id === ap1.id, r.body);
  r = await call('GET', '/appointments?from=2031-06-10&to=2031-06-10&resource=salle%202', { token: A1.token });
  check('filtre par ressource', r.body.length === 1 && r.body[0].resource === 'Salle 2', r.body);
  r = await call('GET', '/appointments?from=2031-06-10&to=2031-06-10&q=ben%20ali', { token: A1.token });
  check('recherche par nom du client', r.body.length === 2 && r.body.every((a) => /ben ali/i.test(`${a.title} ${a.clientName}`)), r.body.map((a) => a.title));
  r = await call('GET', '/appointments?from=2031-06-12&to=2031-06-10', { token: A1.token });
  check('période à l’envers : 400', r.status === 400, r);
  r = await call('GET', '/appointments/summary', { token: A1.token });
  check('résumé : ressources et prestations déjà utilisées proposées à la saisie, rien de prévu dans les 7 prochains jours', r.status === 200 && r.body.resources.includes('Salle 1') && r.body.resources.includes('Salle 2') && r.body.services.includes('Consultation') && r.body.upcoming7Days === 0 && typeof r.body.today.planned === 'number', r.body);

  console.log('— Agenda : isolation entre sociétés et droits liés aux modules');
  for (const [label, method, path, body] of [['lire', 'GET', `/appointments/${ap1.id}`], ['modifier', 'PUT', `/appointments/${ap1.id}`, { title: 'Piraté' }], ['changer l’état de', 'PATCH', `/appointments/${ap1.id}/status`, { status: 'done' }], ['supprimer', 'DELETE', `/appointments/${ap1.id}`]]) {
    r = await call(method, path, { token: A2.token, body });
    check(`A2 ne peut pas ${label} le rendez-vous de A1 (404)`, r.status === 404, r);
  }
  r = await call('GET', '/appointments?from=2031-06-01&to=2031-06-30', { token: A2.token });
  check('l’agenda de A2 ne contient rien de A1', r.status === 200 && r.body.length === 0, r.body);
  r = await call('POST', '/appointments', { token: A2.token, body: { id: ap1.id, userId: A1.id, title: 'Pirate', resource: 'Salle 1', startAt: slot(9), durationMinutes: 45 } });
  check('création avec l’id et la société de A1 : une NOUVELLE ligne est créée pour A2, et « Salle 1 » de A1 ne la gêne pas', r.status === 201 && r.body.id !== ap1.id && r.body.userId === A2.id, r);
  row = await one('SELECT title, "userId", status FROM appointments WHERE id = $1', [ap1.id]);
  check('le rendez-vous de A1 est intact', row.title === 'Consultation Mme Ben Ali' && row.userId === A1.id && row.status === 'cancelled', row);
  r = await call('POST', '/appointments', { token: A2.token, body: { title: 'Fiche d’une autre société', clientId: clientA1.id, startAt: slot(15) } });
  check('A2 ne peut pas rattacher un rendez-vous à une fiche client de A1 (400)', r.status === 400, r);
  r = await call('POST', '/appointments', { token: P1.token, body: { title: 'Commerce', startAt: slot(10) } });
  check('commerce (agenda hors secteur) : écriture refusée (403 MODULE_DISABLED)', r.status === 403 && r.body.code === 'MODULE_DISABLED' && r.body.module === 'appointments', r);
  r = await call('GET', '/appointments', { token: P1.token });
  check('lecture toujours possible (tableau de bord, rapports)', r.status === 200 && Array.isArray(r.body), r);
  r = await call('DELETE', `/appointments/${apNew.id}`, { token: A1.token });
  check('suppression d’un rendez-vous', r.status === 200 && r.body.success === true, r);
  r = await call('GET', `/appointments/${apNew.id}`, { token: A1.token });
  check('supprimé : introuvable', r.status === 404, r);

  console.log('— Projets : tâches, avancement automatique, retards');
  r = await call('POST', '/projects', { token: A1.token, body: { name: 'Audit société X', code: 'AUD-001', manager: 'Sami', startDate: '2031-06-01', endDate: '2031-07-15', budget: 12000, status: 'active', priority: 'high', clientId: clientA1.id, tasks: ['Cadrage', { title: 'Entretiens', assignee: 'Leila', dueDate: '2031-06-10' }, 'Rapport'] } });
  check('projet créé avec ses 3 tâches, rattaché à une fiche client', r.status === 201 && r.body.tasks.length === 3 && r.body.tasksTotal === 3 && r.body.tasksDone === 0 && r.body.progress === 0 && Number(r.body.budget) === 12000 && r.body.clientName === 'Mme Ben Ali' && r.body.priority === 'high' && r.body.tasks[1].assignee === 'Leila', r.body);
  const pr1 = r.body;
  r = await call('PATCH', `/projects/${pr1.id}/tasks/${pr1.tasks[0].id}`, { token: A1.token, body: { status: 'done' } });
  check('1 tâche sur 3 terminée : avancement 33 %', r.status === 200 && r.body.progress === 33 && r.body.tasksDone === 1, r.body);
  r = await call('PATCH', `/projects/${pr1.id}/tasks/${pr1.tasks[1].id}`, { token: A1.token, body: { status: 'done' } });
  check('2 sur 3 : 67 %', r.body.progress === 67 && r.body.tasksDone === 2, r.body);
  r = await call('POST', `/projects/${pr1.id}/tasks`, { token: A1.token, body: { title: 'Archivage', assignee: 'Sami' } });
  check('tâche ajoutée : 2 sur 4, 50 %', r.status === 201 && r.body.tasksTotal === 4 && r.body.progress === 50 && r.body.tasks[3].title === 'Archivage', r.body);
  const archive = r.body.tasks[3];
  r = await call('DELETE', `/projects/${pr1.id}/tasks/${archive.id}`, { token: A1.token });
  check('tâche supprimée : de nouveau 2 sur 3, 67 %', r.status === 200 && r.body.tasksTotal === 3 && r.body.progress === 67, r.body);
  r = await call('POST', `/projects/${pr1.id}/tasks`, { token: A1.token, body: { title: 'Relance du client', dueDate: '2020-01-15' } });
  check('tâche à l’échéance dépassée : comptée en retard', r.status === 201 && r.body.tasksLate === 1, r.body);
  const late = r.body.tasks.find((t) => t.title === 'Relance du client');
  r = await call('GET', '/projects/tasks/late', { token: A1.token });
  check('tableau de bord : la tâche en retard est listée avec le nom du projet', r.status === 200 && r.body.length === 1 && r.body[0].projectName === 'Audit société X' && r.body[0].id === late.id, r.body);
  r = await call('PATCH', `/projects/${pr1.id}/tasks/${late.id}`, { token: A1.token, body: { status: 'done' } });
  check('terminée : plus en retard', r.body.tasksLate === 0, r.body);
  r = await call('GET', '/projects/tasks/late', { token: A1.token });
  check('liste des retards vide', r.status === 200 && r.body.length === 0, r.body);
  r = await call('GET', '/projects', { token: A1.token });
  check('liste des projets avec les compteurs de tâches', r.status === 200 && r.body.length === 1 && r.body[0].tasksTotal === 4 && r.body[0].tasksDone === 3, r.body.map((p) => [p.name, p.tasksTotal, p.tasksDone]));
  r = await call('PUT', `/projects/${pr1.id}`, { token: A1.token, body: { status: 'on_hold', cost: 3500.5 } });
  check('projet modifié (suspendu, coût engagé)', r.status === 200 && r.body.status === 'on_hold' && Number(r.body.cost) === 3500.5 && r.body.name === 'Audit société X' && r.body.tasks.length === 4, r.body);
  r = await call('PATCH', `/projects/${pr1.id}/tasks/${pr1.tasks[2].id}`, { token: A1.token, body: { status: 'bizarre' } });
  check('état de tâche inconnu : 400', r.status === 400, r);
  r = await call('POST', `/projects/${pr1.id}/tasks`, { token: A1.token, body: { title: '  ' } });
  check('tâche sans intitulé : 400', r.status === 400, r);
  for (const [label, body] of [['nom trop court', { name: 'x' }], ['fin avant le début', { name: 'Dates', startDate: '2031-07-01', endDate: '2031-06-01' }], ['état inconnu', { name: 'Etat', status: 'bizarre' }], ['budget négatif', { name: 'Budget', budget: -5 }], ['priorité inconnue', { name: 'Priorité', priority: 'urgente' }], ['avancement hors limites', { name: 'Avancement', progress: 150 }], ['client d’une autre société', { name: 'Client', clientId: 999999 }]]) {
    r = await call('POST', '/projects', { token: A1.token, body });
    check(`projet refusé : ${label} (400)`, r.status === 400, r);
  }

  console.log('— Projets : isolation entre sociétés et droits liés aux modules');
  for (const [label, method, path, body] of [['lire', 'GET', `/projects/${pr1.id}`], ['modifier', 'PUT', `/projects/${pr1.id}`, { name: 'Piraté' }], ['supprimer', 'DELETE', `/projects/${pr1.id}`], ['ajouter une tâche au', 'POST', `/projects/${pr1.id}/tasks`, { title: 'Piège' }], ['modifier une tâche du', 'PATCH', `/projects/${pr1.id}/tasks/${pr1.tasks[0].id}`, { status: 'todo' }], ['supprimer une tâche du', 'DELETE', `/projects/${pr1.id}/tasks/${pr1.tasks[0].id}`]]) {
    r = await call(method, path, { token: A2.token, body });
    check(`A2 ne peut pas ${label} projet de A1 (404)`, r.status === 404, r);
  }
  r = await call('GET', '/projects', { token: A2.token });
  check('la liste des projets de A2 ne contient rien de A1', r.status === 200 && r.body.length === 0, r.body);
  r = await call('GET', '/projects/tasks/late', { token: A2.token });
  check('ni ses tâches en retard', r.status === 200 && r.body.length === 0, r.body);
  r = await call('POST', '/projects', { token: A2.token, body: { id: pr1.id, userId: A1.id, name: 'Projet pirate' } });
  const prA2 = r.body;
  check('création avec l’id et la société de A1 : une NOUVELLE ligne pour A2', r.status === 201 && prA2.id !== pr1.id && prA2.userId === A2.id, r);
  r = await call('PATCH', `/projects/${prA2.id}/tasks/${pr1.tasks[0].id}`, { token: A2.token, body: { status: 'todo' } });
  check('A2 ne peut pas atteindre une tâche de A1 en passant par son propre projet (404)', r.status === 404, r);
  r = await call('POST', '/projects', { token: A2.token, body: { name: 'Client d’une autre société', clientId: clientA1.id } });
  check('ni rattacher son projet à une fiche client de A1 (400)', r.status === 400, r);
  row = await one('SELECT name, "userId", status FROM projects WHERE id = $1', [pr1.id]);
  check('le projet de A1 est intact', row.name === 'Audit société X' && row.userId === A1.id && row.status === 'on_hold', row);
  row = await one('SELECT COUNT(*)::int AS n FROM project_tasks WHERE "projectId" = $1 AND "userId" = $2', [pr1.id, A1.id]);
  check('ses 4 tâches aussi', row.n === 4, row);
  // Compatibilité : les comptes qui avaient « Finance » avant l'arrivée du module Projets continuent d'y écrire.
  r = await call('PUT', '/account/modules', { token: A2.token, body: { modules: ['finance'] } });
  r = await call('POST', '/projects', { token: A2.token, body: { name: 'Chantier saisi depuis la comptabilité' } });
  check('module Comptabilité seul : l’écriture dans les projets reste permise (compatibilité)', r.status === 201, r);
  r = await call('PUT', '/account/modules', { token: A2.token, body: { modules: ['clients'] } });
  r = await call('POST', '/projects', { token: A2.token, body: { name: 'Sans module' } });
  check('ni Projets ni Comptabilité : écriture refusée (403 MODULE_DISABLED)', r.status === 403 && r.body.code === 'MODULE_DISABLED' && r.body.module === 'projects', r);
  r = await call('DELETE', `/projects/${pr1.id}`, { token: A1.token });
  check('projet supprimé avec ses tâches', r.status === 200 && r.body.success === true, r);
  row = await one('SELECT COUNT(*)::int AS n FROM project_tasks WHERE "projectId" = $1', [pr1.id]);
  check('plus aucune tâche orpheline', row.n === 0, row);

  await db.end();
  console.log(`\n${passes} ok, ${failures} échec(s)`);
  process.exit(failures ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
