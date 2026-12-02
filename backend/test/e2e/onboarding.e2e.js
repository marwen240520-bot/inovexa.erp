// Tests de bout en bout de l'accueil des nouveaux clients (première ouverture de l'ERP) :
//  1. un compte neuf voit la visite guidée et un guide de démarrage dont rien n'est encore fait ;
//  2. les messages de bienvenue arrivent UNE fois dans la cloche, dans la langue de l'écran — même avec deux onglets ;
//  3. les étapes se cochent d'après les données (fiche société, client, produit, devis) ou à la main (assistant IA) ;
//  4. la visite vue, le guide masqué puis réaffiché, les astuces lues ou désactivées sont gardés par le serveur ;
//  5. un membre d'équipe a sa visite à lui, sans guide de démarrage ni messages de la société ;
//  6. l'administrateur de la plateforme n'a pas d'accueil ; une requête vide est refusée.
// Lancé par run.sh sur une base neuve créée par les migrations (DATABASE_URL, BASE), sans serveur d'emails.
const { Client } = require('pg');
const bcrypt = require('bcrypt');
const BASE = process.env.BASE || 'http://127.0.0.1:4101';
let passes = 0, failures = 0;
function check(name, cond, extra) {
  if (cond) { passes++; console.log('  ok  ', name); }
  else { failures++; console.log('  FAIL', name, extra !== undefined ? JSON.stringify(extra).slice(0, 600) : ''); }
}
async function call(method, path, opts = {}) {
  const res = await fetch(BASE + path, {
    method,
    headers: { 'Content-Type': 'application/json', ...(opts.token ? { Authorization: `Bearer ${opts.token}` } : {}) },
    body: opts.body !== undefined ? JSON.stringify(opts.body) : undefined,
  });
  const text = await res.text();
  let body; try { body = JSON.parse(text); } catch { body = text; }
  return { status: res.status, body };
}
const PASSWORD = 'Essai#2026ok';
const step = (view, key) => view?.checklist?.steps?.find((s) => s.key === key);
const welcomeOf = (list) => (list?.items || []).filter((n) => n.type === 'welcome');

