// Tests de bout en bout de la couche SaaS — Inovexa ERP est GRATUIT et 100 % en ligne : inscription avec code de
// vérification reçu par email, compte ouvert sans essai ni échéance, plus aucune route de paiement, suspension et
// fermeture par l'administrateur, isolation entre sociétés, modules par secteur, droits de l'administrateur, logistique
// et transporteurs.
// Lancé par run.sh sur une base neuve créée par les migrations (DATABASE_URL, BASE). Le serveur de l'ERP est démarré avec
// SMTP_* pointant vers le faux serveur d'emails démarré ci-dessous (voir fakes.js).
const { Client } = require('pg');
const bcrypt = require('bcrypt');
const { startFakeSmtp } = require('./fakes');

const BASE = process.env.BASE || 'http://127.0.0.1:4101';
let passes = 0, failures = 0;
function check(name, cond, extra) {
  if (cond) { passes++; console.log('  ok  ', name); }
  else { failures++; console.log('  FAIL', name, extra !== undefined ? JSON.stringify(extra).slice(0, 500) : ''); }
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
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const PASSWORD = 'Essai#2026ok';
const signup = (over = {}) => ({ name: 'Sami Trabelsi', companyName: 'Société', email: 'x@test.tn', phone: '22 535 181', password: PASSWORD, sector: 'commerce', acceptTerms: true, ...over });

(async () => {
  const db = new Client({ connectionString: process.env.DATABASE_URL });
  await db.connect();
  const one = async (sql, params) => (await db.query(sql, params)).rows[0];
  const smtp = await startFakeSmtp(Number(process.env.FAKE_SMTP_PORT));
  /** Un compte fermé (suspendu, fermé, adresse à confirmer) reçoit 403 ACCOUNT_BLOCKED — plus jamais 402 « paiement requis ». */
  const blocked = (res, reason) => res.status === 403 && res.body.code === 'ACCOUNT_BLOCKED' && (!reason || res.body.reason === reason);
  /** Attend un email reçu par cette adresse après le n-ième déjà vu. */
  const waitMail = async (email, after, timeoutMs = 6000) => {
    const deadline = Date.now() + timeoutMs;
    while (Date.now() < deadline) {
      const found = smtp.mails.slice(after).find((m) => m.to.includes(String(email).toLowerCase()));
      if (found) return found;
      await sleep(80);
    }
    return null;
  };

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

  // ═════════════════════════ Site public ═════════════════════════
  console.log('— Site public');
  let r = await call('GET', '/public/config');
  let row;
  check('configuration publique : ERP gratuit, ni essai, ni prix, ni moyen de paiement', r.status === 200 && r.body.free === true && ['trialHours', 'currency', 'vatRate', 'paymentMethods', 'onlinePayment'].every((k) => !(k in r.body)), r.body);
  check('code de vérification par email actif', r.body.requireEmailVerification === true, r.body);
  check('les nouveaux modules Rendez-vous et Projets sont connus', r.body.modules.includes('appointments') && r.body.modules.includes('projects'), r.body.modules);
  check('Google non configuré : aucun identifiant client exposé ; plus aucun champ de la connexion avec Apple', r.body.googleClientId === null && !('appleClientId' in r.body), r.body);
  r = await call('GET', '/public/sectors');
  check('15 secteurs proposés, « Autre activité » en dernier', r.status === 200 && r.body.length === 15 && r.body[14].code === 'other' && r.body.every((s) => Array.isArray(s.modules) && s.itemCount > 0), r.body.map((s) => s.code));
  const bySector = Object.fromEntries(r.body.map((s) => [s.code, s.modules]));
  check('chaque secteur reçoit les modules qui lui correspondent (agenda, projets, caisse, logistique)', bySector.healthcare.includes('appointments') && bySector.beauty.includes('appointments') && bySector.restaurant.includes('appointments') && bySector.construction.includes('projects') && bySector.services.includes('projects') && bySector.services.includes('appointments') && !bySector.commerce.includes('appointments') && !bySector.logistics.includes('projects'), bySector);
  check('le module Production n’existe plus : aucun secteur ne le propose', r.body.every((s) => !s.modules.includes('production')), r.body.filter((s) => s.modules.includes('production')).map((s) => s.code));
  r = await call('GET', '/public/sectors/automotive');
  check('nouveau secteur (automobile) : pièces et prestations d’atelier suggérées', r.status === 200 && r.body.items.some((i) => i.kind === 'service') && r.body.items.some((i) => i.kind === 'product') && r.body.items.every((i) => i.basis), r.body.items?.length);
  r = await call('GET', '/public/sectors/logistics');
  check('catalogue logistique : catégories, suggestions et avertissement « valeurs indicatives »', r.status === 200 && r.body.categories.length >= 3 && r.body.items.length >= 5 && /indicatives/.test(r.body.disclaimer) && r.body.items.every((i) => i.basis), r.body.disclaimer);
  const logisticsItems = r.body.items;
  r = await call('GET', '/public/sectors/inconnu');
  check('secteur inconnu : 404', r.status === 404, r);
  r = await call('GET', '/public/plans');
  check('plus aucune formule ni aucun prix : /public/plans n’existe plus (404)', r.status === 404, r);
  r = await call('POST', '/public/payments/paddle/webhook', { body: { event_type: 'transaction.completed' } });
  check('plus aucune notification de paiement reçue (404)', r.status === 404, r);
  r = await call('GET', '/public/service-offers');
  check('prestations de départ : tarifs en dollars', r.status === 200 && r.body.every((o) => o.price === null || o.price < 200), r.body.length);

  // ═════════════════════════ Inscription ═════════════════════════
  console.log('— Inscription');
  r = await call('POST', '/auth/register', { body: signup({ email: 'a@test.tn', role: 'admin' }) });
  check('champ « role » refusé à l’inscription (400)', r.status === 400, r);
  r = await call('POST', '/auth/register', { body: signup({ email: 'a@test.tn', modules: { hr: true }, subscriptionEnd: '2099-01-01' }) });
  check('champs « modules » / « subscriptionEnd » refusés (400)', r.status === 400, r);
  r = await call('POST', '/auth/register', { body: signup({ email: 'a@test.tn', password: 'motdepasse' }) });
  check('mot de passe faible refusé', r.status === 400, r);
  r = await call('POST', '/auth/register', { body: signup({ email: 'a@test.tn', sector: 'astrologie' }) });
  check('secteur inconnu refusé', r.status === 400, r);
  r = await call('POST', '/auth/register', { body: signup({ email: 'a@test.tn', phone: '12 34' }) });
  check('téléphone invalide refusé', r.status === 400, r);
  r = await call('POST', '/auth/register', { body: signup({ email: 'a@test.tn', acceptTerms: false }) });
  check('conditions non acceptées : refusé', r.status === 400, r);
  r = await call('POST', '/auth/register', { body: signup({ email: 'pas-un-email' }) });
  check('email invalide refusé', r.status === 400, r);

  const seenA = smtp.mails.length;
  r = await call('POST', '/auth/register', { body: signup({ email: 'A@Test.tn', companyName: 'Restaurant A', sector: 'restaurant', city: 'Sousse', taxId: '1234567X/A/M/000' }) });
  check('inscription : 201, jeton, rôle client', r.status === 201 && !!r.body.access_token && r.body.user.role === 'client' && r.body.user.email === 'a@test.tn', r);
  const A = { token: r.body.access_token, id: r.body.user.id };
  const acc = r.body.account;
  check('compte gratuit : état ACTIVE, sans essai ni échéance, ouvert dès que le code est saisi', acc.status === 'ACTIVE' && acc.free === true && acc.blocked === true && acc.reason === 'EMAIL_NOT_VERIFIED' && ['trialEndsAt', 'trialStartedAt', 'endsAt', 'remainingSeconds', 'planCode', 'subscriptionEnd'].every((k) => !(k in acc)), acc);
  check('un code à 6 chiffres est envoyé par email (valable 15 min, nouveau code possible après 60 s)', r.body.emailSent === true && r.body.verification.required === true && r.body.verification.sent === true && r.body.verification.expiresInMinutes === 15 && r.body.verification.resendInSeconds === 60, r.body.verification);
  row = await one('SELECT "accountStatus", "trialEndsAt", "subscriptionEnd", "expiryEnforced" FROM users WHERE id = $1', [A.id]);
  check('en base : compte ACTIVE, aucune date d’essai ni d’échéance', row.accountStatus === 'ACTIVE' && row.trialEndsAt === null && row.subscriptionEnd === null && row.expiryEnforced === false, row);
  const mods = r.body.user.modules;
  check('modules du secteur restaurant : caisse, stock et agenda oui ; logistique et projets non ; aucune clé « production »', mods.pos === true && mods.stock === true && mods.hr === true && mods.appointments === true && mods.logistics === false && !('production' in mods) && mods.projects === false && mods.dashboard === true, mods);
  check('téléphone enregistré au format international', (await one('SELECT phone, sector, "signupSource", "emailVerifiedAt" FROM users WHERE id = $1', [A.id])).phone === '+21622535181');
  const company = await one('SELECT "legalName", city, "taxId" FROM companies WHERE "userId" = $1', [A.id]);
  check('fiche société créée avec les informations facultatives', company && company.legalName === 'Restaurant A' && company.city === 'Sousse' && company.taxId === '1234567X/A/M/000', company);

  r = await call('POST', '/auth/register', { body: signup({ email: 'a@test.tn', companyName: 'Doublon' }) });
  check('email déjà utilisé : 409', r.status === 409, r);

  // ═════════════════════════ Code de vérification reçu par email ═════════════════════════
  console.log('— Vérification de l’email par code à 6 chiffres');
  r = await call('GET', '/clients', { token: A.token });
  check('adresse non confirmée : l’ERP reste fermé (403 ACCOUNT_BLOCKED, EMAIL_NOT_VERIFIED)', blocked(r, 'EMAIL_NOT_VERIFIED'), r);
  r = await call('GET', '/auth/me', { token: A.token });
  check('le profil reste lisible : adresse non confirmée, accès fermé par le code', r.status === 200 && r.body.emailVerified === false && r.body.account.reason === 'EMAIL_NOT_VERIFIED', r.body.account);
  const codeA = await smtp.codeFor('a@test.tn', seenA);
  const mailA = smtp.mails.slice(seenA).find((m) => m.to.includes('a@test.tn'));
  check('l’email contient un code de 6 chiffres', /^\d{6}$/.test(codeA) && /Inovexa/.test(mailA.text), mailA?.text.slice(0, 200));
  row = await one('SELECT "emailCodeHash", "emailCodeExpires", "emailCodeAttempts" FROM users WHERE id = $1', [A.id]);
  check('le code n’est pas gardé en clair : seule son empreinte est en base, valable 15 min', /^[0-9a-f]{64}$/.test(row.emailCodeHash) && Math.abs(new Date(row.emailCodeExpires).getTime() - (Date.now() + 15 * 60_000)) < 60_000, row);
  r = await call('POST', '/auth/verify-email', { body: { email: 'a@test.tn', token: 'x'.repeat(64) } });
  check('ancien lien de confirmation, jeton invalide : refusé (400)', r.status === 400, r);
  r = await call('POST', '/auth/verify-email-code', { body: { code: codeA } });
  check('saisie du code sans être connecté : 401', r.status === 401, r);
  r = await call('POST', '/auth/verify-email-code', { token: A.token, body: { code: 'abcdef' } });
  check('code mal formé : refusé (400)', r.status === 400, r);
  const wrong = codeA === '000000' ? '111111' : '000000';
  r = await call('POST', '/auth/verify-email-code', { token: A.token, body: { code: wrong } });
  check('mauvais code : refusé, il reste 4 essais', r.status === 400 && r.body.code === 'CODE_INVALID' && r.body.remainingAttempts === 4, r);
  for (let i = 0; i < 3; i++) await call('POST', '/auth/verify-email-code', { token: A.token, body: { code: wrong } });
  r = await call('POST', '/auth/verify-email-code', { token: A.token, body: { code: wrong } });
  check('5e erreur : le code est verrouillé', r.status === 400 && r.body.code === 'CODE_LOCKED', r);
  r = await call('POST', '/auth/verify-email-code', { token: A.token, body: { code: codeA } });
  check('même le bon code est refusé une fois verrouillé (impossible d’essayer les 1 000 000 de codes)', r.status === 400 && r.body.code === 'CODE_LOCKED', r);
  r = await call('POST', '/auth/resend-verification', { token: A.token });
  check('nouveau code demandé trop tôt : 429 avec le temps d’attente', r.status === 429 && r.body.code === 'CODE_TOO_SOON' && r.body.retryInSeconds > 0 && r.body.retryInSeconds <= 60, r);
  await db.query(`UPDATE users SET "emailCodeSentAt" = now() - interval '2 minutes' WHERE id = $1`, [A.id]);
  const seenResend = smtp.mails.length;
  r = await call('POST', '/auth/resend-verification', { token: A.token });
  check('nouveau code demandé après une minute : envoyé', r.status === 200 && r.body.emailSent === true && r.body.expiresInMinutes === 15, r);
  const codeA2 = await smtp.codeFor('a@test.tn', seenResend);
  if (codeA2 !== codeA) {
    r = await call('POST', '/auth/verify-email-code', { token: A.token, body: { code: codeA } });
    check('l’ancien code ne marche plus', r.status === 400 && r.body.code === 'CODE_INVALID', r);
  }
  r = await call('POST', '/auth/verify-email-code', { token: A.token, body: { code: codeA2 } });
  check('bon code : adresse confirmée, accès ouvert', r.status === 200 && r.body.success === true && r.body.account.blocked === false && r.body.account.status === 'ACTIVE', r);
  r = await call('POST', '/auth/verify-email-code', { token: A.token, body: { code: codeA2 } });
  check('code ressaisi après confirmation : sans effet', r.status === 200 && r.body.alreadyVerified === true, r);
  r = await call('GET', '/clients', { token: A.token });
  check('l’ERP s’ouvre dès que le code est bon', r.status === 200, r);
  row = await one('SELECT "emailVerifiedAt", "emailCodeHash" FROM users WHERE id = $1', [A.id]);
  check('adresse confirmée en base, empreinte du code effacée', !!row.emailVerifiedAt && row.emailCodeHash === null, row);

  const seenB = smtp.mails.length;
  r = await call('POST', '/auth/register', { body: signup({ email: 'b@test.tn', companyName: 'Boutique B', sector: 'commerce' }) });
  const B = { token: r.body.access_token, id: r.body.user.id };
  const codeB = await smtp.codeFor('b@test.tn', seenB);
  await db.query(`UPDATE users SET "emailCodeExpires" = now() - interval '1 minute' WHERE id = $1`, [B.id]);
  r = await call('POST', '/auth/verify-email-code', { token: B.token, body: { code: codeB } });
  check('code expiré : refusé même s’il est exact', r.status === 400 && r.body.code === 'CODE_EXPIRED', r);
  const seenLogin = smtp.mails.length;
  r = await call('POST', '/auth/login', { body: { email: 'b@test.tn', password: PASSWORD } });
  check('connexion d’un compte non confirmé : un nouveau code part tout seul', r.status === 200 && r.body.account.reason === 'EMAIL_NOT_VERIFIED', r);
  const codeB2 = await smtp.codeFor('b@test.tn', seenLogin);
  if (codeB2 !== codeA2) {
    r = await call('POST', '/auth/verify-email-code', { token: B.token, body: { code: codeA2 } });
    check('le code d’une autre société ne sert à rien', r.status === 400 && r.body.code === 'CODE_INVALID', r);
  }
  r = await call('POST', '/auth/verify-email-code', { token: B.token, body: { code: codeB2 } });
  check('B confirme son adresse avec le nouveau code', r.status === 200 && r.body.account.blocked === false, r);

  const C = await signUp({ email: 'c@test.tn', companyName: 'Transports C', sector: 'logistics' });
  const D = await signUp({ email: 'd@test.tn', companyName: 'Grossiste D', sector: 'wholesale' });
  check('quatre sociétés distinctes créées et confirmées', new Set([A.id, B.id, C.id, D.id]).size === 4 && [A, B, C, D].every((x) => x.token) && C.verify?.status === 200 && D.verify?.status === 200);

  r = await call('POST', '/auth/login', { body: { email: 'a@test.tn', password: PASSWORD } });
  check('connexion par email : état du compte renvoyé', r.status === 200 && r.body.account.status === 'ACTIVE' && r.body.account.free === true && r.body.account.blocked === false && r.body.user.sector === 'restaurant', r);
  r = await call('GET', '/auth/me', { token: A.token });
  check('profil : compte gratuit ouvert, adresse confirmée, aucune donnée d’abonnement', r.status === 200 && r.body.account.status === 'ACTIVE' && r.body.emailVerified === true && ['trialEndsAt', 'subscriptionEnd', 'planCode', 'billingCycle', 'userLimit', 'expiryEnforced', 'paddleCustomerId'].every((k) => !(k in r.body)), r.body);
  r = await call('POST', '/auth/verify-email', { body: { email: 'a@test.tn', token: 'x'.repeat(64) } });
  check('ancien lien de confirmation : une adresse déjà confirmée le reste', r.status === 200 && r.body.alreadyVerified === true, r);
  r = await call('POST', '/auth/resend-verification', { token: A.token });
  check('nouveau code pour une adresse déjà confirmée : rien à faire', r.status === 200 && r.body.alreadyVerified === true, r);
  r = await call('POST', '/auth/google', { body: { credential: 'x'.repeat(60) } });
  check('Google non configuré : 503, pas de connexion', r.status === 503, r);
  r = await call('POST', '/auth/google', { body: { credential: 'x'.repeat(60), role: 'admin' } });
  check('connexion Google : champ « role » refusé (400)', r.status === 400, r);
  r = await call('POST', '/auth/apple', { body: { identityToken: 'x'.repeat(60) } });
  check('connexion avec Apple retirée : la route n’existe plus (404)', r.status === 404, r);

  // ═════════════════════════ Compte vu par le client ═════════════════════════
  console.log('— Compte (client) : gratuit, plus aucune route de paiement');
  r = await call('GET', '/account', { token: A.token });
  check('compte : gratuit, 1 utilisateur, contacts du support, aucun champ de formule ni de paiement', r.status === 200 && r.body.account.status === 'ACTIVE' && r.body.account.free === true && r.body.users.used === 1 && r.body.canManage === true && r.body.emailEnabled === true && ['plan', 'payment', 'checkout', 'pendingPayment', 'renewal'].every((k) => !(k in r.body)), r.body);
  r = await call('GET', '/account');
  check('compte sans connexion : 401', r.status === 401, r);
  for (const [method, path] of [['GET', '/billing/subscription'], ['GET', '/billing/plans'], ['GET', '/billing/payments'], ['POST', '/billing/checkout'], ['POST', '/billing/payments'], ['POST', '/billing/cancel'], ['POST', '/billing/portal'], ['GET', '/billing/modules']]) {
    r = await call(method, path, { token: A.token, body: method === 'POST' ? { planCode: 'starter', billingCycle: 'monthly' } : undefined });
    check(`plus aucune route d’abonnement : ${method} ${path} → 404`, r.status === 404, r);
  }

  // ═════════════════════════ Élévation de privilèges ═════════════════════════
  console.log('— Élévation de privilèges par le profil');
  r = await call('PATCH', '/users/profile', { token: B.token, body: { role: 'admin', ownerId: A.id, modules: {}, isActive: false, password: 'pirate', subscriptionEnd: '2099-01-01', accountStatus: 'ACTIVE', trialEndsAt: '2099-01-01', expiryEnforced: false, twoFactorEnabled: true, tokenVersion: 99, name: 'Nouveau Nom' } });
  check('profil modifié : 200', r.status === 200 && r.body.name === 'Nouveau Nom', r);
  check('le profil renvoyé ne contient aucun secret', !('password' in r.body) && !('twoFactorSecret' in r.body) && !('passwordResetHash' in r.body) && !('emailVerifyHash' in r.body) && !('tokenVersion' in r.body), Object.keys(r.body));
  const bRow = await one('SELECT role, "ownerId", "isActive", "accountStatus", "trialEndsAt", "expiryEnforced", "twoFactorEnabled", "tokenVersion", "subscriptionEnd", modules FROM users WHERE id = $1', [B.id]);
  check('rôle, rattachement et état du compte inchangés', bRow.role === 'client' && bRow.ownerId === null && bRow.isActive === true && bRow.accountStatus === 'ACTIVE' && bRow.expiryEnforced === false && bRow.twoFactorEnabled === false && bRow.tokenVersion === 0 && bRow.subscriptionEnd === null && bRow.trialEndsAt === null && bRow.modules.sales === true, bRow);
  r = await call('POST', '/auth/login', { body: { email: 'b@test.tn', password: PASSWORD } });
  check('le mot de passe n’a pas été changé par le profil', r.status === 200, r);
  for (const path of ['/admin/overview', '/admin/accounts', '/admin/clients', '/admin/settings', '/admin/sectors', '/admin/service-offers', '/admin/audit', '/admin/security']) {
    r = await call('GET', path, { token: B.token });
    check(`client refusé sur ${path} : 403`, r.status === 403, r);
  }
  r = await call('POST', '/admin/clients', { token: B.token, body: { email: 'z@test.tn', password: PASSWORD, name: 'Z', companyName: 'Z' } });
  check('client refusé pour créer un compte (403, plus de 200 avec { error })', r.status === 403, r);

  // ═════════════════════════ Isolation entre sociétés ═════════════════════════
  console.log('— Isolation entre sociétés');
  const clientA = (await call('POST', '/clients', { token: A.token, body: { name: 'Client de A', email: 'ca@a.tn' } })).body;
  const supplierA = (await call('POST', '/suppliers', { token: A.token, body: { name: 'Fournisseur A', email: 'fa@a.tn' } })).body;
  const categoryA = (await call('POST', '/categories', { token: A.token, body: { name: 'Plats A' } })).body;
  const productA = (await call('POST', '/products', { token: A.token, body: { name: 'Pizza A', sku: 'PZ-A', price: 12, quantity: 0, categoryId: categoryA.id } })).body;
  const employeeA = (await call('POST', '/employees', { token: A.token, body: { name: 'Employé A', email: 'ea@a.tn', salary: 900 } })).body;
  check('A crée client, fournisseur, catégorie, produit, employé', [clientA, supplierA, categoryA, productA, employeeA].every((x) => x && x.id), [clientA, supplierA, categoryA, productA, employeeA]);

  for (const [what, path] of [['client', `/clients/${clientA.id}`], ['fournisseur', `/suppliers/${supplierA.id}`], ['produit', `/products/${productA.id}`], ['employé', `/employees/${employeeA.id}`]]) {
    r = await call('GET', path, { token: D.token });
    check(`D ne lit pas le ${what} de A (404)`, r.status === 404, r);
    r = await call('PUT', path, { token: D.token, body: { name: 'Piraté' } });
    check(`D ne modifie pas le ${what} de A (404)`, r.status === 404, r);
    r = await call('DELETE', path, { token: D.token });
    check(`D ne supprime pas le ${what} de A (404)`, r.status === 404, r);
  }
  r = await call('GET', '/clients', { token: D.token });
  check('la liste des clients de D ne contient rien de A', r.status === 200 && Array.isArray(r.body) && r.body.every((c) => c.id !== clientA.id), r);

  // « Créer » avec l'id d'une ligne existante ne doit pas l'écraser
  r = await call('POST', '/suppliers', { token: D.token, body: { id: supplierA.id, userId: A.id, name: 'Pirate', email: 'p@b.tn' } });
  check('création avec l’id d’un fournisseur de A : une NOUVELLE ligne est créée pour D', (r.status === 200 || r.status === 201) && r.body.id !== supplierA.id && r.body.userId === D.id, r);
  const supplierD = r.body;
  row = await one('SELECT name, "userId" FROM suppliers WHERE id = $1', [supplierA.id]);
  check('le fournisseur de A est intact', row.name === 'Fournisseur A' && row.userId === A.id, row);
  for (const [path, body, table, id] of [
    ['/clients', { id: clientA.id, name: 'Pirate', email: 'p@b.tn' }, 'clients', clientA.id],
    ['/categories', { id: categoryA.id, name: 'Pirate' }, 'categories', categoryA.id],
    ['/employees', { id: employeeA.id, name: 'Pirate', email: 'pe@b.tn' }, 'employees', employeeA.id],
    ['/departments', { id: 1, name: 'Dept D' }, null, null],
  ]) {
    r = await call('POST', path, { token: D.token, body });
    if (table) {
      row = await one(`SELECT "userId", name FROM "${table}" WHERE id = $1`, [id]);
      check(`POST ${path} avec l’id d’une ligne de A : la ligne de A reste à A`, row.userId === A.id && row.name !== 'Pirate', { r, row });
    } else {
      check(`POST ${path} : la ligne créée appartient à D`, (r.status === 200 || r.status === 201) && r.body.userId === D.id, r);
    }
  }
  // « Modifier » en changeant le rattachement ne doit pas déplacer la ligne chez une autre société
  r = await call('PUT', `/suppliers/${supplierD.id}`, { token: D.token, body: { userId: A.id, id: supplierA.id, name: 'Fournisseur D' } });
  check('modification avec un autre userId : acceptée mais le rattachement est ignoré', r.status === 200 && r.body.id === supplierD.id && r.body.userId === D.id, r);
  row = await one('SELECT COUNT(*)::int AS n FROM suppliers WHERE "userId" = $1', [A.id]);
  check('A n’a toujours qu’un fournisseur', row.n === 1, row);
  r = await call('POST', '/sales', { token: D.token, body: { productId: productA.id, quantity: 1, unitPrice: 5, clientName: 'X' } });
  check('D ne vend pas un produit de A', r.status === 404, r);

  // ═════════════════════════ Modules par secteur ═════════════════════════
  console.log('— Modules par secteur (contrôle côté serveur)');
  r = await call('POST', '/logistics/client/shipments', { token: A.token, body: { clientName: 'X', address: 'Y' } });
  check('restaurant : écrire dans la logistique est refusé (403 MODULE_DISABLED)', r.status === 403 && r.body.code === 'MODULE_DISABLED' && r.body.module === 'logistics', r);
  r = await call('POST', '/Logistics/client/shipments', { token: A.token, body: { clientName: 'X', address: 'Y' } });
  check('même refus avec une majuscule dans l’URL', r.status === 403 && r.body.code === 'MODULE_DISABLED', r);
  r = await call('GET', '/logistics/client/shipments', { token: A.token });
  check('les lectures restent ouvertes (tableau de bord, rapports)', r.status === 200 && Array.isArray(r.body), r);
  r = await call('POST', '/appointments', { token: B.token, body: { title: 'Rendez-vous B', startAt: new Date(Date.now() + 86400000).toISOString() } });
  check('commerce : le module Rendez-vous n’est pas dans son secteur (403 MODULE_DISABLED)', r.status === 403 && r.body.code === 'MODULE_DISABLED' && r.body.module === 'appointments', r);

  // ═════════════════════════ Logistique et transporteurs ═════════════════════════
  console.log('— Logistique : expéditions, transporteurs, cloisonnement');
  r = await call('POST', '/transporteurs', { token: C.token, body: { name: 'Livreur C1', email: 'c1@test.tn', phone: '98 111 222', password: '123456' } });
  check('transporteur : mot de passe faible refusé (400 au lieu d’une erreur 500)', r.status === 400, r);
  r = await call('POST', '/transporteurs', { token: C.token, body: { name: 'Livreur C1', email: 'c1@test.tn', phone: '98 111 222', password: 'Livreur#2026' } });
  check('transporteur créé pour C', (r.status === 200 || r.status === 201) && r.body.id && r.body.clientId === C.id, r);
  const carrierC = r.body;
  r = await call('POST', '/transporteurs', { token: D.token, body: { name: 'Livreur D1', email: 'd1@test.tn', password: 'Livreur#2026' } });
  const carrierD = r.body;
  r = await call('POST', '/logistics/client/shipments', { token: C.token, body: { trackingNumber: 'TN-0001', clientName: '', address: 'Tunis' } });
  check('expédition sans destinataire : 400 avec un message clair', r.status === 400 && /Destinataire/.test(String(r.body.message)), r);
  r = await call('POST', '/logistics/client/shipments', { token: C.token, body: { trackingNumber: 'TN-0001', clientName: 'Client 1', address: 'Tunis', phone: '22 535 181', amount: '25.5', transporteurId: carrierC.id, status: '' } });
  check('expédition créée et confiée au transporteur', (r.status === 200 || r.status === 201) && r.body.trackingNumber === 'TN-0001' && r.body.transporteurId === carrierC.id && r.body.status === 'pending' && Number(r.body.amount) === 25.5, r);
  const s1 = r.body;
  r = await call('POST', '/logistics/client/shipments', { token: C.token, body: { trackingNumber: 'TN-0001', clientName: 'Autre', address: 'Sfax' } });
  check('même numéro de suivi dans la même société : 409', r.status === 409, r);
  r = await call('POST', '/logistics/client/shipments', { token: D.token, body: { trackingNumber: 'TN-0001', clientName: 'Client D', address: 'Bizerte', transporteurId: carrierD.id } });
  check('même numéro de suivi dans une AUTRE société : accepté', (r.status === 200 || r.status === 201) && r.body.clientId === D.id, r);
  const s2 = r.body;
  r = await call('POST', '/logistics/client/shipments', { token: C.token, body: { clientName: 'Sans numéro', address: 'Nabeul' } });
  check('numéro de suivi proposé automatiquement', (r.status === 200 || r.status === 201) && /^EXP-\d{8}-\d+$/.test(r.body.trackingNumber), r);
  const s3 = r.body;
  r = await call('PUT', `/logistics/client/shipments/${s3.id}`, { token: C.token, body: { transporteurId: carrierD.id } });
  check('confier un colis au transporteur d’une autre société : refusé', r.status === 400, r);
  r = await call('PATCH', `/logistics/client/shipments/${s2.id}/assign`, { token: C.token, body: { transporteurId: carrierC.id } });
  check('C ne touche pas à l’expédition de D (404)', r.status === 404, r);
  r = await call('PATCH', `/logistics/client/shipments/${s3.id}/status`, { token: C.token, body: { status: 'envolé' } });
  check('statut inconnu refusé', r.status === 400, r);
  r = await call('GET', '/logistics/stats', { token: C.token });
  check('statistiques logistiques réelles', r.status === 200 && r.body.total === 2 && r.body.pending === 2 && r.body.unassigned === 1 && r.body.carriers === 1 && r.body.byCarrier[0].total === 1 && r.body.byMonth.length === 6, r);

  r = await call('POST', '/auth/login', { body: { email: 'c1@test.tn', password: 'Livreur#2026' } });
  check('le transporteur se connecte (pas de compte client propre)', r.status === 200 && r.body.user.role === 'transporteur' && r.body.account === null, r);
  const carrierToken = r.body.access_token;
  r = await call('GET', '/transporteur/shipments', { token: carrierToken });
  check('le transporteur ne voit que ses expéditions', r.status === 200 && r.body.length === 1 && r.body[0].id === s1.id, r);
  r = await call('GET', '/logistics/shipments', { token: carrierToken });
  check('même résultat par /logistics/shipments (plus de confusion d’identifiants)', r.status === 200 && r.body.length === 1 && r.body[0].id === s1.id, r);
  r = await call('PATCH', `/transporteur/shipments/${s1.id}/status`, { token: carrierToken, body: { status: 'in_transit' } });
  check('le transporteur met à jour le statut de SON expédition', r.status === 200 && r.body.status === 'in_transit', r);
  r = await call('PATCH', `/transporteur/shipments/${s2.id}/status`, { token: carrierToken, body: { status: 'delivered' } });
  check('il ne peut pas toucher à l’expédition d’une autre société (404)', r.status === 404, r);
  r = await call('PATCH', `/logistics/transporteur/shipments/${s2.id}/status`, { token: carrierToken, body: { status: 'delivered' } });
  check('ni par l’autre route', r.status === 403 || r.status === 404, r);
  for (const [m, p] of [['GET', '/logistics/client/shipments'], ['GET', '/transporteurs'], ['POST', '/logistics/client/shipments'], ['GET', '/logistics/stats']]) {
    r = await call(m, p, { token: carrierToken, body: m === 'POST' ? { clientName: 'x', address: 'y' } : undefined });
    check(`transporteur refusé sur ${m} ${p} (403)`, r.status === 403, r);
  }
  r = await call('DELETE', `/transporteurs/${carrierD.id}`, { token: C.token });
  check('C ne supprime pas le transporteur de D (404)', r.status === 404, r);

  // ═════════════════════════ Suggestions du secteur ═════════════════════════
  console.log('— Suggestions par secteur → produits de la société');
  r = await call('GET', '/account/suggestions', { token: C.token });
  check('suggestions du secteur de la société', r.status === 200 && r.body.current === 'logistics' && r.body.items.length === logisticsItems.length, r.body.current);
  const service = logisticsItems.find((i) => i.kind === 'service');
  const goods = logisticsItems.filter((i) => i.kind === 'product').slice(0, 2);
  r = await call('POST', '/products/suggestions/import', { token: C.token, body: { itemIds: [service.id, ...goods.map((g) => g.id)], overrides: { [goods[0].id]: { price: 3.3 } } } });
  check('3 suggestions copiées dans les produits de C', (r.status === 200 || r.status === 201) && r.body.created === 3 && r.body.skipped === 0, r);
  const productsC = (await call('GET', '/products', { token: C.token })).body;
  const pService = productsC.find((p) => p.name === service.name);
  const pGoods = productsC.find((p) => p.name === goods[0].name);
  check('prestation créée sans stock, au prix suggéré', pService && pService.isStockable === false && Number(pService.price) === Number(service.sellingPrice), pService);
  check('produit créé avec le prix choisi par la société et le coût indicatif', pGoods && Number(pGoods.price) === 3.3 && Number(pGoods.avgCost) === Number(goods[0].purchasePrice) && pGoods.categoryId, pGoods);
  r = await call('POST', '/products/suggestions/import', { token: C.token, body: { itemIds: [service.id, goods[0].id] } });
  check('nouvel import : rien n’est créé en double', r.body.created === 0 && r.body.skipped === 2, r);
  r = await call('GET', `/products/${pGoods.id}`, { token: D.token });
  check('les produits créés restent privés à C', r.status === 404, r);
  row = await one('SELECT COUNT(*)::int AS n FROM sector_items');
  check('le catalogue de la plateforme n’est pas modifié par l’import', row.n > 50, row);

  // ═════════════════════════ Équipe ═════════════════════════
  console.log('— Équipe : droits et casse des URL');
  r = await call('POST', '/team/members', { token: A.token, body: { email: 'v@test.tn', name: 'Viewer A', role: 'viewer', password: 'Viewer#2026' } });
  check('membre d’équipe invité', r.status === 201 && r.body.id, r);
  r = await call('POST', '/auth/login', { body: { email: 'v@test.tn', password: 'Viewer#2026' } });
  const viewerToken = r.body.access_token;
  check('le membre hérite de l’état du compte de sa société', r.status === 200 && r.body.account.status === 'ACTIVE' && r.body.user.isTeamMember === true, r);
  r = await call('DELETE', `/products/${productA.id}`, { token: viewerToken });
  check('lecteur : suppression refusée (403)', r.status === 403, r);
  r = await call('DELETE', `/Products/${productA.id}`, { token: viewerToken });
  check('lecteur : même refus avec « /Products » (contournement par la casse fermé)', r.status === 403, r);
  r = await call('GET', '/Audit', { token: viewerToken });
  check('lecteur : journal d’audit refusé même avec une majuscule', r.status === 403, r);
  r = await call('GET', '/account', { token: viewerToken });
  check('le membre consulte le compte sans pouvoir le gérer', r.status === 200 && r.body.canManage === false && r.body.users.used === 2, r);
  r = await call('PUT', '/account/modules', { token: viewerToken, body: { modules: ['sales'] } });
  check('seul le propriétaire choisit les modules (403)', r.status === 403, r);

  // ═════════════════════════ Modules squelettes supprimés ═════════════════════════
  console.log('— Anciennes routes sans données (customers, export, search) supprimées');
  for (const path of ['/customers', '/export', '/search']) {
    r = await call('GET', path);
    check(`${path} sans connexion : 404 (la route n'existe plus)`, r.status === 404, r);
    r = await call('POST', path, { body: { name: 'x' } });
    check(`POST ${path} sans connexion : 404`, r.status === 404, r);
    r = await call('GET', path, { token: A.token });
    check(`${path} avec un compte client : 404`, r.status === 404, r);
  }

  // ═════════════════════════ Administrateur ═════════════════════════
  console.log('— Administrateur de la plateforme');
  await db.query(`INSERT INTO users (email,password,name,role,modules) VALUES ($1,$2,'Admin','admin','{}')`, ['admin@test.tn', await bcrypt.hash('Admin#2026-secret', 10)]);
  r = await call('POST', '/auth/login', { body: { email: 'admin@test.tn', password: 'Admin#2026-secret' } });
  check('connexion administrateur (pas de compte client)', r.status === 200 && r.body.user.role === 'admin' && r.body.account === null, r);
  const admin = r.body.access_token;
  r = await call('GET', '/admin/overview', { token: admin });
  check('tableau de bord : 5 comptes, tous ouverts (gratuits), aucun indicateur de revenu', r.status === 200 && r.body.customers.total === 5 && r.body.customers.active === 5 && r.body.customers.suspended === 0 && r.body.customers.closed === 0 && r.body.newRegistrations === 5 && ['mrr', 'revenue', 'revenueByMonth', 'conversion', 'plans', 'pendingPayments', 'currency'].every((k) => !(k in r.body)), r.body);
  check('répartition par secteur et par module', r.body.sectors.find((s) => s.code === 'restaurant')?.count === 1 && r.body.modules.find((m) => m.key === 'sales')?.count === 5, r.body.sectors);
  r = await call('GET', '/admin/accounts?status=ACTIVE&q=transports', { token: admin });
  check('recherche et filtre des comptes, sans aucun champ de paiement', r.status === 200 && r.body.total === 1 && r.body.items[0].id === C.id && r.body.items[0].account.status === 'ACTIVE' && !('paymentStatus' in r.body.items[0]) && !('totalPaid' in r.body.items[0]), r);
  r = await call('GET', '/admin/accounts?limit=2&offset=0', { token: admin });
  check('pagination côté serveur', r.body.total === 5 && r.body.items.length === 2 && r.body.limit === 2, r.body.total);
  r = await call('GET', '/admin/clients', { token: admin });
  check('ancienne liste des clients : uniquement les propriétaires (pas les membres d’équipe), sans dates d’abonnement', r.status === 200 && r.body.length === 5 && r.body.every((c) => !('password' in c) && !('subscriptionEnd' in c) && !('planCode' in c)), r.body.length);

  r = await call('GET', '/admin/settings', { token: admin });
  check('réglages de départ : code de vérification actif, aucun réglage d’essai, de formule ni de paiement', r.status === 200 && r.body.requireEmailVerification === true && r.body.emailVerificationActive === true && r.body.catalogVersion === 4 && ['currency', 'vatRate', 'trialHours', 'manualPayments', 'paymentMethods', 'paymentInstructions', 'paymentLink', 'onlinePayment', 'issuerName', 'paymentMethodOptions'].every((k) => !(k in r.body)), r.body);
  r = await call('PUT', '/admin/settings', { token: admin, body: { requireEmailVerification: false } });
  check('code de vérification désactivé par l’administrateur : accepté', r.status === 200 && r.body.requireEmailVerification === false, r);
  r = await call('GET', '/public/config');
  check('le site le sait : plus de code demandé', r.body.requireEmailVerification === false, r.body);
  {
    const seen = smtp.mails.length;
    const off = await call('POST', '/auth/register', { body: signup({ email: 'off@test.tn', companyName: 'Sans code', sector: 'commerce' }) });
    check('sans code exigé : l’ERP est ouvert tout de suite (le code part quand même par email)', off.status === 201 && off.body.verification.required === false && off.body.account.blocked === false, off.body.verification);
    const offToken = off.body.access_token;
    r = await call('GET', '/clients', { token: offToken });
    check('et il fonctionne sans confirmation', r.status === 200, r);
    await db.query(`DELETE FROM users WHERE email = 'off@test.tn'`);
    void seen;
  }
  r = await call('PUT', '/admin/settings', { token: admin, body: { requireEmailVerification: true } });
  check('code de vérification réactivé (le serveur sait envoyer des emails)', r.status === 200 && r.body.requireEmailVerification === true, r);
  r = await call('PUT', '/admin/settings', { token: admin, body: { supportEmail: 'support@test.tn' } });
  check('réglages enregistrés', r.status === 200 && r.body.supportEmail === 'support@test.tn', r);
  r = await call('PUT', '/admin/settings', { token: admin, body: { supportEmail: 'pas-une-adresse' } });
  check('email de support invalide refusé', r.status === 400, r);
  r = await call('PUT', '/admin/settings', { token: admin, body: { trialHours: 0, currency: 'MAD', vatRate: 7, manualPayments: true, paymentLink: 'javascript:alert(1)', paymentMethods: ['card'], issuerName: 'X' } });
  check('anciens réglages d’essai et de paiement : ignorés (rien à régler, l’ERP est gratuit)', r.status === 200 && ['currency', 'manualPayments', 'paymentLink', 'paymentMethods', 'trialHours'].every((k) => !(k in r.body)), r.body);
  row = await one('SELECT currency, "manualPayments", "paymentLink", "trialHours", "issuerName" FROM platform_settings WHERE id = 1');
  check('… et rien n’a changé en base', row.currency === 'USD' && row.manualPayments === false && row.paymentLink === null && row.trialHours === 72 && row.issuerName === null, row);
  r = await call('GET', '/admin/settings', { token: admin });
  check('réglages : Google non configuré, emails configurés, plus aucun état de la connexion avec Apple', r.status === 200 && !('appleConfigured' in r.body) && r.body.googleConfigured === false && r.body.mailConfigured === true && r.body.supportEmail === 'support@test.tn', r.body);
  for (const [method, path] of [['GET', '/admin/plans'], ['POST', '/admin/plans'], ['GET', '/admin/payments'], ['POST', '/admin/payments'], ['GET', '/admin/online-payment'], ['POST', '/admin/online-payment/test'], ['POST', '/admin/maintenance/sweep'], ['POST', `/admin/accounts/${D.id}/activate`], ['POST', `/admin/accounts/${D.id}/extend-trial`], ['PATCH', `/admin/accounts/${D.id}/subscription`], ['PATCH', `/admin/clients/${D.id}/extend`]]) {
    r = await call(method, path, { token: admin, body: method === 'GET' ? undefined : { months: 12, hours: 48, days: 30 } });
    check(`plus aucune route de formule ni de paiement côté administrateur : ${method} ${path.replace(/\d+/, ':id')} → 404`, r.status === 404, r);
  }

  // ═════════════════════════ Plus d'essai à durée limitée ═════════════════════════
  console.log('— ERP gratuit : un ancien essai « terminé » ne ferme plus rien');
  const countsBefore = await one('SELECT (SELECT COUNT(*) FROM clients WHERE "userId" = $1)::int AS clients, (SELECT COUNT(*) FROM products WHERE "userId" = $1)::int AS products, (SELECT COUNT(*) FROM employees WHERE "userId" = $1)::int AS employees', [A.id]);
  await db.query(`UPDATE users SET "accountStatus" = 'TRIAL', "trialStartedAt" = now() - interval '72 hours 1 minute', "trialEndsAt" = now() - interval '1 minute' WHERE id = $1`, [A.id]);
  r = await call('GET', '/clients', { token: A.token });
  check('compte resté en essai dans une ancienne version, essai échu : l’ERP reste ouvert', r.status === 200, r);
  await db.query(`UPDATE users SET "accountStatus" = 'EXPIRED', "statusReason" = 'TRIAL_EXPIRED', "subscriptionEnd" = now() - interval '1 day', "expiryEnforced" = true WHERE id = $1`, [A.id]);
  r = await call('GET', '/clients', { token: A.token });
  check('compte marqué « expiré » par une ancienne version : ouvert lui aussi', r.status === 200, r);
  r = await call('GET', '/products', { token: viewerToken });
  check('… pour toute son équipe', r.status === 200, r);
  r = await call('GET', '/auth/me', { token: A.token });
  check('le profil annonce un compte gratuit ouvert', r.status === 200 && r.body.account.status === 'ACTIVE' && r.body.account.blocked === false && r.body.account.free === true, r.body.account);
  r = await call('GET', '/admin/accounts?status=ACTIVE&q=restaurant', { token: admin });
  check('l’administrateur le voit ouvert (ACTIVE)', r.status === 200 && r.body.total === 1 && r.body.items[0].id === A.id, r.body);
  await db.query(`UPDATE users SET "accountStatus" = 'ACTIVE', "statusReason" = NULL WHERE id = $1`, [A.id]);
  const countsAfter = await one('SELECT (SELECT COUNT(*) FROM clients WHERE "userId" = $1)::int AS clients, (SELECT COUNT(*) FROM products WHERE "userId" = $1)::int AS products, (SELECT COUNT(*) FROM employees WHERE "userId" = $1)::int AS employees', [A.id]);
  check('aucune donnée touchée', JSON.stringify(countsBefore) === JSON.stringify(countsAfter) && countsAfter.clients === 1 && countsAfter.products === 1, [countsBefore, countsAfter]);

  r = await call('POST', '/billing/contact', { token: A.token, body: { subject: 'Question', message: 'Bonjour, une question.' } });
  check('plus de formulaire « écrire à l’administrateur » (404)', r.status === 404, r);
  r = await call('GET', '/admin/messages', { token: admin });
  check('plus de boîte de messages côté administrateur (404)', r.status === 404, r);
  r = await call('GET', '/admin/overview', { token: admin });
  check('le tableau de bord ne compte plus de messages', !('unreadMessages' in r.body), Object.keys(r.body));

  // ═════════════════════════ Équipe illimitée, chiffres de la plateforme ═════════════════════════
  console.log('— Tous les modules du secteur et une équipe sans limite, gratuitement');
  r = await call('POST', '/appointments', { token: A.token, body: { title: 'Table de 4', startAt: new Date(Date.now() + 86400000).toISOString(), partySize: 4 } });
  check('l’agenda du restaurant fonctionne', r.status === 201 && r.body.userId === A.id, r);
  await db.query(`UPDATE users SET "userLimit" = 2, "planCode" = 'starter' WHERE id = $1`, [A.id]); // reste d'une ancienne formule
  r = await call('POST', '/team/members', { token: A.token, body: { email: 'v2@test.tn', name: 'Vendeur', role: 'sales', password: 'Vendeur#2026' } });
  check('3e utilisateur accepté', r.status === 201, r);
  r = await call('POST', '/team/members', { token: A.token, body: { email: 'v3@test.tn', name: 'Encore', role: 'sales', password: 'Vendeur#2026' } });
  check('4e utilisateur accepté aussi : plus aucune limite (l’ancienne limite de formule est ignorée)', r.status === 201, r);
  r = await call('GET', '/account', { token: A.token });
  check('le compte compte 4 utilisateurs, sans limite', r.status === 200 && r.body.users.used === 4 && !('limit' in r.body.users), r.body.users);

  r = await call('GET', '/admin/overview', { token: admin });
  check('tableau de bord : 5 comptes ouverts, répartition par secteur, module et origine', r.status === 200 && r.body.customers.total === 5 && r.body.customers.active === 5 && r.body.sectors.find((s) => s.code === 'restaurant')?.count === 1 && r.body.modules.find((m) => m.key === 'sales')?.count === 5 && r.body.sources.find((x) => x.source === 'self')?.count === 4 && r.body.registrationsByMonth.reduce((n, m) => n + m.count, 0) === 5, r.body);
  r = await call('GET', '/admin/stats', { token: admin });
  check('ancien écran : comptes, sans chiffre d’affaires', r.status === 200 && r.body.totalClients === 5 && r.body.suspendedClients === 0 && r.body.closedClients === 0 && !('totalRevenue' in r.body) && !('expiredClients' in r.body), r.body);
  r = await call('GET', `/admin/accounts/${A.id}`, { token: admin });
  check('fiche du compte : société, équipe, activité, volumes — aucun paiement', r.status === 200 && r.body.company.taxId === '1234567X/A/M/000' && r.body.team.length === 3 && r.body.activity.length > 3 && r.body.usage.clients === 1 && !('payments' in r.body) && r.body.account.free === true, { team: r.body.team?.length, usage: r.body.usage, keys: Object.keys(r.body) });
  r = await call('GET', '/admin/audit', { token: admin });
  check('journal : inscriptions tracées', r.status === 200 && r.body.items.some((i) => i.action === 'account_registered'), r.body.items.map((i) => i.action).slice(0, 12));

  // ═════════════════════════ Suspension, réactivation, fermeture ═════════════════════════
  console.log('— Suspension, réactivation et fermeture par l’administrateur');
  const seenSuspend = smtp.mails.length;
  r = await call('POST', `/admin/accounts/${A.id}/suspend`, { token: admin, body: { reason: 'Usage abusif' } });
  check('compte suspendu', r.status === 200 && r.body.status === 'SUSPENDED' && r.body.blocked === true, r);
  const mailSuspend = await waitMail('a@test.tn', seenSuspend);
  check('le client est prévenu par email, avec le motif et un lien vers son compte (pas un mot sur un paiement)', !!mailSuspend && /suspendu/i.test(mailSuspend.text) && /Usage abusif/.test(mailSuspend.text) && /\/account/.test(mailSuspend.text) && !/paiement|abonnement|formule/i.test(mailSuspend.text), mailSuspend?.text.slice(0, 400));
  r = await call('GET', '/clients', { token: A.token });
  check('compte suspendu : 403 ACCOUNT_BLOCKED (SUSPENDED)', blocked(r, 'SUSPENDED') && !/paiement|abonnement|formule/i.test(r.body.message), r);
  r = await call('POST', '/clients', { token: A.token, body: { name: 'Pendant la suspension', email: 'x@a.tn' } });
  check('écriture refusée aussi', blocked(r, 'SUSPENDED'), r);
  r = await call('GET', '/products', { token: viewerToken });
  check('le membre d’équipe est fermé avec sa société', blocked(r, 'SUSPENDED'), r);
  r = await call('PATCH', '/users/profile', { token: A.token, body: { name: 'X' } });
  check('modifier son profil ne contourne rien', blocked(r), r);
  r = await call('PUT', '/account/modules', { token: A.token, body: { modules: ['sales'] } });
  check('ni changer ses modules', blocked(r), r);
  r = await call('POST', '/auth/login', { body: { email: 'a@test.tn', password: PASSWORD } });
  check('un compte suspendu peut se connecter pour voir sa situation', r.status === 200 && r.body.account.reason === 'SUSPENDED', r);
  r = await call('GET', '/account', { token: A.token });
  check('la page « Mon compte » reste accessible, avec les contacts du support', r.status === 200 && r.body.account.blocked === true && r.body.account.reason === 'SUSPENDED' && r.body.support.email === 'support@test.tn', r.body);
  r = await call('POST', `/admin/accounts/${A.id}/reactivate`, { token: admin });
  check('réactivation : le compte gratuit est rouvert', r.status === 200 && r.body.status === 'ACTIVE' && r.body.blocked === false, r);
  r = await call('GET', '/clients', { token: A.token });
  check('accès rétabli, données intactes', r.status === 200 && r.body.length === 1, r);

  r = await call('POST', `/admin/accounts/${D.id}/close`, { token: B.token, body: {} });
  check('un client ne ferme pas le compte d’un autre (403)', r.status === 403, r);
  r = await call('POST', `/admin/accounts/${D.id}/close`, { token: admin, body: { reason: 'Demande du client' } });
  check('fermeture du compte D par l’administrateur', r.status === 200 && r.body.status === 'CANCELLED' && r.body.blocked === true, r);
  r = await call('GET', '/products', { token: D.token });
  check('compte fermé : 403 ACCOUNT_BLOCKED (CANCELLED)', blocked(r, 'CANCELLED'), r);
  row = await one('SELECT COUNT(*)::int AS n FROM shipments WHERE "clientId" = $1', [D.id]);
  check('les données du compte fermé sont conservées', row.n === 1, row);
  r = await call('GET', `/admin/accounts?status=CANCELLED`, { token: admin });
  check('l’administrateur retrouve le compte fermé', r.status === 200 && r.body.total === 1 && r.body.items[0].id === D.id, r.body);
  r = await call('GET', '/admin/audit', { token: admin });
  check('journal : suspension, réactivation et fermeture tracées', ['account_suspended', 'account_reactivated', 'account_closed'].every((a) => r.body.items.some((i) => i.action === a)), r.body.items.map((i) => i.action).slice(0, 12));
  r = await call('POST', `/admin/accounts/${C.id}/suspend`, { token: admin, body: {} });
  r = await call('GET', '/transporteur/shipments', { token: carrierToken });
  check('le transporteur garde son accès à ses livraisons (compte distinct)', r.status === 200, r);
  await call('POST', `/admin/accounts/${C.id}/reactivate`, { token: admin });

  r = await call('GET', '/admin/overview', { token: admin });
  check('tableau de bord : 4 comptes ouverts, 1 fermé sur la période', r.body.customers.active === 4 && r.body.customers.closed === 1 && r.body.closures === 1, r.body.customers);

  // ═════════════════════════ Sessions ═════════════════════════
  console.log('— Sessions');
  r = await call('PATCH', '/users/change-password', { token: A.token, body: { oldPassword: PASSWORD, newPassword: 'Nouveau#2026ok' } });
  check('changement de mot de passe : nouveau jeton remis', r.status === 200 && !!r.body.access_token && r.body.access_token !== A.token, r);
  const newToken = r.body.access_token;
  r = await call('GET', '/auth/me', { token: A.token });
  check('l’ancienne session est fermée (401)', r.status === 401, r);
  r = await call('GET', '/auth/me', { token: newToken });
  check('la nouvelle session fonctionne', r.status === 200, r);
  r = await call('PATCH', `/admin/clients/${B.id}/toggle`, { token: admin });
  r = await call('GET', '/auth/me', { token: B.token });
  check('compte désactivé par l’administrateur : session coupée tout de suite', r.status === 401, r);

  // ═════════════════════════ Rapports et indicateurs ═════════════════════════
  console.log('— Rapports enregistrés et indicateurs sans chiffres inventés');
  r = await call('POST', '/reports/saved', { token: newToken, body: { name: 'Ventes de novembre', type: 'sales', data: { total: 12.5, rows: [1, 2] } } });
  check('rapport enregistré en base', (r.status === 200 || r.status === 201) && r.body.report && r.body.report.id, r);
  const savedReport = r.body.report;
  r = await call('GET', '/reports/saved', { token: newToken });
  check('le rapport est retrouvé (il ne dépend plus de la mémoire du serveur)', r.status === 200 && r.body.length === 1 && r.body[0].data.total === 12.5, r);
  row = await one('SELECT COUNT(*)::int AS n FROM saved_reports WHERE "userId" = $1', [A.id]);
  check('ligne présente dans la table saved_reports', row.n === 1, row);
  r = await call('GET', '/reports/saved', { token: C.token });
  check('une autre société ne voit pas ce rapport', r.status === 200 && r.body.length === 0, r);
  r = await call('DELETE', `/reports/saved/${savedReport.id}`, { token: C.token });
  check('ni ne peut le supprimer (404)', r.status === 404, r);
  r = await call('POST', '/reports/saved', { token: newToken, body: { name: '', type: 'sales' } });
  check('rapport sans nom refusé', r.status === 400, r);
  r = await call('GET', '/reports/logistics', { token: C.token });
  check('rapport logistique réel (il était toujours vide)', r.status === 200 && r.body.total === 2 && r.body.inTransit === 1 && r.body.pending === 1 && r.body.items.length === 2, r);
  r = await call('GET', '/ia/predictions', { token: newToken });
  check('prévision : pas de chiffre sans historique, et la raison est donnée', r.status === 200 && r.body.nextMonthSales === null && r.body.confidence === null && !!r.body.reason, r);
  r = await call('GET', '/ia/forecast', { token: newToken });
  check('projection : vide sans historique', r.status === 200 && Array.isArray(r.body.forecast) && r.body.forecast.length === 0 && !!r.body.reason, r);
  r = await call('GET', '/ia/stats/compare', { token: newToken });
  check('comparaison mensuelle : null quand il n’y a pas de mois précédent (plus de « +5,2 % » fixe)', r.status === 200 && r.body.clientGrowth === null && r.body.salesGrowth === null && r.body.profitGrowth === null, r);
  r = await call('DELETE', `/reports/saved/${savedReport.id}`, { token: newToken });
  check('le propriétaire supprime son rapport', r.status === 200 && r.body.success === true, r);

  // ═════════════════════════ Mise à niveau du contenu de départ ═════════════════════════
  console.log('— Mise à niveau du contenu de départ (installation en version 1, puis 2)');
  r = await call('POST', '/admin/maintenance/upgrade-catalog', { token: newToken });
  check('mise à niveau : réservée à l’administrateur (403)', r.status === 403, r);
  r = await call('POST', '/admin/maintenance/upgrade-catalog', { token: admin });
  check('base neuve : déjà à jour, rien n’est modifié', r.status === 200 && r.body.upgraded === false, r);
  // On remet la base dans l'état d'une installation en version 1.
  const BASE_V1 = ['products', 'categories', 'clients', 'invoices', 'finance', 'reports', 'analytics', 'ai'];
  const V1_MANUFACTURING = [...BASE_V1, 'stock', 'sales', 'purchases', 'orders', 'suppliers', 'logistics', 'hr', 'objectives'];
  const V2_RESTAURANT = [...BASE_V1, 'stock', 'sales', 'pos', 'purchases', 'suppliers', 'hr', 'objectives'];
  await db.query(`UPDATE sectors SET modules = $1 WHERE code = 'manufacturing'`, [JSON.stringify(V1_MANUFACTURING)]);
  await db.query(`UPDATE sectors SET modules = $1 WHERE code = 'healthcare'`, [JSON.stringify(['products', 'sales'])]); // personnalisé par l'administrateur
  await db.query(`UPDATE sectors SET modules = $1 WHERE code = 'restaurant'`, [JSON.stringify(V2_RESTAURANT)]); // sans l'agenda : contenu de la version 2
  const NEW = ['agrifood', 'automotive', 'ecommerce', 'textile', 'beauty'];
  await db.query(`DELETE FROM sector_items WHERE "sectorId" IN (SELECT id FROM sectors WHERE code = ANY($1))`, [NEW]);
  await db.query(`DELETE FROM sector_categories WHERE "sectorId" IN (SELECT id FROM sectors WHERE code = ANY($1))`, [NEW]);
  await db.query(`DELETE FROM service_offers WHERE "sectorCode" = ANY($1)`, [NEW]);
  await db.query(`DELETE FROM sectors WHERE code = ANY($1)`, [NEW]);
  await db.query(`UPDATE service_offers SET price = 300 WHERE name = 'Mise en service standard'`);
  await db.query(`UPDATE service_offers SET price = 275 WHERE name = 'Formation des utilisateurs'`); // prix changé par l'administrateur
  await db.query(`UPDATE platform_settings SET "catalogVersion" = 1, "requireEmailVerification" = false`);
  // Le compte A (restaurant) a ses modules sans l'agenda, comme avant la mise à niveau.
  const aModules = (await one('SELECT modules FROM users WHERE id = $1', [A.id])).modules;
  await db.query('UPDATE users SET modules = $1 WHERE id = $2', [JSON.stringify({ ...aModules, appointments: false, projects: false }), A.id]);
  // Deux ateliers inscrits avant la mise à niveau : l'un en libre-service, l'autre créé par l'administrateur avec une ancienne formule.
  const E = await signUp({ email: 'e@test.tn', companyName: 'Atelier E', sector: 'manufacturing' });
  check('avant la mise à niveau : un atelier s’inscrit avec les modules de la version 1', E.r.status === 201 && E.r.body.user.modules.stock === true && E.r.body.user.modules.hr === true, E.r.body.user?.modules);
  await db.query(`INSERT INTO users (email, password, name, "companyName", role, sector, "planCode", "accountStatus", "signupSource", modules) SELECT 'f@test.tn', password, 'F', 'Atelier F', 'client', 'manufacturing', 'starter', 'ACTIVE', 'admin', modules FROM users WHERE id = $1`, [E.id]);

  r = await call('POST', '/admin/maintenance/upgrade-catalog', { token: admin });
  check('mise à niveau exécutée une fois (version 1 → 4)', r.status === 200 && r.body.upgraded === true && r.body.from === 1, r);
  r = await call('POST', '/admin/maintenance/upgrade-catalog', { token: admin });
  check('second appel : plus rien à faire', r.status === 200 && r.body.upgraded === false, r);
  const sectorsNow = (await call('GET', '/admin/sectors', { token: admin })).body;
  const sectorBy = (code) => sectorsNow.find((s) => s.code === code);
  check('secteur resté d’origine (industrie) : ses modules sont gardés, sans Production', !sectorBy('manufacturing').modules.includes('production') && V1_MANUFACTURING.every((m) => sectorBy('manufacturing').modules.includes(m)), sectorBy('manufacturing').modules);
  check('secteur resté de la version 2 : l’agenda est ajouté au restaurant', sectorBy('restaurant').modules.includes('appointments') && V2_RESTAURANT.every((m) => sectorBy('restaurant').modules.includes(m)), sectorBy('restaurant').modules);
  check('secteur personnalisé par l’administrateur : laissé tel quel', sectorBy('healthcare').modules.join() === 'products,sales', sectorBy('healthcare').modules);
  check('nouveaux secteurs créés avec leurs suggestions, « Autre activité » reste en dernier', sectorsNow.length === 15 && NEW.every((c) => sectorBy(c) && sectorBy(c).itemCount > 0) && sectorsNow[14].code === 'other', sectorsNow.map((s) => s.code));
  check('les nouveaux secteurs reçoivent d’emblée l’agenda (beauté) ou les projets', sectorBy('beauty').modules.includes('appointments') && sectorBy('automotive').modules.includes('appointments'), [sectorBy('beauty').modules, sectorBy('automotive').modules]);
  row = await one(`SELECT COUNT(*)::int AS n, BOOL_OR("isPublic") AS public, MAX(price) AS max FROM service_offers WHERE "sectorCode" = ANY($1)`, [NEW]);
  check('leurs prestations de mise en service sont créées en brouillon', row.n === 5 && row.public === false && Number(row.max) <= 160, row);
  r = await call('GET', '/admin/settings', { token: admin });
  check('version 4, code de vérification par email réactivé', r.body.catalogVersion === 4 && r.body.requireEmailVerification === true, { version: r.body.catalogVersion, verification: r.body.requireEmailVerification });
  r = await call('GET', '/admin/service-offers', { token: admin });
  const offerBy = (name) => r.body.find((o) => o.name === name);
  check('prestations : leurs tarifs ne sont plus touchés par la mise à niveau (300 et 275 conservés)', Number(offerBy('Mise en service standard').price) === 300 && Number(offerBy('Formation des utilisateurs').price) === 275, [offerBy('Mise en service standard').price, offerBy('Formation des utilisateurs').price]);
  await db.query(`UPDATE service_offers SET price = 95 WHERE name = 'Mise en service standard'`);
  await db.query(`UPDATE service_offers SET price = 80 WHERE name = 'Formation des utilisateurs'`);
  row = await one('SELECT currency, "paymentMethods" FROM platform_settings WHERE id = 1');
  check('ni la devise ni les anciens moyens de paiement ne sont touchés (l’ERP est gratuit)', row.currency === 'USD' && row.paymentMethods === null, row);
  r = await call('GET', '/auth/me', { token: E.token });
  check('compte en essai du secteur : plus aucune trace de Production, ses autres modules sont intacts', r.status === 200 && !('production' in r.body.modules) && r.body.modules.stock === true, r.body.modules);
  row = await one(`SELECT modules FROM users WHERE email = 'f@test.tn'`);
  check('compte créé par l’administrateur : aucune trace de Production non plus', !('production' in row.modules) && row.modules.stock === true, row.modules);
  row = await one(`SELECT (SELECT COUNT(*) FROM sectors WHERE modules::text LIKE '%production%')::int AS sectors, (SELECT COUNT(*) FROM users WHERE modules::text LIKE '%"production"%')::int AS users`);
  check('après la mise à niveau : plus aucun secteur ni aucun compte ne cite le module Production', row.sectors === 0 && row.users === 0, row);
  row = await one('SELECT modules FROM users WHERE id = $1', [A.id]);
  check('compte du restaurant : reçoit l’agenda (gratuit, aucune formule ne le limite), pas les projets', row.modules.appointments === true && row.modules.projects === false, row.modules);

  await db.query(`DELETE FROM users WHERE email IN ('e@test.tn', 'f@test.tn')`);

  // ── Version 3 → 4 : le module Production est retiré d'une installation qui le proposait encore ──
  console.log('— Mise à niveau 3 → 4 : retrait du module Production');
  const V3_TEXTILE_RECO = ['Créez un ordre de fabrication par modèle : la nomenclature (tissu, fil, boutons par pièce) sort du stock à chaque avancement.', 'Séparez tissus, fournitures et produits finis en catégories pour lire la valeur du stock par famille.', 'Facturez le travail à façon comme une prestation à la pièce.'];
  await db.query(`UPDATE sectors SET modules = modules || '["production"]'::jsonb WHERE code IN ('manufacturing', 'textile')`);
  await db.query(`UPDATE sectors SET modules = '["products","sales","production"]'::jsonb WHERE code = 'healthcare'`); // personnalisé par l'administrateur
  await db.query(`UPDATE sectors SET recommendations = $1::jsonb, description = $2 WHERE code = 'textile'`, [JSON.stringify(V3_TEXTILE_RECO), 'Ateliers de confection, façonniers et marques : tissus, fournitures, ordres de fabrication et livraisons.']);
  await db.query(`INSERT INTO users (email, password, name, "companyName", role, sector, "planCode", "accountStatus", "signupSource", modules) SELECT 'h@test.tn', password, 'H', 'Atelier H', 'client', 'manufacturing', 'enterprise', 'ACTIVE', 'admin', '{"dashboard":true,"stock":true,"sales":true,"production":true}'::json FROM users WHERE id = $1`, [A.id]);
  await db.query(`UPDATE service_offers SET name = 'Agroalimentaire : lots, fabrication et traçabilité', description = 'Suivi par lot, nomenclatures de transformation, inventaire initial.' WHERE "sectorCode" = 'agrifood' AND category = 'setup'`);
  await db.query(`UPDATE service_offers SET name = 'Textile : nomenclatures et ordres de fabrication', description = 'Description personnalisée par l’administrateur.' WHERE "sectorCode" = 'textile' AND category = 'setup'`);
  await db.query(`UPDATE platform_settings SET "catalogVersion" = 3`);
  r = await call('POST', '/admin/maintenance/upgrade-catalog', { token: admin });
  check('mise à niveau 3 → 4 exécutée une fois', r.status === 200 && r.body.upgraded === true && r.body.from === 3, r);
  r = await call('POST', '/admin/maintenance/upgrade-catalog', { token: admin });
  check('second appel : plus rien à faire', r.status === 200 && r.body.upgraded === false, r);
  const s4 = (await call('GET', '/admin/sectors', { token: admin })).body;
  const sec4 = (code) => s4.find((s) => s.code === code);
  check('aucun secteur ne cite plus Production, même celui modifié par l’administrateur (qui garde ses autres modules)', s4.every((s) => !s.modules.includes('production')) && sec4('healthcare').modules.join() === 'products,sales' && sec4('manufacturing').modules.includes('stock') && sec4('textile').modules.includes('stock'), s4.map((s) => [s.code, s.modules.includes('production')]));
  check('textes de départ qui citaient les ordres de fabrication : remplacés dans le secteur resté d’origine', !/fabrication/i.test(sec4('textile').description) && sec4('textile').recommendations.length === 2 && sec4('textile').recommendations.every((t) => !/ordre de fabrication|nomenclature/i.test(t)), [sec4('textile').description, sec4('textile').recommendations]);
  row = await one(`SELECT modules FROM users WHERE email = 'h@test.tn'`);
  check('compte qui avait activé Production : la clé disparaît, ses autres modules restent', !('production' in row.modules) && row.modules.stock === true && row.modules.sales === true, row.modules);
  r = await call('GET', '/admin/service-offers', { token: admin });
  const agro = r.body.find((o) => o.sectorCode === 'agrifood' && o.category === 'setup');
  const tex = r.body.find((o) => o.sectorCode === 'textile' && o.category === 'setup');
  check('prestation inchangée : renommée et décrite sans fabrication', agro.name === 'Agroalimentaire : lots et traçabilité' && !/fabrication|nomenclature/i.test(agro.description), agro);
  check('prestation à description personnalisée : renommée, description conservée', tex.name === 'Textile : tissus, fournitures et façon' && tex.description === 'Description personnalisée par l’administrateur.', tex);
  await db.query(`DELETE FROM users WHERE email = 'h@test.tn'`);

  // ═════════════════════════ Correction de l'adresse email, e-mails en trois langues, outils de l'administrateur ═════════════════════════
  console.log('— Correction de l’adresse email, emails dans la langue du client, outils de l’administrateur');
  {
    /** Premier email reçu par cette adresse après le n-ième déjà vu (l'envoi à l'ancienne adresse part en tâche de fond). */
    const mailTo = async (email, after, timeoutMs = 6000) => {
      const deadline = Date.now() + timeoutMs;
      while (Date.now() < deadline) {
        const found = smtp.mails.slice(after).find((m) => m.to.includes(String(email).toLowerCase()));
        if (found) return found;
        await sleep(80);
      }
      return null;
    };

    // — Inscription : la langue de l'interface décide de la langue des emails.
    const seenH = smtp.mails.length;
    const h = await call('POST', '/auth/register', { body: signup({ email: 'h-faute@test.tn', companyName: 'Boutique H', sector: 'commerce', language: 'es' }) });
    check('inscription depuis l’interface espagnole : compte créé, code exigé et envoyé', h.status === 201 && h.body.verification.required === true && h.body.emailSent === true, h.body.verification);
    const H = { token: h.body.access_token, id: h.body.user.id };
    const codeH1 = await smtp.codeFor('h-faute@test.tn', seenH);
    const mailH1 = smtp.mails.slice(seenH).find((m) => m.to.includes('h-faute@test.tn'));
    check('l’email du code est écrit en espagnol, avec une version HTML', /bienvenida a Inovexa ERP/i.test(mailH1.text) && /Hola /.test(mailH1.text) && /<html lang=3D"es"|<html lang="es"/.test(mailH1.text), mailH1.text.slice(0, 300));
    row = await one(`SELECT language FROM users WHERE id = $1`, [H.id]);
    check('la langue est gardée sur le compte (les emails suivants la suivent)', row.language === 'es', row);
    r = await call('POST', '/auth/register', { body: signup({ email: 'h-ar@test.tn', companyName: 'Langue inconnue', sector: 'commerce', language: 'ar' }) });
    check('une langue qui n’existe pas (ou plus) retombe sur le français', r.status === 201, r.body);
    row = await one(`SELECT language FROM users WHERE email = 'h-ar@test.tn'`);
    check('… enregistrée comme « fr »', row.language === 'fr', row);
    await db.query(`DELETE FROM users WHERE email = 'h-ar@test.tn'`);

    // — Faute de frappe à l'inscription : l'adresse est corrigée avec le mot de passe.
    r = await call('POST', '/auth/change-email', { body: { email: 'h@test.tn', password: PASSWORD } });
    check('corriger l’adresse sans être connecté : 401', r.status === 401, r);
    r = await call('POST', '/auth/change-email', { token: H.token, body: { email: 'h@test.tn', password: 'Mauvais#2026' } });
    check('mauvais mot de passe : refusé (401), l’adresse ne bouge pas', r.status === 401, r);
    row = await one(`SELECT email FROM users WHERE id = $1`, [H.id]);
    check('… l’adresse est restée celle de l’inscription', row.email === 'h-faute@test.tn', row);
    r = await call('POST', '/auth/change-email', { token: H.token, body: { email: 'a@test.tn', password: PASSWORD } });
    check('adresse déjà prise par une autre société : 409', r.status === 409, r);
    const seenChange = smtp.mails.length;
    r = await call('POST', '/auth/change-email', { token: H.token, body: { email: 'H@Test.tn', password: PASSWORD, language: 'en' } });
    check('mot de passe exact : adresse corrigée (casse ignorée), confirmation à refaire, code envoyé', r.status === 200 && r.body.changed === true && r.body.email === 'h@test.tn' && r.body.reverify === true && r.body.emailSent === true && r.body.verification.required === true && r.body.verification.resendInSeconds === 60, r.body);
    const codeH2 = await smtp.codeFor('h@test.tn', seenChange);
    const mailNew = await mailTo('h@test.tn', seenChange);
    check('le code part vers la NOUVELLE adresse, en anglais (langue demandée)', /^\d{6}$/.test(codeH2) && /Hello /.test(mailNew.text), mailNew?.text.slice(0, 200));
    const mailOld = await mailTo('h-faute@test.tn', seenChange);
    check('l’ANCIENNE adresse est prévenue (sans aucun code)', !!mailOld && /h@test\.tn/.test(mailOld.text) && smtp.codeOf(mailOld) === null, mailOld?.text.slice(0, 300));
    row = await one(`SELECT email, "emailVerifiedAt", "emailCodeHash", "emailCodeAttempts" FROM users WHERE id = $1`, [H.id]);
    check('en base : nouvelle adresse, confirmation à refaire, empreinte du code seulement', row.email === 'h@test.tn' && row.emailVerifiedAt === null && /^[0-9a-f]{64}$/.test(row.emailCodeHash) && row.emailCodeAttempts === 0, row);
    r = await call('POST', '/auth/login', { body: { email: 'h-faute@test.tn', password: PASSWORD } });
    check('l’ancienne adresse ne permet plus de se connecter', r.status === 401, r);
    r = await call('GET', '/auth/me', { token: H.token });
    check('profil : nouvelle adresse non confirmée, ERP fermé par le code', r.status === 200 && r.body.email === 'h@test.tn' && r.body.emailVerified === false && r.body.account.reason === 'EMAIL_NOT_VERIFIED', r.body.account);
    r = await call('GET', '/clients', { token: H.token });
    check('l’ERP reste fermé tant que la nouvelle adresse n’est pas confirmée (403 ACCOUNT_BLOCKED)', blocked(r, 'EMAIL_NOT_VERIFIED'), r);
    if (codeH2 !== codeH1) {
      r = await call('POST', '/auth/verify-email-code', { token: H.token, body: { code: codeH1 } });
      check('le code reçu sur l’ancienne adresse ne sert plus à rien', r.status === 400 && r.body.code === 'CODE_INVALID', r);
    }
    r = await call('POST', '/auth/verify-email-code', { token: H.token, body: { code: codeH2 } });
    check('le code reçu sur la nouvelle adresse ouvre l’espace', r.status === 200 && r.body.success === true && r.body.account.blocked === false, r);

    // — Même opération depuis le profil : le mot de passe est exigé pour l'adresse, pas pour le reste.
    r = await call('PATCH', '/users/profile', { token: H.token, body: { name: 'Sami H.', phone: '22 535 181' } });
    check('profil : le nom et le téléphone se changent sans mot de passe', r.status === 200 && r.body.name === 'Sami H.' && !r.body.emailChange, r.body);
    r = await call('PATCH', '/users/profile', { token: H.token, body: { email: 'h2@test.tn' } });
    check('profil : changer l’adresse sans mot de passe est refusé (401)', r.status === 401, r);
    r = await call('PATCH', '/users/profile', { token: H.token, body: { email: 'pas-une-adresse', currentPassword: PASSWORD } });
    check('profil : adresse mal formée (400)', r.status === 400, r);
    const seenProfile = smtp.mails.length;
    r = await call('PATCH', '/users/profile', { token: H.token, body: { email: 'h2@test.tn', currentPassword: PASSWORD, language: 'fr' } });
    check('profil : avec le mot de passe, adresse changée, code envoyé, confirmation exigée', r.status === 200 && r.body.emailChange?.codeSent === true && r.body.emailChange?.verificationRequired === true, r.body);
    await smtp.codeFor('h2@test.tn', seenProfile);
    r = await call('GET', '/auth/me', { token: H.token });
    check('… le compte est de nouveau fermé jusqu’au code', r.status === 200 && r.body.email === 'h2@test.tn' && r.body.account.reason === 'EMAIL_NOT_VERIFIED', r.body.account);

    // — Outils de l'administrateur.
    const V = await signUp({ email: 'h-verifie@test.tn', companyName: 'Boutique V', sector: 'commerce' });
    r = await call('POST', `/admin/accounts/${H.id}/verify-email`, { token: V.token });
    check('un client ne peut pas confirmer sa propre adresse par l’API d’administration (403)', r.status === 403, r);
    r = await call('POST', `/admin/accounts/${H.id}/resend-verification`, { token: V.token, body: {} });
    check('… ni se faire renvoyer un code par cette voie (403)', r.status === 403, r);
    const seenAdmin = smtp.mails.length;
    r = await call('POST', `/admin/accounts/${H.id}/resend-verification`, { token: admin, body: { language: 'es' } });
    check('l’administrateur renvoie un code au client, sans attendre la minute', r.status === 200 && r.body.emailSent === true, r);
    const codeH3 = await smtp.codeFor('h2@test.tn', seenAdmin);
    const mailAdmin = smtp.mails.slice(seenAdmin).find((m) => m.to.includes('h2@test.tn'));
    check('… le code part à l’adresse du compte, dans la langue demandée', /^\d{6}$/.test(codeH3) && /Hola /.test(mailAdmin.text), mailAdmin?.text.slice(0, 200));
    r = await call('POST', `/admin/accounts/${H.id}/verify-email`, { token: admin });
    check('l’administrateur confirme l’adresse à la place du client', r.status === 200 && r.body.success === true && r.body.alreadyVerified === false && !!r.body.verifiedAt, r);
    row = await one(`SELECT "emailVerifiedAt", "emailCodeHash" FROM users WHERE id = $1`, [H.id]);
    check('… adresse confirmée en base, code effacé', !!row.emailVerifiedAt && row.emailCodeHash === null, row);
    r = await call('GET', '/clients', { token: H.token });
    check('… le client ouvre son espace sans code', r.status === 200, r);
    r = await call('POST', `/admin/accounts/${H.id}/verify-email`, { token: admin });
    check('adresse déjà confirmée : sans effet', r.status === 200 && r.body.alreadyVerified === true, r);
    r = await call('POST', `/admin/accounts/${H.id}/resend-verification`, { token: admin, body: {} });
    check('… et rien n’est renvoyé', r.status === 200 && r.body.alreadyVerified === true && r.body.emailSent === false, r);
    r = await call('POST', '/admin/accounts/999999/verify-email', { token: admin });
    check('compte inconnu : 404', r.status === 404, r);
    await sleep(400);
    const journal = (await db.query(`SELECT action, "actorEmail" FROM audit_logs WHERE "userId" = $1 AND action IN ('email_changed', 'email_verified_by_admin', 'email_code_sent_by_admin', 'email_change_failed')`, [H.id])).rows;
    const actions = journal.map((x) => x.action);
    check('le journal garde les changements d’adresse et les actions de l’administrateur', ['email_changed', 'email_verified_by_admin', 'email_code_sent_by_admin', 'email_change_failed'].every((a) => actions.includes(a)), actions);
    check('… avec l’adresse de l’administrateur pour ses actions', journal.filter((x) => x.action.endsWith('_by_admin')).every((x) => x.actorEmail === 'admin@test.tn'), journal);

    // — Diagnostic et test du serveur d'envoi.
    r = await call('GET', '/admin/maintenance/mail', { token: admin });
    check('diagnostic de l’envoi d’emails : configuré, serveur joignable, aucun mot de passe exposé', r.status === 200 && r.body.configured === true && r.body.reachable === true && r.body.host === '127.0.0.1' && r.body.error === null && /no-reply@test\.tn/.test(r.body.from) && !/pass/i.test(JSON.stringify(Object.keys(r.body))), r.body);
    r = await call('GET', '/admin/maintenance/mail', { token: V.token });
    check('… réservé à l’administrateur (403)', r.status === 403, r);
    const seenTest = smtp.mails.length;
    r = await call('POST', '/admin/maintenance/test-email', { token: admin, body: { to: 'verif@test.tn', language: 'en' } });
    check('email de test envoyé à l’adresse demandée', r.status === 200 && r.body.success === true && r.body.to === 'verif@test.tn', r);
    const mailTest = await mailTo('verif@test.tn', seenTest);
    check('… il arrive, dans la langue demandée', !!mailTest && /Inovexa ERP/.test(mailTest.text) && /platform/.test(mailTest.text), mailTest?.text.slice(0, 200));
    const seenSelf = smtp.mails.length;
    r = await call('POST', '/admin/maintenance/test-email', { token: admin, body: {} });
    check('sans adresse : le test part à l’administrateur lui-même', r.status === 200 && r.body.to === 'admin@test.tn' && !!(await mailTo('admin@test.tn', seenSelf)), r);
    r = await call('POST', '/admin/maintenance/test-email', { token: admin, body: { to: 'pas-une-adresse' } });
    check('adresse invalide : 400', r.status === 400, r);
    r = await call('POST', '/admin/maintenance/test-email', { token: V.token, body: {} });
    check('un client ne peut pas envoyer d’email de test (403)', r.status === 403, r);

    await db.query(`DELETE FROM users WHERE id = ANY($1)`, [[H.id, V.id]]);
  }

  // ═════════════════════════ Suppression d'un compte ═════════════════════════
  console.log('— Suppression d’un compte par l’administrateur');
  r = await call('DELETE', `/admin/clients/${C.id}`, { token: admin });
  check('compte supprimé', r.status === 200 && r.body.success === true, r);
  row = await one(`SELECT (SELECT COUNT(*) FROM users WHERE id = $1 OR email = 'c1@test.tn')::int AS users, (SELECT COUNT(*) FROM transporteurs WHERE "clientId" = $1)::int AS carriers, (SELECT COUNT(*) FROM shipments WHERE "clientId" = $1)::int AS shipments, (SELECT COUNT(*) FROM products WHERE "userId" = $1)::int AS products`, [C.id]);
  check('ses transporteurs, leurs comptes et ses données partent avec lui', row.users === 0 && row.carriers === 0 && row.shipments === 0 && row.products === 0, row);
  row = await one('SELECT (SELECT COUNT(*) FROM shipments WHERE "clientId" = $1)::int AS d, (SELECT COUNT(*) FROM clients WHERE "userId" = $2)::int AS a', [D.id, A.id]);
  check('les autres sociétés ne perdent rien', row.d === 1 && row.a === 1, row);

  await db.end();
  console.log(`\n${passes} ok, ${failures} échec(s)`);
  process.exit(failures ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
