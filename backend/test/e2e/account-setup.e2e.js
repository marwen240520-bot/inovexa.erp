// Tests de bout en bout de la configuration d'un nouveau compte (inscription minimale → assistant « Bienvenue » → ERP) :
//  1. l'inscription ne demande plus que l'email, le mot de passe et les conditions : le compte est ouvert, sans secteur, « à configurer » ;
//  2. GET /account/setup donne l'état et préremplit les champs ; POST /account/setup refuse tout ce qui est invalide SANS rien écrire ;
//  3. la configuration enregistre ensemble le profil (nom, téléphone, langue), la société (raison sociale, forme, identifiant fiscal,
//     adresse, pays, devise) et le secteur (modules conseillés), une seule fois — deux envois simultanés : un seul gagne ;
//  4. société étrangère (pays, devise, téléphone avec indicatif) ; Tunisie : toujours en dinars ;
//  5. l'ancien formulaire d'inscription (nom, société, secteur) reste accepté et n'a rien à configurer ;
//  6. les comptes de l'administrateur, les membres d'équipe et les autres sociétés ne sont jamais conduits à l'assistant ni touchés par lui.
// Lancé par run.sh sur une base neuve créée par les migrations (DATABASE_URL, BASE), sans serveur d'emails : propriétaire de test
// owner@test.tn / Test#12345 (créé « par l'administrateur »). Rejoué avec E2E_RLS=1 : l'API tourne alors avec un rôle soumis aux politiques.
const { Client } = require('pg');
const bcrypt = require('bcrypt');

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
const nextIp = () => `10.30.0.${++ipCounter}`;
/** Inscription MINIMALE : email, mot de passe, conditions. */
const registerMinimal = (email, extra = {}) => call('POST', '/auth/register', { ip: nextIp(), body: { email, password: PASSWORD, acceptTerms: true, ...extra } });
const FULL = () => ({
  name: 'Amel Ben Youssef', phone: '22 535 181', language: 'es', companyName: 'Boutique Amel SARL', legalForm: 'SARL',
  taxId: '1234567X/A/M/000', address: '12 rue de Carthage', city: 'Tunis', sector: 'restaurant',
});
const enabledModules = (view) => view.modules.filter((m) => m.enabled).map((m) => m.key).sort();
const recommendedModules = (view) => view.modules.filter((m) => m.recommended).map((m) => m.key).sort();