(async () => {
  const signUp = async (email, companyName, language) => {
    const r = await call('POST', '/auth/register', { body: { name: 'Sami Trabelsi', companyName, email, phone: '22 535 181', password: PASSWORD, sector: 'commerce', acceptTerms: true, language } });
    if (r.status !== 201) throw new Error(`inscription ${email} : ${r.status} ${JSON.stringify(r.body)}`);
    return { token: r.body.access_token, id: r.body.user.id };
  };

  console.log('\n— Première ouverture —');
  const A = await signUp('accueil-a@test.tn', 'Accueil A SARL', 'fr');
  let r = await call('GET', '/onboarding?lang=fr', { token: A.token });
  check('compte neuf : accueil actif, propriétaire, visite guidée à afficher', r.status === 200 && r.body.enabled === true && r.body.isOwner === true && r.body.showWelcome === true && r.body.legacy === false, r);
  check('le nom de la personne est renvoyé', r.body.name === 'Sami Trabelsi', r.body);
  check('guide de démarrage visible : photo de profil, fiche société, client, produit, devis/facture, assistant IA — rien de fait',
    r.body.checklist && r.body.checklist.hidden === false && r.body.checklist.done === 0 && r.body.checklist.total === 6 &&
    JSON.stringify(r.body.checklist.steps.map((s) => s.key)) === JSON.stringify(['avatar', 'company', 'client', 'product', 'document', 'ai']), r.body.checklist);
  check('astuces de page actives, aucune lue', r.body.tips && r.body.tips.enabled === true && r.body.tips.seen.length === 0, r.body.tips);

  r = await call('GET', '/notifications', { token: A.token });
  let welcome = welcomeOf(r.body);
  check('4 messages de bienvenue dans la cloche (accueil, import, assistant IA, guides)', r.status === 200 && welcome.length === 4, r.body);
  check('le message d’accueil arrive en tête, au nom de la personne, en français', welcome[0]?.title === 'Bienvenue sur Inovexa ERP, Sami Trabelsi !' && welcome[0]?.link === '/dashboard', welcome[0]);
  check('messages non lus, de type information, liens vers les guides', welcome.every((n) => !n.readAt && n.severity === 'info' && String(n.link).startsWith('/dashboard')), welcome);
  check('le compteur de la cloche les compte comme non lus', r.body.unread >= 4, r.body.unread);

  r = await call('GET', '/onboarding?lang=fr', { token: A.token });
  r = await call('GET', '/notifications', { token: A.token });
  check('une seconde ouverture ne redépose aucun message', welcomeOf(r.body).length === 4, welcomeOf(r.body).length);

  console.log('\n— Deux onglets ouverts en même temps —');
  const B = await signUp('accueil-b@test.tn', 'Accueil B SARL', 'en');
  await Promise.all([1, 2, 3].map(() => call('GET', '/onboarding?lang=es', { token: B.token })));
  r = await call('GET', '/notifications', { token: B.token });
  welcome = welcomeOf(r.body);
  check('trois ouvertures simultanées : une seule série de messages', welcome.length === 4, welcome.map((n) => n.title));
  check('langue de l’écran (espagnol) préférée à celle du compte (anglais)', welcome[0]?.title === 'Le damos la bienvenida a Inovexa ERP, Sami Trabelsi', welcome[0]);

  console.log('\n— Les étapes se cochent d’après les données —');
  r = await call('PUT', '/company', { token: A.token, body: { taxId: '1234567X/A/M/000', address: '12 rue de Carthage', city: 'Tunis' } });
  check('fiche société complétée (matricule fiscal, adresse)', r.status === 200, r);
  r = await call('POST', '/clients', { token: A.token, body: { name: 'Premier Client', email: 'premier@client.tn', phone: '71 000 001' } });
  check('premier client créé', r.status === 201, r);
  r = await call('GET', '/onboarding', { token: A.token });
  check('étape « fiche société » faite', step(r.body, 'company')?.done === true && step(r.body, 'company')?.manual === false, r.body.checklist);
  check('étape « premier client » faite', step(r.body, 'client')?.done === true, r.body.checklist);
  check('étapes produit et devis encore ouvertes : 2 sur 5', step(r.body, 'product')?.done === false && step(r.body, 'document')?.done === false && r.body.checklist.done === 2, r.body.checklist);

  r = await call('DELETE', `/clients/${(await call('GET', '/clients', { token: A.token })).body[0].id}`, { token: A.token });
  r = await call('GET', '/onboarding', { token: A.token });
  check('une étape faite le reste, même si le client est supprimé ensuite', step(r.body, 'client')?.done === true, r.body.checklist);

  r = await call('PATCH', '/onboarding', { token: A.token, body: { check: 'ai' } });
  check('assistant IA coché à la main (« manual »)', r.status === 200 && step(r.body, 'ai')?.done === true && step(r.body, 'ai')?.manual === true && r.body.checklist.done === 3, r.body);
  r = await call('PATCH', '/onboarding', { token: A.token, body: { uncheck: 'ai' } });
  check('… et décoché', r.status === 200 && step(r.body, 'ai')?.done === false, r.body.checklist);
  r = await call('PATCH', '/onboarding', { token: A.token, body: { aiUsed: true } });
  check('première conversation avec l’assistant signalée par le navigateur : étape faite (pas « passée »)', r.status === 200 && step(r.body, 'ai')?.done === true && step(r.body, 'ai')?.manual === false && r.body.checklist.done === 3, r.body.checklist);

  console.log('\n— Visite, guide, astuces —');
  r = await call('PATCH', '/onboarding', { token: A.token, body: { welcomeSeen: true } });
  check('visite vue : elle ne s’ouvre plus toute seule', r.status === 200 && r.body.showWelcome === false, r.body);
  r = await call('PATCH', '/onboarding', { token: A.token, body: { checklistHidden: true } });
  check('guide de démarrage masqué', r.status === 200 && r.body.checklist?.hidden === true, r.body.checklist);
  r = await call('PATCH', '/onboarding', { token: A.token, body: { checklistHidden: false } });
  check('… puis réaffiché, avec ses étapes', r.status === 200 && r.body.checklist?.hidden === false && r.body.checklist.done === 3, r.body.checklist);
  r = await call('PATCH', '/onboarding', { token: A.token, body: { tipSeen: 'clients' } });
  r = await call('PATCH', '/onboarding', { token: A.token, body: { tipSeen: 'clients' } });
  check('astuce lue une fois, sans doublon', r.status === 200 && JSON.stringify(r.body.tips.seen) === '["clients"]', r.body.tips);
  r = await call('PATCH', '/onboarding', { token: A.token, body: { tipsOff: true } });
  check('astuces désactivées', r.status === 200 && r.body.tips.enabled === false, r.body.tips);
  r = await call('PATCH', '/onboarding', { token: A.token, body: { tipsOff: false, tipsReset: true } });
  check('astuces réactivées et toutes réaffichées', r.status === 200 && r.body.tips.enabled === true && r.body.tips.seen.length === 0, r.body.tips);
  r = await call('GET', '/onboarding', { token: A.token });
  check('l’état est gardé par le serveur', r.body.showWelcome === false && r.body.tips.enabled === true, r.body);

  r = await call('PATCH', '/onboarding', { token: A.token, body: {} });
  check('requête vide refusée (400)', r.status === 400, r);
  r = await call('PATCH', '/onboarding', { token: A.token, body: { legacy: true, onboarding: { welcomeSeenAt: null }, check: 'pirate', tipSeen: '../../x' } });
  check('champs inconnus ou mal formés refusés (400)', r.status === 400, r);
  r = await call('GET', '/onboarding');
  check('sans jeton : 401', r.status === 401, r);

  console.log('\n— Membre d’équipe —');
  r = await call('POST', '/team/members', { token: A.token, body: { email: 'accueil-vendeur@test.tn', name: 'Vendeur A', role: 'sales', password: 'Vendeur#2026' } });
  check('membre d’équipe « vendeur » créé', r.status === 201, r);
  r = await call('POST', '/auth/login', { body: { email: 'accueil-vendeur@test.tn', password: 'Vendeur#2026' } });
  const seller = r.body.access_token;
  r = await call('GET', '/onboarding?lang=fr', { token: seller });
  check('membre : sa propre visite guidée, sans guide de démarrage de la société', r.status === 200 && r.body.enabled && r.body.isOwner === false && r.body.showWelcome === true && r.body.checklist === null && r.body.name === 'Vendeur A', r.body);
  r = await call('PATCH', '/onboarding', { token: seller, body: { checklistHidden: true, check: 'ai', aiUsed: true } });
  check('membre : le guide de la société ne se modifie pas (400)', r.status === 400, r);
  r = await call('PATCH', '/onboarding', { token: seller, body: { welcomeSeen: true } });
  check('membre : visite vue', r.status === 200 && r.body.showWelcome === false, r.body);
  r = await call('GET', '/onboarding', { token: A.token });
  check('la visite du membre ne change rien pour le propriétaire (et inversement)', r.body.showWelcome === false && r.body.isOwner === true, r.body);
  r = await call('GET', '/notifications', { token: seller });
  check('membre : les messages de bienvenue du propriétaire ne lui sont pas montrés', r.status === 200 && welcomeOf(r.body).length === 0, r.body);
  r = await call('GET', '/notifications', { token: A.token });
  check('le propriétaire a toujours sa seule série de messages', welcomeOf(r.body).length === 4, welcomeOf(r.body).length);

  console.log('\n— Administrateur de la plateforme —');
  const db = new Client({ connectionString: process.env.DATABASE_URL });
  await db.connect();
  await db.query(`INSERT INTO users (email,password,name,role,modules) VALUES ($1,$2,'Admin','admin','{}')`, ['accueil-admin@test.tn', await bcrypt.hash('Admin#2026-secret', 10)]);
  r = await call('POST', '/auth/login', { body: { email: 'accueil-admin@test.tn', password: 'Admin#2026-secret' } });
  const admin = r.body.access_token;
  r = await call('GET', '/onboarding', { token: admin });
  check('administrateur : aucun accueil (enabled = false)', r.status === 200 && r.body.enabled === false && r.body.checklist === null, r.body);
  const { rows } = await db.query(`SELECT "onboarding" FROM users WHERE email = 'accueil-admin@test.tn'`);
  check('administrateur : rien n’est écrit sur son compte', rows[0]?.onboarding === null, rows);

  console.log('\n— Compte ouvert avant l’arrivée de l’accueil —');
  const C = await signUp('accueil-ancien@test.tn', 'Ancien Client SARL', 'fr');
  // Même marquage que la migration Onboarding1796200000000 pour les comptes existants.
  await db.query(`UPDATE "users" SET "onboarding" = jsonb_build_object('welcomeSeenAt', now(), 'messagesAt', now(), 'checklistHiddenAt', now(), 'tipsOff', true, 'legacy', true) WHERE "id" = $1`, [C.id]);
  r = await call('GET', '/onboarding?lang=fr', { token: C.token });
  check('ancien compte : ni visite, ni guide de démarrage, ni astuces qui s’ouvrent seuls', r.status === 200 && r.body.legacy === true && r.body.showWelcome === false && r.body.checklist?.hidden === true && r.body.tips.enabled === false, r.body);
  r = await call('GET', '/notifications', { token: C.token });
  check('ancien compte : aucun message de bienvenue déposé', r.status === 200 && welcomeOf(r.body).length === 0, r.body);
  r = await call('PATCH', '/onboarding', { token: C.token, body: { checklistHidden: false, tipsOff: false } });
  check('ancien compte : le guide de démarrage et les astuces se réactivent depuis « Guides et aide »', r.status === 200 && r.body.checklist?.hidden === false && r.body.tips.enabled === true && r.body.checklist.total === 6, r.body);

  console.log('\n— État gardé en base —');
  const saved = (await db.query(`SELECT "onboarding" FROM users WHERE id = $1`, [A.id])).rows[0]?.onboarding;
  check('messages déposés, visite vue, étapes constatées gardées (reached)', !!saved?.messagesAt && !!saved?.welcomeSeenAt && Array.isArray(saved?.reached) && saved.reached.includes('company') && saved.reached.includes('client'), saved);
  await db.end();

  console.log(`\n${passes} ok, ${failures} échec(s)`);
  process.exit(failures ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
