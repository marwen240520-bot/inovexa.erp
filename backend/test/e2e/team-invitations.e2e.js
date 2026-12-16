// Tests de bout en bout — équipe :
//  1. invitations par email (lien à usage unique, valable 7 jours) : création, renvoi, annulation, acceptation sans session ;
//  2. Inovexa ERP est GRATUIT : l'équipe est illimitée (une ancienne limite d'utilisateurs restée en base est ignorée) ;
//  3. droits des sous-actions sensibles (règlement, annulation, paie) appliqués par le garde global (ROUTE_RULES).
// Lancé par run.sh sur une base neuve créée par les migrations (DATABASE_URL, BASE). Le serveur de l'ERP est démarré avec
// SMTP_* pointant vers le faux serveur d'emails démarré ci-dessous (voir fakes.js) : aucun vrai email, aucun accès à Internet.
const { Client } = require('pg');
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

(async () => {
  const db = new Client({ connectionString: process.env.DATABASE_URL });
  await db.connect();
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

  /** Jeton du lien d'invitation contenu dans le dernier email reçu par cette adresse après le n-ième email. */
  const linkFor = async (email, afterCount, timeoutMs = 8000) => {
    const deadline = Date.now() + timeoutMs;
    const to = email.toLowerCase();
    while (Date.now() < deadline) {
      const hit = smtp.mails.slice(afterCount).filter((m) => m.to.includes(to))
        .map((m) => (m.text.replace(/=\r?\n/g, '').match(/auth\/invitation\?token=([a-f0-9]{64})/) || [])[1]).filter(Boolean).pop();
      if (hit) return hit;
      await new Promise((r) => setTimeout(r, 80));
    }
    return null;
  };

  const O = await signUp({ email: 'patron@test.tn', companyName: 'Société Invitante', sector: 'commerce' });
  check('propriétaire inscrit (compte gratuit, adresse confirmée)', O.r.status === 201 && O.account.status === 'ACTIVE' && (!O.verify || O.verify.body?.account?.blocked === false), O.r.body);

  // ═════════════════════════ 1. Invitation par email ═════════════════════════
  console.log('— Invitation par email, lien à usage unique');
  let seen = smtp.mails.length;
  let r = await call('POST', '/team/invitations', { token: O.token, body: { email: 'Nadia@Test.tn', name: 'Nadia Ben Salah', role: 'sales' } });
  check('invitation créée : adresse normalisée, en attente, ni jeton ni lien dans la réponse', r.status === 201 && r.body.email === 'nadia@test.tn' && r.body.status === 'pending' && !('token' in r.body) && !('tokenHash' in r.body) && !JSON.stringify(r.body).includes('invitation?token'), r.body);
  const inv1 = r.body;
  const token1 = await linkFor('nadia@test.tn', seen);
  check('la personne invitée reçoit un email avec le lien /auth/invitation?token=…', !!token1, smtp.mails.slice(seen).map((m) => m.to));
  const row = (await db.query('SELECT "tokenHash" FROM team_invitations WHERE id = $1', [inv1.id])).rows[0];
  check('seule l’empreinte du jeton est enregistrée en base, jamais le jeton', row && row.tokenHash !== token1 && /^[a-f0-9]{64}$/.test(row.tokenHash), row);

  r = await call('POST', '/team/invitations', { token: O.token, body: { email: 'nadia@test.tn', name: 'Nadia Ben Salah', role: 'sales' } });
  check('deuxième invitation pour la même adresse : 409 INVITATION_PENDING', r.status === 409 && r.body.code === 'INVITATION_PENDING', r.body);
  r = await call('POST', '/team/invitations', { token: O.token, body: { email: 'patron@test.tn', name: 'Moi Même', role: 'sales' } });
  check('adresse qui a déjà un compte : 409 EMAIL_TAKEN', r.status === 409 && r.body.code === 'EMAIL_TAKEN', r.body);
  r = await call('POST', '/team/invitations', { token: O.token, body: { email: 'z@test.tn', name: 'Z<script>', role: 'sales' } });
  check('nom invalide (imprimé dans un email) : 400', r.status === 400, r.body);
  r = await call('POST', '/team/invitations', { token: O.token, body: { email: 'z@test.tn', name: 'Zied', role: 'client' } });
  check('rôle hors équipe : 400', r.status === 400, r.body);
  r = await call('POST', '/team/invitations', { token: O.token, body: { email: 'z@test.tn', name: 'Zied', role: 'sales', extraPermissions: ['team:view'] } });
  check('droit réservé au propriétaire (équipe) : 400', r.status === 400, r.body);

  r = await call('GET', `/auth/invitation?token=${token1}`);
  check('page d’acceptation, sans session : société, adresse, nom et rôle', r.status === 200 && r.body.companyName === 'Société Invitante' && r.body.email === 'nadia@test.tn' && r.body.name === 'Nadia Ben Salah' && r.body.role === 'sales', r.body);
  r = await call('GET', `/auth/invitation?token=${'a'.repeat(64)}`);
  check('lien inconnu : 404 INVITATION_INVALID, sans détail', r.status === 404 && r.body.code === 'INVITATION_INVALID', r.body);

  seen = smtp.mails.length;
  r = await call('POST', `/team/invitations/${inv1.id}/resend`, { token: O.token });
  check('renvoi accepté', r.status === 201 && r.body.resendCount === 1 && r.body.status === 'pending', r.body);
  const token2 = await linkFor('nadia@test.tn', seen);
  r = await call('GET', `/auth/invitation?token=${token1}`);
  check('renvoi : nouveau lien, l’ancien ne fonctionne plus', !!token2 && token2 !== token1 && r.status === 404, r.body);

  r = await call('POST', '/auth/invitation/accept', { body: { token: token2, password: 'motdepasse' } });
  check('mot de passe trop faible : 400, aucun compte créé', r.status === 400 && (await db.query(`SELECT 1 FROM users WHERE email = 'nadia@test.tn'`)).rowCount === 0, r.body);
  r = await call('POST', '/auth/invitation/accept', { body: { token: token2, password: 'Vendeuse#2026x', language: 'fr' } });
  check('acceptation : compte créé dans la société, session ouverte, compte gratuit actif', r.status === 201 && !!r.body.access_token && r.body.user.isTeamMember === true && r.body.user.role === 'sales' && r.body.user.ownerId === O.id && r.body.account?.status === 'ACTIVE' && r.body.account?.free === true && r.body.account?.blocked === false, r.body);
  const nadia = r.body;
  const nadiaRow = (await db.query(`SELECT "emailVerifiedAt", "signupSource", "ownerId" FROM users WHERE email = 'nadia@test.tn'`)).rows[0];
  check('adresse marquée vérifiée (le lien prouve la boîte), origine « invitation »', !!nadiaRow?.emailVerifiedAt && nadiaRow.signupSource === 'invitation' && nadiaRow.ownerId === O.id, nadiaRow);
  r = await call('POST', '/auth/invitation/accept', { body: { token: token2, password: 'Vendeuse#2026x' } });
  check('lien à usage unique : deuxième acceptation refusée (404)', r.status === 404 && r.body.code === 'INVITATION_INVALID', r.body);
  r = await call('POST', '/auth/login', { body: { email: 'nadia@test.tn', password: 'Vendeuse#2026x' } });
  check('le membre se connecte avec le mot de passe qu’il a choisi', (r.status === 200 || r.status === 201) && r.body.user?.isTeamMember === true, r.body);
  r = await call('GET', '/team/invitations', { token: O.token });
  check('liste du propriétaire : invitation acceptée, aucun lien', r.status === 200 && r.body.find((i) => i.id === inv1.id)?.status === 'accepted' && !JSON.stringify(r.body).includes('token'), r.body);
  r = await call('GET', '/team/invitations', { token: nadia.access_token });
  check('un membre ne gère pas les invitations', r.status === 400 || r.status === 403, r.body);

  seen = smtp.mails.length;
  r = await call('POST', '/team/invitations', { token: O.token, body: { email: 'karim@test.tn', name: 'Karim', role: 'viewer' } });
  const inv2 = r.body;
  const token3 = await linkFor('karim@test.tn', seen);

  // La table `team_invitations` est hors RLS (l'acceptation se fait avant toute identification, par jeton) : l'isolation tient
  // au filtre `ownerId` du code. Une AUTRE société ne doit ni voir, ni renvoyer, ni annuler l'invitation d'autrui.
  console.log('— Une autre société ne voit ni ne touche les invitations d\'autrui');
  const X = await signUp({ email: 'etrangere@test.tn', companyName: 'Société Étrangère', sector: 'commerce' });
  check('seconde société inscrite', X.r?.status === 201 || !!X.token, X.r?.body);
  r = await call('GET', '/team/invitations', { token: X.token });
  check('autre société : sa liste ne contient aucune invitation d’autrui', r.status === 200 && Array.isArray(r.body) && r.body.length === 0, r.body);
  const snap = async () => (await db.query('SELECT "tokenHash", "revokedAt", "resendCount" FROM team_invitations WHERE id = $1', [inv2.id])).rows[0];
  const before = await snap();
  r = await call('POST', `/team/invitations/${inv2.id}/resend`, { token: X.token });
  check('autre société : renvoyer l’invitation d’autrui → 404', r.status === 404, r.body);
  r = await call('DELETE', `/team/invitations/${inv2.id}`, { token: X.token });
  check('autre société : annuler l’invitation d’autrui → 404', r.status === 404, r.body);
  const after = await snap();
  check('l’invitation d’autrui est intacte (jeton inchangé, non annulée, aucun renvoi compté)', !!before && !!after && after.tokenHash === before.tokenHash && after.revokedAt === null && after.resendCount === before.resendCount, { before, after });

  r = await call('DELETE', `/team/invitations/${inv2.id}`, { token: O.token });
  check('annulation d’une invitation en attente', r.status === 200 && r.body.status === 'revoked', r.body);
  r = await call('POST', '/auth/invitation/accept', { body: { token: token3, password: 'Lecteur#2026x' } });
  check('lien annulé : 404, aucun compte créé', r.status === 404 && (await db.query(`SELECT 1 FROM users WHERE email = 'karim@test.tn'`)).rowCount === 0, r.body);

  // ═════════════════════════ 2. Équipe illimitée ═════════════════════════
  console.log('— ERP gratuit : équipe illimitée');
  await db.query('UPDATE users SET "userLimit" = 1 WHERE id = $1', [O.id]);
  seen = smtp.mails.length;
  r = await call('POST', '/team/invitations', { token: O.token, body: { email: 'lina@test.tn', name: 'Lina', role: 'viewer' } });
  const token4 = await linkFor('lina@test.tn', seen);
  check('une ancienne limite d’utilisateurs restée en base est ignorée à l’invitation…', r.status === 201, r.body);
  r = await call('POST', '/auth/invitation/accept', { body: { token: token4, password: 'Lecteur#2026x' } });
  check('… et à l’acceptation', r.status === 201 && r.body.user?.isTeamMember === true, r.body);
  r = await call('POST', '/team/members', { token: O.token, body: { email: 'ali@test.tn', name: 'Ali', role: 'viewer', password: 'Lecteur#2026x' } });
  check('… et à la création directe d’un membre', r.status === 201, r.body);
  r = await call('PATCH', `/team/members/${r.body.id}`, { token: O.token, body: { isActive: false } });
  r = await call('PATCH', `/team/members/${r.body.id}`, { token: O.token, body: { isActive: true } });
  check('… et à la réactivation d’un membre', r.status === 200 && r.body.isActive === true, r.body);

  // ═════════════════════════ 3. Sous-actions sensibles ═════════════════════════
  console.log('— Droits des sous-actions sensibles (garde global)');
  r = await call('POST', '/documents/999999/payments', { token: nadia.access_token, body: { amount: 10 } });
  check('commercial : enregistrer un règlement exige documents:pay (403)', r.status === 403 && /documents:pay/.test(String(r.body.message)), r.body);
  r = await call('POST', '/documents/payments/999999/void', { token: nadia.access_token, body: {} });
  check('commercial : annuler un règlement exige documents:void_payment (403)', r.status === 403 && /documents:void_payment/.test(String(r.body.message)), r.body);
  r = await call('POST', '/documents/999999/cancel', { token: nadia.access_token, body: {} });
  check('commercial : annuler un document exige documents:cancel (403)', r.status === 403 && /documents:cancel/.test(String(r.body.message)), r.body);
  r = await call('PATCH', '/invoices/999999/pay', { token: nadia.access_token, body: {} });
  check('commercial : « marquer payée » (ancien module factures) exige documents:pay (403)', r.status === 403 && /documents:pay/.test(String(r.body.message)), r.body);
  r = await call('POST', '/hr/payroll/999999/pay', { token: nadia.access_token, body: {} });
  check('commercial : payer un bulletin exige payroll:pay (403)', r.status === 403 && /payroll:pay/.test(String(r.body.message)), r.body);
  r = await call('POST', '/documents', { token: nadia.access_token, body: {} });
  check('commercial : créer un document reste permis par le garde (le service valide ensuite les données)', r.status !== 403, r);

  r = await call('POST', '/team/members', { token: O.token, body: { email: 'compta@test.tn', name: 'Comptable', role: 'accountant', password: 'Comptable#2026x' } });
  r = await call('POST', '/auth/login', { body: { email: 'compta@test.tn', password: 'Comptable#2026x' } });
  const compta = r.body.access_token;
  r = await call('POST', '/documents/999999/payments', { token: compta, body: { amount: 10 } });
  check('comptable (documents:*) : le garde laisse passer le règlement (pas de 403 de droits)', r.status !== 403, r);
  r = await call('POST', '/hr/payroll/999999/pay', { token: compta, body: {} });
  check('comptable (payroll:*) : le garde laisse passer la paie', r.status !== 403, r);

  r = await call('PATCH', `/team/members/${nadia.user.id}`, { token: O.token, body: { extraPermissions: ['documents:pay'] } });
  check('le propriétaire accorde documents:pay au commercial', r.status === 200 && r.body.extraPermissions.includes('documents:pay'), r.body);
  r = await call('POST', '/documents/999999/payments', { token: nadia.access_token, body: { amount: 10 } });
  check('avec ce droit, le garde laisse passer le règlement', r.status !== 403, r);
  r = await call('PATCH', `/team/members/${nadia.user.id}`, { token: O.token, body: { extraPermissions: ['carrier_portal:view'] } });
  check('l’espace des transporteurs ne s’ouvre à aucun membre : 400', r.status === 400, r.body);
  r = await call('PATCH', `/team/members/${nadia.user.id}`, { token: O.token, body: { extraPermissions: ['documents:fly'] } });
  check('droit inconnu : 400', r.status === 400, r.body);

  await db.end();
  await smtp.close();
  console.log(`\n${passes} ok, ${failures} échec(s)`);
  process.exit(failures ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