(async () => {
  const db = new Client({ connectionString: process.env.DATABASE_URL });
  await db.connect();
  const one = async (sql, params) => (await db.query(sql, params)).rows[0];

  // ───────────────────────────────────────── 1. Inscription minimale ─────────────────────────────────────────
  console.log('\n— Inscription minimale : email + mot de passe + conditions —');
  const A = await registerMinimal('amel.benyoussef@test.tn');
  check('inscription acceptée (201) avec seulement l’email, le mot de passe et les conditions', A.status === 201 && !!A.body.access_token, A);
  check('nom provisoire tiré de l’adresse email (remplacé à la configuration)', A.body.user?.name === 'Amel Benyoussef', A.body.user);
  check('ni société ni secteur à ce stade', (A.body.user?.companyName ?? null) === null && A.body.user?.sector === null, A.body.user);
  check('compte ouvert (gratuit, non bloqué) mais à configurer : account.setupRequired', A.body.account?.blocked === false && A.body.account?.setupRequired === true && A.body.account?.sector === null, A.body.account);
  check('sans secteur, tous les modules restent ouverts jusqu’à la configuration', Object.keys(A.body.user?.modules || {}).length > 10 && Object.values(A.body.user.modules).every((v) => v === true), A.body.user?.modules);
  const tokenA = A.body.access_token;
  const idA = A.body.user.id;

  let r = await registerMinimal('refus@test.tn', { acceptTerms: false });
  check('conditions non acceptées : 400', r.status === 400, r);
  r = await call('POST', '/auth/register', { ip: nextIp(), body: { email: 'refus@test.tn', password: PASSWORD } });
  check('conditions absentes : 400', r.status === 400, r);
  r = await call('POST', '/auth/register', { ip: nextIp(), body: { email: 'refus@test.tn', password: 'motdepasse', acceptTerms: true } });
  check('mot de passe trop faible : toujours refusé', r.status === 400, r);
  r = await registerMinimal('refus@test.tn', { role: 'admin' });
  check('champ réservé (role) : refusé, la liste des champs reste fermée', r.status === 400, r);
  r = await registerMinimal('refus@test.tn', { setupCompletedAt: '2020-01-01T00:00:00Z' });
  check('l’état de la configuration ne se fixe pas à l’inscription (champ refusé)', r.status === 400, r);
  r = await registerMinimal('refus@test.tn', { name: 'S' });
  check('un champ facultatif fourni reste contrôlé (nom d’une lettre : 400)', r.status === 400, r);
  r = await registerMinimal('refus@test.tn', { name: '   ' });
  check('un nom fourni mais fait d’espaces : 400 (jamais ignoré en silence)', r.status === 400, r);
  r = await registerMinimal('refus@test.tn', { companyName: '   ' });
  check('un nom de société fourni mais fait d’espaces : 400 (jamais ignoré en silence)', r.status === 400, r);
  r = await registerMinimal('refus@test.tn', { companyName: 'B' });
  check('un nom de société d’une lettre : 400', r.status === 400, r);
  r = await registerMinimal('AMEL.benyoussef@test.tn');
  check('même adresse (casse différente) : 409', r.status === 409, r);

  r = await call('GET', '/auth/me', { token: tokenA });
  check('GET /auth/me : configuration à faire', r.status === 200 && r.body.account?.setupRequired === true && r.body.sector === null, r.body.account);
  r = await call('GET', '/account', { token: tokenA });
  check('GET /account : configuration à faire', r.status === 200 && r.body.account?.setupRequired === true && r.body.canManage === true, r.body.account);
  const audit = await one(`SELECT details FROM audit_logs WHERE "userId" = $1 AND action = 'account_registered' ORDER BY id DESC LIMIT 1`, [idA]);
  check('l’audit note l’inscription et que la configuration reste à faire', audit?.details?.setupPending === true, audit);

  r = await call('GET', '/account/setup');
  check('sans session : 401', r.status === 401, r);
  r = await call('GET', '/account/setup', { token: tokenA });
  check('GET /account/setup : état « à faire »', r.status === 200 && r.body.required === true && r.body.completedAt === null, r.body);
  check('champs préremplis : email, langue ; nom provisoire NON proposé ; société et secteur vides ; Tunisie / dinar par défaut',
    r.body.profile?.name === '' && r.body.profile?.email === 'amel.benyoussef@test.tn' && r.body.profile?.language === 'fr' && r.body.profile?.phone === ''
    && r.body.company?.name === '' && r.body.company?.countryCode === 'TN' && r.body.company?.currency === 'TND' && r.body.sector === null && r.body.profile?.avatarUrl === null, r.body);

  // ───────────────────────────────────────── 2. Rien n'est écrit à moitié ─────────────────────────────────────────
  console.log('\n— Validation : un refus n’écrit rien —');
  const refuse = async (label, over, remove = []) => {
    const body = { ...FULL(), ...over };
    for (const k of remove) delete body[k];
    const res = await call('POST', '/account/setup', { token: tokenA, body });
    check(label, res.status === 400, res);
  };
  await refuse('nom absent : 400', {}, ['name']);
  await refuse('téléphone absent : 400', {}, ['phone']);
  await refuse('société absente : 400', {}, ['companyName']);
  await refuse('secteur absent : 400', {}, ['sector']);
  await refuse('nom d’une lettre : 400', { name: 'S' });
  await refuse('téléphone invalide : 400', { phone: '12 34' });
  await refuse('identifiant fiscal invalide pour la Tunisie : 400', { taxId: 'ABC' });
  await refuse('secteur inconnu : 400', { sector: 'astrologie' });
  await refuse('langue non prise en charge : 400', { language: 'ar' });
  await refuse('pays inconnu : 400', { countryCode: 'ZZ' });
  await refuse('société tunisienne en euros : 400 (elle tient ses comptes en dinars)', { currency: 'EUR' });
  await refuse('texte trop long (adresse) : 400', { address: 'x'.repeat(301) });
  await refuse('champ réservé (role) : 400', { role: 'admin' });
  await refuse('champ réservé (modules) : 400', { modules: { stock: true } });
  await refuse('champ réservé (setupCompletedAt) : 400', { setupCompletedAt: '2020-01-01T00:00:00Z' });
  r = await call('GET', '/account/setup', { token: tokenA });
  const untouched = await one(`SELECT name, phone, "companyName", sector, language, "setupCompletedAt" FROM users WHERE id = $1`, [idA]);
  check('après tous ces refus : rien n’a bougé (toujours à configurer, mêmes valeurs)',
    r.body.required === true && untouched.name === 'Amel Benyoussef' && untouched.phone === null && untouched.companyName === null && untouched.sector === null && untouched.language === 'fr' && untouched.setupCompletedAt === null, { r: r.body, untouched });
  const companyBefore = await one(`SELECT "legalName", "taxId", address, city FROM companies WHERE "userId" = $1`, [idA]);
  check('la fiche société n’a pas été modifiée non plus', companyBefore && companyBefore.taxId === null && companyBefore.address === null && companyBefore.city === null, companyBefore);

  // ───────────────────────────────────────── 3. Configuration réussie ─────────────────────────────────────────
  console.log('\n— Configuration : profil + société + secteur, ensemble —');
  r = await call('POST', '/account/setup', { token: tokenA, body: FULL() });
  check('configuration acceptée (200)', r.status === 200 && r.body.success === true && !!r.body.completedAt, r);
  check('la réponse renvoie le profil mis à jour (nom, société, secteur) pour la session du navigateur',
    r.body.user?.name === 'Amel Ben Youssef' && r.body.user?.companyName === 'Boutique Amel SARL' && r.body.user?.sector === 'restaurant' && r.body.user?.language === 'es' && r.body.user?.id === idA, r.body.user);
  check('l’état du compte ne demande plus de configuration', r.body.account?.setupRequired === false && r.body.account?.sector === 'restaurant' && r.body.account?.blocked === false, r.body.account);

  r = await call('GET', '/auth/me', { token: tokenA });
  check('GET /auth/me : nom, société, secteur, téléphone normalisé (+216), plus de configuration à faire',
    r.body.name === 'Amel Ben Youssef' && r.body.companyName === 'Boutique Amel SARL' && r.body.sector === 'restaurant' && r.body.phone === '+21622535181' && r.body.account?.setupRequired === false, r.body);
  r = await call('GET', '/company', { token: tokenA });
  check('fiche société : raison sociale, forme juridique, identifiant fiscal, adresse, ville, téléphone',
    r.body.legalName === 'Boutique Amel SARL' && r.body.legalForm === 'SARL' && r.body.taxId === '1234567X/A/M/000' && r.body.address === '12 rue de Carthage' && r.body.city === 'Tunis' && r.body.phone === '+21622535181', r.body);
  check('société tunisienne : TN, dinar', r.body.countryCode === 'TN' && r.body.currency === 'TND', r.body);
  const done = await one(`SELECT language, "setupCompletedAt", "signupSource" FROM users WHERE id = $1`, [idA]);
  check('langue du compte (emails) enregistrée, configuration datée, origine de l’inscription inchangée', done.language === 'es' && done.setupCompletedAt !== null && done.signupSource === 'self', done);
  const setupAudit = await one(`SELECT details FROM audit_logs WHERE "userId" = $1 AND action = 'setup_completed' ORDER BY id DESC LIMIT 1`, [idA]);
  check('l’audit garde la configuration (secteur, pays, devise, langue)', setupAudit?.details?.sector === 'restaurant' && setupAudit?.details?.country === 'TN' && setupAudit?.details?.currency === 'TND' && setupAudit?.details?.language === 'es', setupAudit);

  r = await call('GET', '/account/modules', { token: tokenA });
  check('modules : ceux conseillés pour le secteur choisi sont ouverts (et seulement eux)',
    enabledModules(r.body).length > 0 && JSON.stringify(enabledModules(r.body)) === JSON.stringify(recommendedModules(r.body)) && r.body.sector === 'restaurant', { sector: r.body.sector, enabled: enabledModules(r.body), recommended: recommendedModules(r.body) });
  r = await call('GET', '/onboarding', { token: tokenA });
  check('le guide de démarrage coche « fiche société » d’après ce qui vient d’être saisi', r.status === 200 && r.body.checklist?.steps?.find((s) => s.key === 'company')?.done === true, r.body.checklist);
  check('la visite guidée accueille la personne, par son vrai nom', r.body.showWelcome === true && r.body.name === 'Amel Ben Youssef', r.body);

  r = await call('GET', '/account/setup', { token: tokenA });
  check('GET /account/setup : terminé', r.body.required === false && !!r.body.completedAt && r.body.sector === 'restaurant' && r.body.company?.name === 'Boutique Amel SARL', r.body);
  r = await call('POST', '/account/setup', { token: tokenA, body: { ...FULL(), sector: 'commerce' } });
  check('seconde configuration : 409, rien ne change', r.status === 409, r);
  r = await call('GET', '/account/modules', { token: tokenA });
  check('… le secteur reste « restaurant »', r.body.sector === 'restaurant', r.body.sector);
  r = await call('POST', '/auth/login', { body: { email: 'amel.benyoussef@test.tn', password: PASSWORD } });
  check('reconnexion : plus de configuration à faire, nom à jour', r.status === 200 && r.body.account?.setupRequired === false && r.body.user?.name === 'Amel Ben Youssef' && r.body.user?.sector === 'restaurant', r.body.account);

  // ───────────────────────────────────────── 4. Deux envois simultanés ─────────────────────────────────────────
  console.log('\n— Double envoi —');
  // Plusieurs rondes de cinq envois simultanés : le contrôle « configuration déjà prise » doit tenir même quand tous les envois
  // ont lu le compte AVANT que le premier ne l'enregistre (c'est la mise à jour conditionnelle en base qui départage, pas la lecture).
  let rounds = 0, onlyOne = 0, written = 0;
  for (let i = 1; i <= 4; i++) {
    const C = await registerMinimal(`double.clic${i}@test.tn`);
    const batch = await Promise.all([1, 2, 3, 4, 5].map(() => call('POST', '/account/setup', { token: C.body.access_token, body: { ...FULL(), companyName: `Double Clic ${i} SARL` } })));
    rounds++;
    const wins = batch.filter((x) => x.status === 200).length, losses = batch.filter((x) => x.status === 409).length;
    if (wins === 1 && losses === 4) onlyOne++;
    else console.log('   ronde', i, batch.map((x) => x.status).join(','));
    const doubled = await one(`SELECT "companyName", sector, "setupCompletedAt" FROM users WHERE id = $1`, [C.body.user.id]);
    if (doubled.companyName === `Double Clic ${i} SARL` && doubled.sector === 'restaurant' && doubled.setupCompletedAt !== null) written++;
  }
  check(`cinq envois simultanés, ${rounds} fois de suite : un seul est accepté, les quatre autres répondent 409`, onlyOne === rounds, { rounds, onlyOne });
  check('la société est enregistrée une seule fois, avec les valeurs du gagnant', written === rounds, { rounds, written });

  // ───────────────────────────────────────── 5. Société étrangère ─────────────────────────────────────────
  console.log('\n— Pays et devise —');
  const D = await registerMinimal('claire.dupont@test.tn', { language: 'en' });
  check('langue de l’écran gardée à l’inscription (emails)', (await one(`SELECT language FROM users WHERE id = $1`, [D.body.user.id])).language === 'en');
  r = await call('POST', '/account/setup', { token: D.body.access_token, body: { ...FULL(), name: 'Claire Dupont', companyName: 'Dupont Conseil', countryCode: 'FR', taxId: 'FR12345678901', phone: '06 12 34 56 78', language: 'fr' } });
  check('société étrangère : le numéro doit porter l’indicatif du pays (400)', r.status === 400 && /indicatif/i.test(JSON.stringify(r.body)), r);
  r = await call('POST', '/account/setup', { token: D.body.access_token, body: { ...FULL(), name: 'Claire Dupont', companyName: 'Dupont Conseil', countryCode: 'FR', taxId: 'FR12345678901', phone: '+33 6 12 34 56 78', language: 'fr', currency: 'ZZZ' } });
  check('devise inconnue : 400', r.status === 400, r);
  r = await call('POST', '/account/setup', { token: D.body.access_token, body: { ...FULL(), name: 'Claire Dupont', companyName: 'Dupont Conseil', countryCode: 'FR', taxId: 'FR12345678901', phone: '+33 6 12 34 56 78', language: 'fr' } });
  check('France sans devise indiquée : acceptée', r.status === 200, r);
  r = await call('GET', '/company', { token: D.body.access_token });
  check('la devise du pays (euro) s’applique, sans timbre ni TVA tunisienne',
    r.body.countryCode === 'FR' && r.body.currency === 'EUR' && r.body.stampDutyEnabled === false && Number(r.body.defaultVatRate) === 0 && r.body.phone === '+33612345678' && r.body.legalName === 'Dupont Conseil', r.body);
  const E = await registerMinimal('youssef.alami@test.tn');
  r = await call('POST', '/account/setup', { token: E.body.access_token, body: { ...FULL(), name: 'Youssef Alami', companyName: 'Alami Trading', countryCode: 'MA', taxId: 'IF12345678', phone: '+212 6 61 23 45 67', currency: 'USD', sector: 'wholesale' } });
  check('Maroc en dollars : la devise choisie est gardée', r.status === 200, r);
  r = await call('GET', '/company/profile', { token: E.body.access_token });
  check('profil de la société : MA / USD', r.body.countryCode === 'MA' && r.body.currency === 'USD', r.body);

  // ───────────────────────────────────────── 6. Ancien formulaire et lien direct ─────────────────────────────────────────
  console.log('\n— Ancien formulaire complet, et secteur choisi avant l’inscription —');
  r = await call('POST', '/auth/register', { ip: nextIp(), body: { name: 'Sami Trabelsi', companyName: 'Sami Boutique', email: 'ancien.formulaire@test.tn', phone: '22 535 181', password: PASSWORD, sector: 'commerce', acceptTerms: true } });
  check('nom + société + secteur fournis : inscription acceptée, rien à configurer', r.status === 201 && r.body.account?.setupRequired === false && r.body.user?.sector === 'commerce' && r.body.user?.name === 'Sami Trabelsi' && r.body.user?.companyName === 'Sami Boutique', r.body);
  const legacyToken = r.body.access_token;
  r = await call('GET', '/account/setup', { token: legacyToken });
  check('GET /account/setup : déjà terminé', r.status === 200 && r.body.required === false && !!r.body.completedAt, r.body);
  r = await call('POST', '/account/setup', { token: legacyToken, body: FULL() });
  check('POST /account/setup sur un compte déjà configuré : 409', r.status === 409, r);
  r = await call('GET', '/auth/me', { token: legacyToken });
  check('le compte reste tel quel (téléphone de l’ancien formulaire, société, secteur)', r.body.phone === '+21622535181' && r.body.companyName === 'Sami Boutique' && r.body.sector === 'commerce', r.body);

  r = await call('POST', '/auth/register', { ip: nextIp(), body: { email: 'lien.direct@test.tn', password: PASSWORD, sector: 'wholesale', acceptTerms: true } });
  check('secteur seul (lien « Créer mon compte » d’une édition) : accepté, mais la configuration reste à faire', r.status === 201 && r.body.account?.setupRequired === true && r.body.user?.sector === 'wholesale', r.body);
  const deep = r.body.access_token;
  r = await call('GET', '/account/setup', { token: deep });
  check('le secteur déjà choisi est prérempli', r.body.required === true && r.body.sector === 'wholesale', r.body);
  r = await call('POST', '/account/setup', { token: deep, body: { ...FULL(), companyName: 'Lien Direct SARL', sector: 'education' } });
  check('… et peut être changé à la configuration', r.status === 200 && r.body.user?.sector === 'education', r);
  r = await call('POST', '/auth/register', { ip: nextIp(), body: { email: 'secteur.inconnu@test.tn', password: PASSWORD, sector: 'astrologie', acceptTerms: true } });
  check('secteur inconnu à l’inscription : toujours refusé', r.status === 400, r);

  // ───────────────────────────────────────── 7. Qui n'est jamais concerné ─────────────────────────────────────────
  console.log('\n— Comptes de l’administrateur, membres d’équipe, autres sociétés —');
  r = await call('POST', '/auth/login', { body: { email: 'owner@test.tn', password: 'Test#12345' } });
  check('compte ouvert par l’administrateur : jamais conduit à l’assistant', r.status === 200 && r.body.account?.setupRequired === false, r.body.account);
  const ownerToken = r.body.access_token;
  r = await call('GET', '/account/setup', { token: ownerToken });
  check('… GET /account/setup : rien à faire', r.status === 200 && r.body.required === false, r.body);
  r = await call('POST', '/account/setup', { token: ownerToken, body: FULL() });
  check('… POST /account/setup : 409 (ses données ne se réécrivent pas par ce chemin)', r.status === 409, r);
  r = await call('GET', '/company', { token: ownerToken });
  check('… la société de ce compte n’a pas bougé', r.body.legalName !== 'Boutique Amel SARL', r.body.legalName);

  // Un membre d'équipe d'un propriétaire qui n'a pas encore terminé sa configuration (cas limite, créé directement en base).
  const F = await registerMinimal('proprio.en.attente@test.tn');
  const hash = await bcrypt.hash('Equipe#2026ok', 10);
  await db.query(`INSERT INTO users (email,password,name,role,"ownerId",modules,"signupSource") VALUES ('membre.equipe@test.tn',$1,'Membre Equipe','sales',$2,'{}','admin')`, [hash, F.body.user.id]);
  r = await call('POST', '/auth/login', { body: { email: 'membre.equipe@test.tn', password: 'Equipe#2026ok' } });
  check('membre d’équipe : jamais conduit à l’assistant, même si le propriétaire n’a pas fini', r.status === 200 && r.body.account?.setupRequired === false && r.body.user?.isTeamMember === true, r.body.account);
  const memberToken = r.body.access_token;
  r = await call('GET', '/account', { token: memberToken });
  check('GET /account (membre) : pas de configuration, pas de gestion du compte', r.status === 200 && r.body.account?.setupRequired === false && r.body.canManage === false, r.body);
  r = await call('GET', '/account/setup', { token: memberToken });
  check('GET /account/setup (membre) : rien à faire', r.status === 200 && r.body.required === false, r.body);
  r = await call('POST', '/account/setup', { token: memberToken, body: FULL() });
  check('POST /account/setup (membre) : 403 — seul le propriétaire configure', r.status === 403, r);
  const stillPending = await one(`SELECT "companyName", "setupCompletedAt" FROM users WHERE id = $1`, [F.body.user.id]);
  check('… le propriétaire n’a pas été touché', stillPending.companyName === null && stillPending.setupCompletedAt === null, stillPending);

  // Isolation : la configuration d'une société ne touche jamais celle d'une autre.
  const G = await registerMinimal('autre.societe@test.tn');
  const gCompany = await one(`SELECT "legalName", "taxId", address FROM companies WHERE "userId" = $1`, [G.body.user.id]);
  check('une société voisine n’a pas été modifiée par les configurations ci-dessus', gCompany.taxId === null && gCompany.address === null && gCompany.legalName !== 'Boutique Amel SARL', gCompany);
  r = await call('GET', '/account/setup', { token: G.body.access_token });
  check('… et voit ses propres valeurs (rien de celles des autres)', r.body.required === true && r.body.company?.name === '' && r.body.profile?.email === 'autre.societe@test.tn' && r.body.company?.taxId === '', r.body);
  const sameCompanyTwice = await one(`SELECT count(*)::int AS n FROM companies WHERE "userId" = $1`, [idA]);
  check('une seule fiche société par compte', sameCompanyTwice.n === 1, sameCompanyTwice);

  await db.end();
  console.log(`\n${passes} vérifications réussies, ${failures} échec(s).`);
  process.exit(failures ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
