// Tests de bout en bout : Paddle est le SEUL prestataire de paiement en ligne, et l'historique d'avant est intact.
//  a. un serveur dont l'hébergeur porte encore les variables de l'ancien prestataire (FLOUCI_*, ONLINE_PAYMENT_PROVIDER=flouci)
//     paie quand même par Paddle, n'expose aucune route Flouci et n'appelle jamais Flouci ;
//  b. un paiement HISTORIQUE Flouci (validé, en dollars, débité en dinars) sur un compte ACTIF : le compte reste actif
//     jusqu'à son échéance, le paiement reste dans l'historique du client et de l'administrateur, son reçu rend le montant
//     en dinars, les revenus le comptent, et l'administrateur peut encore le rembourser (remboursement local) ;
//  c. une page de paiement Flouci restée ouverte après sa fin de validité est refermée par le balayage ;
//  d. « flouci » n'est plus un moyen de paiement hors ligne, et une ancienne valeur restée dans les réglages ne casse rien.
// run.sh ne définit plus aucune variable de l'ancien prestataire : cette suite démarre donc SON PROPRE serveur (port
// E2E_PORT+50, même base d'essai) avec ces variables, comme un hébergeur configuré avant le retrait. FLOUCI_API_URL y
// pointe vers un serveur « piège » local : la moindre requête qu'il recevrait ferait échouer la suite.
const http = require('http');
const path = require('path');
const crypto = require('crypto');
const { spawn } = require('child_process');
const { Client } = require('pg');
const bcrypt = require('bcrypt');
const { startFakePaddle } = require('./fake-paddle');

const MAIN_PORT = Number(process.env.PORT || 4101);
const PORT = MAIN_PORT + 50;
const TRAP_PORT = MAIN_PORT + 51;
const BASE = `http://127.0.0.1:${PORT}`;
const API_KEY = process.env.PADDLE_E2E_API_KEY;
const SECRET = process.env.PADDLE_E2E_WEBHOOK_SECRET;
// Anciens jetons (faux) : ils ne doivent plus être lus, ni sortir du serveur, ni servir à quoi que ce soit.
const OLD_PUBLIC = 'e2e-ancien-jeton-public';
const OLD_PRIVATE = 'e2e-ancien-jeton-prive';
let passes = 0, failures = 0;
function check(name, cond, extra) {
  if (cond) { passes++; console.log('  ok  ', name); }
  else { failures++; console.log('  FAIL', name, extra !== undefined ? JSON.stringify(extra).slice(0, 700) : ''); }
}
async function call(method, route, opts = {}) {
  const res = await fetch(BASE + route, {
    method,
    headers: { 'Content-Type': 'application/json', ...(opts.token ? { Authorization: `Bearer ${opts.token}` } : {}), ...(opts.headers || {}) },
    body: opts.body !== undefined ? JSON.stringify(opts.body) : undefined,
  });
  const text = await res.text();
  let body; try { body = JSON.parse(text); } catch { body = text; }
  return { status: res.status, body, text };
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const PASSWORD = 'Essai#2026ok';
const same = (a, b) => new Date(a).getTime() === new Date(b).getTime();

/** Serveur « piège » à la place de l'API Flouci : il ne doit recevoir AUCUNE requête. */
function startTrap(port) {
  const hits = [];
  const server = http.createServer((req, res) => {
    hits.push(`${req.method} ${req.url}`);
    res.writeHead(500, { 'Content-Type': 'application/json' });
    res.end('{"result":{"status":500,"message":"trap"}}');
  });
  return new Promise((resolve) => server.listen(port, '127.0.0.1', () => resolve({ hits, close: () => new Promise((r) => server.close(() => r())) })));
}

/** Démarre un second serveur de l'ERP sur la même base, avec les variables d'un hébergeur d'avant le retrait de Flouci. */
function startLegacyServer() {
  const env = {
    ...process.env,
    PORT: String(PORT), API_PUBLIC_URL: BASE, FRONTEND_URL: 'http://localhost:3000',
    // Paddle (bac à sable), dont l'API est le faux Paddle local.
    PADDLE_ENV: 'sandbox', PADDLE_API_KEY: API_KEY, PADDLE_WEBHOOK_SECRET: SECRET, PADDLE_CLIENT_TOKEN: process.env.PADDLE_E2E_CLIENT_TOKEN,
    PADDLE_API_URL: `http://127.0.0.1:${process.env.FAKE_PADDLE_PORT}`,
    // Ce qui traînerait encore sur l'hébergeur : tout cela doit être sans effet.
    ONLINE_PAYMENT_PROVIDER: 'flouci', FLOUCI_PUBLIC_TOKEN: OLD_PUBLIC, FLOUCI_PRIVATE_TOKEN: OLD_PRIVATE, FLOUCI_ENV: 'test', FLOUCI_RATE_USD: '3.1',
    FLOUCI_ACCEPT_CARD: 'true', FLOUCI_API_URL: `http://127.0.0.1:${TRAP_PORT}/api/v2`,
  };
  const child = spawn(process.execPath, ['dist/main.js'], { cwd: path.join(__dirname, '..', '..'), env, stdio: ['ignore', 'pipe', 'pipe'] });
  const server = { child, log: '', stop: () => { try { child.kill(); } catch { /* déjà arrêté */ } } };
  child.stdout.on('data', (d) => { server.log += d.toString('utf8'); });
  child.stderr.on('data', (d) => { server.log += d.toString('utf8'); });
  process.on('exit', server.stop);
  return new Promise((resolve, reject) => {
    const started = Date.now();
    const timer = setInterval(() => {
      if (server.log.includes('Server running')) { clearInterval(timer); resolve(server); }
      else if (child.exitCode !== null) { clearInterval(timer); reject(new Error(`Le second serveur s'est arrêté :\n${server.log.slice(-1500)}`)); }
      else if (Date.now() - started > 90_000) { clearInterval(timer); server.stop(); reject(new Error(`Démarrage trop long du second serveur :\n${server.log.slice(-1500)}`)); }
    }, 250);
  });
}

(async () => {
  const db = new Client({ connectionString: process.env.DATABASE_URL });
  await db.connect();
  const one = async (sql, params) => (await db.query(sql, params)).rows[0];
  const trap = await startTrap(TRAP_PORT);
  const paddle = await startFakePaddle(Number(process.env.FAKE_PADDLE_PORT), { apiKey: API_KEY, webhookSecret: SECRET });
  const server = await startLegacyServer();
  const leak = (body) => { const t = typeof body === 'string' ? body : JSON.stringify(body); return t.includes(OLD_PUBLIC) || t.includes(OLD_PRIVATE) || t.includes(API_KEY) || t.includes(SECRET); };

  const signUp = async (email, companyName) => {
    const r = await call('POST', '/auth/register', { body: { name: 'Sami Trabelsi', companyName, email, phone: '22 535 181', password: PASSWORD, sector: 'commerce', acceptTerms: true } });
    if (r.status !== 201) throw new Error(`inscription ${email} : ${r.status} ${JSON.stringify(r.body)}`);
    return { token: r.body.access_token, id: r.body.user.id, email };
  };
  const owner = (id) => one('SELECT "accountStatus", "statusReason", "planCode", "billingCycle", "subscriptionStart", "subscriptionEnd", "userLimit", "isActive" FROM users WHERE id = $1', [id]);
  const payment = (id) => one('SELECT * FROM subscription_payments WHERE id = $1', [id]);
  const audits = async (action, id) => (await one('SELECT COUNT(*)::int AS n FROM audit_logs WHERE action = $1 AND "userId" = $2', [action, id])).n;
  /** Paiement d'un ancien prestataire, tel qu'il est resté en base (inséré en SQL : plus aucun code ne sait en créer). */
  const historical = async (userId, f) => (await one(
    `INSERT INTO subscription_payments ("userId","planCode","planName","billingCycle","periodMonths","amountHT","vatRate","amountTTC",currency,method,provider,"providerRef",
       "chargedAmount","chargedCurrency",reference,note,status,"declaredBy","validatedAt","validatedBy","periodStart","periodEnd","receiptNumber","checkoutUrl","expiresAt","createdAt")
     VALUES ($1,$2,$3,$4,1,$5,19,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,'client',
       CASE WHEN $16::text IS NULL THEN NULL ELSE now() + $16::interval END, NULL,
       CASE WHEN $16::text IS NULL THEN NULL ELSE now() + $16::interval END, CASE WHEN $17::text IS NULL THEN NULL ELSE now() + $17::interval END,
       CASE WHEN $18::text IS NULL THEN NULL ELSE 'REC-' || to_char(now() + $16::interval, 'YYYY') || '-' || $18::text END,
       $19, CASE WHEN $20::text IS NULL THEN NULL ELSE now() + $20::interval END, now() + COALESCE($16, '-1 hour')::interval)
     RETURNING id`,
    [userId, f.planCode, f.planName, f.cycle || 'monthly', f.ht, f.ttc, f.currency || 'USD', f.method || 'card', f.provider || 'flouci', f.ref || null,
      f.charged ?? null, f.charged != null ? 'TND' : null, f.status === 'validated' ? f.ref || null : null, f.note || null, f.status, f.from || null, f.to || null, f.receipt || null,
      f.checkoutUrl || null, f.expires || null],
  )).id;

  await db.query(`INSERT INTO users (email,password,name,role,modules) VALUES ($1,$2,'Admin','admin','{}')`, ['admin-po@test.tn', await bcrypt.hash('Admin#2026-secret', 10)]);
  let r = await call('POST', '/auth/login', { body: { email: 'admin-po@test.tn', password: 'Admin#2026-secret' } });
  const admin = r.body.access_token;
  let row;

  // ═════ a. Anciennes variables encore présentes : Paddle quand même, aucune route Flouci ═════
  console.log('\n— a. Hébergeur portant encore FLOUCI_* et ONLINE_PAYMENT_PROVIDER=flouci —');
  for (let i = 0; i < 40 && !/Sécurité : \d+ erreur/.test(server.log); i++) await sleep(150);
  check('journal de démarrage : le rapport de sécurité parle de Paddle, pas une ligne ne cite Flouci', /Sécurité \[payments\] Paddle est en bac à sable/.test(server.log) && !/flouci/i.test(server.log), server.log.slice(-600));
  check('journal de démarrage : aucun ancien jeton n’y figure', !leak(server.log));
  const L = await signUp('l@test.tn', 'Société L');
  r = await call('GET', '/billing/subscription', { token: L.token });
  const online = r.body.payment?.online;
  check('page Abonnement : le prestataire est Paddle (mode test), carte bancaire, aucune conversion', r.status === 200 && online?.provider === 'paddle' && online.enabled === true && online.test === true && online.methods.join() === 'card' && online.charge === null, online);
  check('… mêmes clés qu’avant pour le site : enabled, provider, test, methods, charge, paddle', Object.keys(online || {}).sort().join() === 'charge,enabled,methods,paddle,provider,test' && /^test_/.test(online.paddle?.clientToken || '') && online.paddle.environment === 'sandbox', online);
  check('… onlinePayment, manual, methods, instructions, link, checkout et renewal toujours présents', r.body.payment.onlinePayment === true && r.body.payment.manual === false && Array.isArray(r.body.payment.methods) && r.body.payment.instructions === null && r.body.payment.link === null && r.body.checkout === null && r.body.renewal === null, r.body.payment);
  check('… ni ancien jeton, ni clé Paddle, ni le mot « flouci » dans la réponse', !leak(r.text) && !/flouci/i.test(r.text));
  r = await call('GET', '/public/config');
  check('site public : paiement en ligne par carte, « flouci » n’est proposé nulle part', r.status === 200 && r.body.onlinePayment === true && r.body.paymentMethods.join() === 'card' && !/flouci/i.test(r.text), r.body);
  r = await call('GET', '/admin/settings', { token: admin });
  check('administration : Paddle (bac à sable), aucun secret, « flouci » absent des moyens proposés', r.status === 200 && r.body.onlinePayment?.provider === 'paddle' && r.body.onlinePayment.mode === 'sandbox' && r.body.onlinePayment.enabled === true && r.body.onlinePayment.charge === null && !r.body.paymentMethodOptions.includes('flouci') && !leak(r.text) && !/flouci/i.test(r.text), r.body.onlinePayment);
  r = await call('GET', '/admin/online-payment', { token: admin });
  check('liste de contrôle : celle de Paddle, avec l’adresse de notification Paddle', r.status === 200 && r.body.provider === 'paddle' && r.body.mode === 'sandbox' && r.body.live === false && r.body.webhookUrl === `${BASE}/public/payments/paddle/webhook` && ['enabled', 'mode', 'provider', 'webhookUrl', 'siteUrls', 'ready', 'live', 'checks'].every((k) => k in r.body) && !/flouci/i.test(r.text) && !leak(r.text), r.body);
  r = await call('POST', '/admin/online-payment/test', { token: admin, body: { checkout: true } });
  check('test de connexion : c’est Paddle qui est interrogé (clé acceptée), aucun paiement de test n’est ouvert', r.status === 200 && r.body.provider === 'paddle' && r.body.keyAccepted === true && r.body.checkoutAccepted === null && paddle.countCalls('POST', '/transactions') === 0 && !/flouci/i.test(r.text), r.body);
  r = await call('GET', '/admin/security', { token: admin });
  const payCheck = (r.body.checks || []).find((c) => c.key === 'payments');
  check('contrôles de sécurité : le paiement en ligne est celui de Paddle', r.status === 200 && /^Paddle est en bac à sable/.test(payCheck?.message || '') && !/flouci/i.test(r.text), payCheck);

  const ts = Math.floor(Date.now() / 1000);
  const oldSignature = `t=${ts},v1=${crypto.createHmac('sha256', OLD_PRIVATE).update(`${ts}.payment_id=fk001abcdef&success=True`).digest('hex')}`;
  r = await call('GET', '/public/payments/flouci/webhook?payment_id=fk001abcdef&success=True', { headers: { 'X-Flouci-Signature': oldSignature } });
  check('notification Flouci, même signée avec l’ancien jeton privé : la route n’existe plus (404)', r.status === 404, r);
  r = await call('GET', '/public/payments/flouci/webhook?payment_id=fk001abcdef&success=True');
  check('… sans signature : 404 aussi (plus 401)', r.status === 404, r);
  r = await call('POST', '/public/payments/flouci/webhook', { body: { payment_id: 'fk001abcdef', success: true } });
  check('… en POST : 404', r.status === 404, r);
  r = await call('POST', '/public/payments/paddle/webhook', { body: {} });
  check('la route de notification Paddle, elle, existe (401 sans signature)', r.status === 401, r);

  r = await call('POST', '/billing/checkout', { token: L.token, body: { planCode: 'business', billingCycle: 'monthly' } });
  const coL = r.body;
  check('« Payer » : la transaction est ouverte chez Paddle', r.status === 201 && coL.provider === 'paddle' && /^txn_/.test(coL.transactionId || '') && paddle.countCalls('POST', '/transactions') === 1, r);
  row = await payment(coL.id);
  check('… et enregistrée « paddle », en dollars, sans conversion en dinars', row.provider === 'paddle' && row.status === 'initiated' && row.currency === 'USD' && Number(row.amountHT) === 29 && row.chargedCurrency !== 'TND' && !/flouci/i.test(JSON.stringify(row)), row);
  check('Flouci n’a reçu aucune requête', trap.hits.length === 0, trap.hits);

  // ═════ b. Paiement historique Flouci sur un compte actif ═════
  console.log('\n— b. Paiement historique Flouci : compte actif, historique, reçu, revenus, remboursement local —');
  const H = await signUp('h@test.tn', 'Société Historique');
  // Le compte tel qu'il est en production : essai terminé depuis longtemps, deux mois payés par Flouci, échéance dans 20 jours.
  await db.query(`UPDATE users SET "accountStatus" = 'ACTIVE', "statusReason" = NULL, "planCode" = 'business', "billingCycle" = 'monthly', "userLimit" = 10, "expiryEnforced" = true,
                    "trialStartedAt" = now() - interval '60 days', "trialEndsAt" = now() - interval '57 days', "subscriptionStart" = now() - interval '40 days', "subscriptionEnd" = now() + interval '20 days' WHERE id = $1`, [H.id]);
  // Premier mois payé avec l'application Flouci (moyen « flouci »), second par carte : 34,51 $ TTC débités 106,981 TND.
  const p0 = await historical(H.id, { planCode: 'business', planName: 'Business', ht: 29, ttc: 34.51, method: 'flouci', ref: 'fk041a1b2c3d4e5f6a7b8', charged: 106.981, status: 'validated', from: '-40 days', to: '-10 days', receipt: '00041', note: 'Débité par Flouci : 106,981 TND (1 USD = 3,1 TND)' });
  const p1 = await historical(H.id, { planCode: 'business', planName: 'Business', ht: 29, ttc: 34.51, method: 'card', ref: 'fk042b2c3d4e5f6a7b8c9', charged: 106.981, status: 'validated', from: '-10 days', to: '20 days', receipt: '00042', note: 'Débité par Flouci : 106,981 TND (1 USD = 3,1 TND)' });
  await db.query(`UPDATE users SET "subscriptionEnd" = (SELECT "periodEnd" FROM subscription_payments WHERE id = $2) WHERE id = $1`, [H.id, p1]);
  const before = await owner(H.id);
  const rowP1 = await payment(p1);

  r = await call('GET', '/clients', { token: H.token });
  check('le client payé par Flouci garde son accès à l’ERP', r.status === 200, r);
  r = await call('GET', '/billing/subscription', { token: H.token });
  check('abonnement : ACTIF jusqu’à l’échéance payée, formule Business, 10 utilisateurs', r.status === 200 && r.body.account.status === 'ACTIVE' && r.body.account.blocked === false && r.body.account.planCode === 'business' && same(r.body.account.subscriptionEnd, before.subscriptionEnd) && r.body.plan?.code === 'business' && r.body.users.limit === 10, r.body.account);
  check('… aucune page de paiement à reprendre, aucun renouvellement Paddle inventé', r.body.checkout === null && r.body.pendingPayment === null && r.body.renewal === null, [r.body.checkout, r.body.renewal]);
  r = await call('GET', '/billing/payments', { token: H.token });
  check('historique du client : les deux paiements Flouci, validés, avec leurs moyens (« card », « flouci ») et leurs reçus', r.status === 200 && r.body.length === 2 && r.body.every((p) => p.provider === 'flouci' && p.status === 'validated' && /^REC-\d{4}-000\d\d$/.test(p.receiptNumber)) && r.body[0].id === p1 && r.body[0].method === 'card' && r.body[1].method === 'flouci', r.body.map((p) => [p.id, p.provider, p.method, p.status, p.receiptNumber]));
  check('… montant en dollars et montant débité en dinars conservés', r.body.every((p) => p.amountTTC === 34.51 && p.currency === 'USD' && p.chargedAmount === 106.981 && p.chargedCurrency === 'TND'), r.body.map((p) => [p.amountTTC, p.currency, p.chargedAmount, p.chargedCurrency]));
  r = await call('GET', `/billing/payments/${p1}/receipt`, { token: H.token });
  check('reçu : numéro, 29 $ HT + 5,51 $ de TVA = 34,51 $ TTC, période, moyen « card »', r.status === 200 && r.body.receiptNumber === rowP1.receiptNumber && r.body.amountHT === 29 && r.body.vatRate === 19 && r.body.vatAmount === 5.51 && r.body.amountTTC === 34.51 && r.body.currency === 'USD' && r.body.method === 'card' && same(r.body.periodStart, rowP1.periodStart) && same(r.body.periodEnd, rowP1.periodEnd) && r.body.customer.email === 'h@test.tn', r.body);
  check('reçu : le montant réellement débité en dinars (106,981 TND) y figure toujours', r.body.charged?.amount === 106.981 && r.body.charged?.currency === 'TND', r.body.charged);
  r = await call('GET', `/billing/payments/${p0}/receipt`, { token: H.token });
  check('reçu du paiement fait avec l’application : moyen « flouci », dinars débités', r.status === 200 && r.body.method === 'flouci' && r.body.charged?.currency === 'TND' && r.body.charged.amount === 106.981, r.body);
  r = await call('GET', `/billing/payments/${p1}/receipt`, { token: L.token });
  check('une autre société n’y a pas accès (404)', r.status === 404, r);
  r = await call('POST', `/billing/checkout/${p1}/verify`, { token: H.token });
  check('état du paiement historique : « paid », lu dans la base seulement', r.status === 200 && r.body.status === 'paid' && r.body.payment.receiptNumber === rowP1.receiptNumber && r.body.payment.chargedAmount === 106.981 && r.body.payment.chargedCurrency === 'TND' && r.body.account.status === 'ACTIVE', r.body);

  r = await call('GET', '/admin/payments', { token: admin });
  const adminRows = (r.body.items || []).filter((i) => i.userId === H.id);
  check('administrateur : les paiements Flouci figurent dans la liste des paiements, avec le compte', r.status === 200 && adminRows.length === 2 && adminRows.every((i) => i.provider === 'flouci' && i.chargedCurrency === 'TND' && i.account.email === 'h@test.tn'), r.body.items?.map((i) => [i.id, i.provider, i.status]));
  r = await call('GET', `/admin/payments?status=validated&userId=${H.id}`, { token: admin });
  check('… et dans le filtre « validés » de ce compte', r.status === 200 && r.body.total === 2, r.body.total);
  r = await call('GET', `/admin/payments/${p1}/receipt`, { token: admin });
  check('… reçu vu par l’administrateur : dinars débités compris', r.status === 200 && r.body.charged?.amount === 106.981 && r.body.charged.currency === 'TND', r.body.charged);
  r = await call('GET', `/admin/accounts?q=${encodeURIComponent('société historique')}`, { token: admin });
  check('liste des comptes : ACTIF, « payé », 69,02 $ encaissés', r.status === 200 && r.body.total === 1 && r.body.items[0].id === H.id && r.body.items[0].account.status === 'ACTIVE' && r.body.items[0].paymentStatus === 'paid' && r.body.items[0].totalPaid === 69.02, r.body.items?.[0]);
  r = await call('GET', `/admin/accounts/${H.id}`, { token: admin });
  check('fiche du compte : ses deux paiements', r.status === 200 && r.body.payments.length === 2 && r.body.account.status === 'ACTIVE', r.body.payments?.length);

  // Un paiement encore plus ancien (prestataire d'avant : Konnect, en dinars) reste lisible lui aussi.
  const K = await signUp('k@test.tn', 'Société Konnect');
  await db.query(`UPDATE users SET "accountStatus" = 'ACTIVE', "planCode" = 'starter', "billingCycle" = 'monthly', "userLimit" = 3, "expiryEnforced" = true, "trialEndsAt" = now() - interval '6 days',
                    "subscriptionStart" = now() - interval '5 days', "subscriptionEnd" = now() + interval '25 days' WHERE id = $1`, [K.id]);
  const pk = await historical(K.id, { planCode: 'starter', planName: 'Starter', ht: 15, ttc: 17.85, provider: 'konnect', ref: 'kn0001a2b3c4d5e6f7a8b9', status: 'validated', from: '-5 days', to: '25 days', receipt: '00043' });
  r = await call('GET', '/billing/payments', { token: K.token });
  const kReceipt = await call('GET', `/billing/payments/${pk}/receipt`, { token: K.token });
  check('paiement historique « konnect » : dans l’historique, reçu disponible (sans montant débité à part)', r.status === 200 && r.body.length === 1 && r.body[0].provider === 'konnect' && kReceipt.status === 200 && kReceipt.body.amountTTC === 17.85 && kReceipt.body.charged === null, [r.body, kReceipt.body]);
  r = await call('POST', `/billing/checkout/${pk}/verify`, { token: K.token });
  check('… état « paid » lu dans la base, compte actif', r.body.status === 'paid' && r.body.account.status === 'ACTIVE', r.body);

  r = await call('GET', '/admin/overview', { token: admin });
  // (4 comptes : L en essai, H et K payés par d'anciens prestataires, et le compte de test créé par seed.js, actif sans paiement.)
  check('tableau de bord : 2 clients payants (historiques), revenu récurrent 29 + 15 = 44 $', r.status === 200 && r.body.customers.total === 4 && r.body.customers.active === 3 && r.body.customers.trial === 1 && r.body.customers.paying === 2 && r.body.mrr === 44, { customers: r.body.customers, mrr: r.body.mrr });
  check('… revenus des 30 derniers jours : 44 $ HT, 52,36 $ TTC (le paiement d’il y a 40 jours n’y est pas)', r.body.revenue.ht === 44 && r.body.revenue.ttc === 52.36 && r.body.revenueByMonth.reduce((n, m) => n + m.payments, 0) === 2, r.body.revenue);
  r = await call('GET', `/admin/overview?from=${new Date(Date.now() - 60 * 86400000).toISOString()}`, { token: admin });
  check('… sur 60 jours : les trois paiements historiques comptent (73 $ HT, 86,87 $ TTC)', r.status === 200 && r.body.revenue.ht === 73 && r.body.revenue.ttc === 86.87, r.body.revenue);

  r = await call('POST', `/admin/payments/${p1}/recheck`, { token: admin });
  check('relire un paiement Flouci : refusé (409), message clair — ce prestataire n’est plus actif', r.status === 409 && /ancien prestataire \(flouci\)/.test(String(r.body.message)) && /n’est plus actif/.test(String(r.body.message)), r);
  r = await call('POST', `/admin/payments/${pk}/recheck`, { token: admin });
  check('… de même pour « konnect » (409)', r.status === 409 && /n’est plus actif/.test(String(r.body.message)), r);
  r = await call('POST', '/admin/payments/999999/recheck', { token: admin });
  check('… paiement inconnu : 404', r.status === 404, r);
  r = await call('POST', '/admin/maintenance/sweep', { token: admin });
  const afterSweep = await owner(H.id);
  check('balayage : le compte reste ACTIF, même échéance, même formule ; ses paiements ne bougent pas', r.status === 200 && r.body.expired === 0 && afterSweep.accountStatus === 'ACTIVE' && afterSweep.planCode === 'business' && same(afterSweep.subscriptionEnd, before.subscriptionEnd) && same(afterSweep.subscriptionStart, before.subscriptionStart) && (await payment(p0)).status === 'validated' && (await payment(p1)).status === 'validated', { r: r.body, afterSweep });
  check('rien de tout cela n’a interrogé Flouci, ni demandé quoi que ce soit à Paddle pour ces paiements', trap.hits.length === 0 && paddle.countCalls('POST', '/adjustments') === 0 && paddle.countCalls('POST', '/transactions') === 1, trap.hits);

  r = await call('POST', `/admin/payments/${p1}/refund`, { token: H.token, body: {} });
  check('remboursement : réservé à l’administrateur (403)', r.status === 403, r);
  r = await call('POST', `/admin/payments/${p0}/refund`, { token: admin, body: { reason: 'Erreur' } });
  check('remboursement local : le plus ancien ne se rembourse pas avant le plus récent (409)', r.status === 409 && /plus récent/.test(String(r.body.message)), r);
  r = await call('POST', `/admin/payments/${p1}/refund`, { token: admin, body: { reason: 'Remboursé depuis l’ancien tableau de bord' } });
  check('remboursement local du paiement Flouci : « refunded » tout de suite, sans passer par Paddle', r.status === 200 && r.body.payment?.status === 'refunded' && r.body.payment.provider === 'flouci' && r.body.payment.rejectReason === 'Remboursé depuis l’ancien tableau de bord' && paddle.countCalls('POST', '/adjustments') === 0 && trap.hits.length === 0, r.body);
  row = await payment(p1);
  check('… la ligne garde son numéro de reçu, ses montants et son prestataire', row.status === 'refunded' && row.receiptNumber === rowP1.receiptNumber && Number(row.chargedAmount) === 106.981 && row.chargedCurrency === 'TND' && row.provider === 'flouci' && row.providerRef === rowP1.providerRef, row);
  const afterRefund = await owner(H.id);
  check('… la période remboursée est retirée : l’abonnement revient à la fin de la période précédente (échue)', same(afterRefund.subscriptionEnd, rowP1.periodStart) && afterRefund.accountStatus === 'EXPIRED' && afterRefund.statusReason === 'SUBSCRIPTION_EXPIRED' && afterRefund.isActive === true && r.body.account.status === 'EXPIRED', afterRefund);
  check('… remboursement tracé dans le journal', (await audits('payment_refunded', H.id)) === 1);
  r = await call('GET', '/billing/payments', { token: H.token });
  check('historique du client : le remboursement y figure, le premier paiement reste validé', r.body.find((p) => p.id === p1)?.status === 'refunded' && r.body.find((p) => p.id === p0)?.status === 'validated', r.body.map((p) => [p.id, p.status]));
  r = await call('GET', `/billing/payments/${p0}/receipt`, { token: H.token });
  check('le reçu du paiement non remboursé reste disponible', r.status === 200 && r.body.charged?.currency === 'TND', r);

  // ═════ c. Page de paiement Flouci restée ouverte ═════
  console.log('\n— c. Pages de paiement Flouci restées ouvertes : refermées par le balayage —');
  const f1 = await historical(L.id, { planCode: 'starter', planName: 'Starter', ht: 15, ttc: 17.85, ref: 'fk050c3d4e5f6a7b8c9d0', charged: 55.335, status: 'initiated', checkoutUrl: 'https://flouci.example.test/pay/fk050c3d4e5f6a7b8c9d0', expires: '-2 hours' });
  const f2 = await historical(L.id, { planCode: 'starter', planName: 'Starter', ht: 15, ttc: 17.85, ref: 'fk051d4e5f6a7b8c9d0e1', charged: 55.335, status: 'initiated', checkoutUrl: 'https://flouci.example.test/pay/fk051d4e5f6a7b8c9d0e1', expires: '20 minutes' });
  r = await call('GET', '/billing/subscription', { token: L.token });
  check('la page Abonnement ne propose jamais de reprendre une page Flouci : seul le paiement Paddle ouvert est rendu', r.status === 200 && r.body.checkout?.id === coL.id && r.body.checkout.provider === 'paddle' && r.body.checkout.transactionId === coL.transactionId && f2 > coL.id && !/flouci/i.test(JSON.stringify(r.body.checkout)), r.body.checkout);
  r = await call('GET', '/billing/payments', { token: L.token });
  check('ces pages jamais payées ne sont pas dans l’historique du client', r.status === 200 && r.body.length === 0, r.body);
  r = await call('POST', `/billing/checkout/${f1}/verify`, { token: L.token });
  const v2 = await call('POST', `/billing/checkout/${f2}/verify`, { token: L.token });
  check('leur état est lu dans la base : « expired » (plus rien ne peut les confirmer), rien n’est activé', r.status === 200 && r.body.status === 'expired' && v2.body.status === 'expired' && v2.body.account.status === 'TRIAL' && trap.hits.length === 0, [r.body, v2.body]);
  r = await call('POST', `/billing/checkout/${f1}/verify`, { token: H.token });
  check('… « unknown » pour une autre société', r.body.status === 'unknown' && r.body.payment === null, r.body);
  r = await call('POST', `/admin/payments/${f1}/recheck`, { token: admin });
  check('… et l’administrateur ne peut pas les relire (409)', r.status === 409, r);
  r = await call('POST', '/admin/maintenance/sweep', { token: admin });
  row = await payment(f1);
  check('balayage : la page échue est refermée (« expired », adresse de paiement effacée)', r.status === 200 && r.body.checkouts?.closed === 1 && row.status === 'expired' && row.checkoutUrl === null && row.provider === 'flouci', { r: r.body, row });
  check('… celle dont la validité court encore et le paiement Paddle ouvert restent « initiated »', (await payment(f2)).status === 'initiated' && (await payment(coL.id)).status === 'initiated');
  row = await owner(L.id);
  check('… le compte n’a pas bougé (toujours en essai), l’historique Flouci validé non plus', row.accountStatus === 'TRIAL' && row.subscriptionEnd === null && row.planCode === null && (await payment(p0)).status === 'validated' && (await payment(pk)).status === 'validated', row);
  r = await call('POST', '/admin/maintenance/sweep', { token: admin });
  check('second balayage : plus rien à refermer', r.status === 200 && r.body.checkouts?.closed === 0, r.body);
  await db.query(`UPDATE subscription_payments SET "expiresAt" = now() - interval '1 minute' WHERE id = $1`, [f2]);
  r = await call('POST', '/admin/maintenance/sweep', { token: admin });
  row = await payment(f2);
  check('une fois sa validité passée, la dernière page Flouci est refermée à son tour', r.body.checkouts?.closed === 1 && row.status === 'expired' && row.checkoutUrl === null, { r: r.body, row });
  check('le balayage n’a jamais interrogé Flouci', trap.hits.length === 0, trap.hits);

  // ═════ d. « flouci » comme moyen hors ligne ═════
  console.log('\n— d. Moyen de paiement hors ligne « flouci » : refusé, et sans effet s’il traîne dans les réglages —');
  // Réglages tels qu'ils étaient enregistrés avant le retrait (écrits en SQL : aucune migration ne les a nettoyés).
  await db.query(`UPDATE platform_settings SET "paymentMethods" = $1 WHERE id = 1`, [JSON.stringify(['bank_transfer', 'd17', 'flouci', 'cheque', 'cash'])]);
  r = await call('GET', '/admin/settings', { token: admin });
  check('GET /admin/settings avec « flouci » encore en base : 200, la valeur est simplement ignorée', r.status === 200 && r.body.paymentMethods.join() === 'bank_transfer,d17,cheque,cash' && !r.body.paymentMethodOptions.includes('flouci'), r.body.paymentMethods);
  r = await call('PUT', '/admin/settings', { token: admin, body: { manualPayments: true, paymentInstructions: 'Virement : RIB 08 006 0123456789012 34' } });
  check('PUT /admin/settings (autre réglage) : 200, liste renvoyée sans « flouci »', r.status === 200 && r.body.manualPayments === true && r.body.paymentMethods.join() === 'bank_transfer,d17,cheque,cash', r);
  row = await one('SELECT "paymentMethods" FROM platform_settings WHERE id = 1');
  check('… sans réécriture cachée : la ligne en base n’a pas été touchée', row.paymentMethods.join() === 'bank_transfer,d17,flouci,cheque,cash', row);
  r = await call('GET', '/billing/subscription', { token: L.token });
  check('le client voit les moyens hors ligne, sans « flouci »', r.status === 200 && r.body.payment.manual === true && r.body.payment.methods.join() === 'bank_transfer,d17,cheque,cash', r.body.payment);
  r = await call('GET', '/public/config');
  check('le site public non plus', r.status === 200 && r.body.paymentMethods.join() === 'card,bank_transfer,d17,cheque,cash', r.body.paymentMethods);
  r = await call('POST', '/billing/payments', { token: L.token, body: { planCode: 'starter', billingCycle: 'monthly', method: 'flouci', reference: 'FLOUCI-778899' } });
  check('déclarer un paiement hors ligne « flouci » : refusé (400), bien que la valeur soit encore en base', r.status === 400 && (await one('SELECT COUNT(*)::int AS n FROM subscription_payments WHERE "userId" = $1 AND provider = $2', [L.id, 'manual'])).n === 0, r);
  r = await call('POST', '/admin/payments', { token: admin, body: { userId: L.id, planCode: 'starter', billingCycle: 'monthly', method: 'flouci' } });
  check('… l’administrateur ne peut pas en saisir un non plus (400)', r.status === 400, r);
  r = await call('POST', '/billing/payments', { token: L.token, body: { planCode: 'starter', billingCycle: 'monthly', method: 'd17', reference: 'D17-112233' } });
  check('les autres moyens hors ligne fonctionnent toujours (D17 : déclaré, en attente)', r.status === 201 && r.body.status === 'pending' && r.body.method === 'd17' && r.body.provider === 'manual', r);
  await call('DELETE', `/billing/payments/${r.body.id}`, { token: L.token });
  r = await call('PUT', '/admin/settings', { token: admin, body: { paymentMethods: ['bank_transfer', 'flouci', 'cash'] } });
  check('PUT /admin/settings avec « flouci » dans la liste : accepté (pas de 400), « flouci » ignoré', r.status === 200 && r.body.paymentMethods.join() === 'bank_transfer,cash', r);
  row = await one('SELECT "paymentMethods" FROM platform_settings WHERE id = 1');
  check('… et la liste enregistrée ne le contient plus', row.paymentMethods.join() === 'bank_transfer,cash', row);
  r = await call('PUT', '/admin/settings', { token: admin, body: { paymentMethods: ['bank_transfer', 'inconnu'] } });
  check('un moyen vraiment inconnu reste refusé (400)', r.status === 400, r);

  check('du début à la fin : Flouci n’a reçu AUCUNE requête', trap.hits.length === 0, trap.hits);
  check('aucune ligne des journaux du serveur ne cite Flouci ni un ancien jeton', !/flouci\.com|FLOUCI_/.test(server.log) && !leak(server.log), server.log.slice(-400));

  server.stop();
  await paddle.close();
  await trap.close();
  await db.end();
  console.log(`\n${passes} ok, ${failures} échec(s)`);
  process.exit(failures ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
