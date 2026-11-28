// Tests de bout en bout du paiement international par Paddle Billing (faux Paddle, voir fake-paddle.js) :
//  1. ouverture du paiement : prix calculé par le serveur, aucun secret remis au navigateur, rien d'activé ;
//  2. notifications : signature obligatoire (absente, fausse, trop ancienne, corps modifié → refusées), activation UNIQUEMENT
//     par « transaction.completed », traitement unique (même événement renvoyé, envois simultanés, autre événement pour la même transaction) ;
//  3. cycle de vie : abonnement créé, renouvellement automatique, prélèvement refusé, notification en retard, résiliation
//     par le client (accès conservé jusqu'à l'échéance), reprise, suspension par l'administrateur (pause), remboursement
//     confirmé par notification, notification non livrée puis redemandée ;
//  4. fraude : prix changé dans la fenêtre de paiement, prix inconnu, transaction étrangère ;
//  5. Flouci toujours en place à côté de Paddle.
// Lancé par run.sh sur une base neuve créée par les migrations, avec ONLINE_PAYMENT_PROVIDER=paddle et PADDLE_API_URL
// pointant vers le faux Paddle : aucun vrai paiement, aucun accès à Internet.
const { Client } = require('pg');
const bcrypt = require('bcrypt');
const { startFakeSmtp } = require('./fakes');
const { startFakePaddle } = require('./fake-paddle');

const BASE = process.env.BASE || 'http://127.0.0.1:4101';
const API_KEY = process.env.PADDLE_E2E_API_KEY;
const SECRET = process.env.PADDLE_E2E_WEBHOOK_SECRET;
const WEBHOOK = `${BASE}/public/payments/paddle/webhook`;
let passes = 0, failures = 0;
function check(name, cond, extra) {
  if (cond) { passes++; console.log('  ok  ', name); }
  else { failures++; console.log('  FAIL', name, extra !== undefined ? JSON.stringify(extra).slice(0, 700) : ''); }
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
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const PASSWORD = 'Essai#2026ok';
const days = (a, b) => (new Date(b).getTime() - new Date(a).getTime()) / 86400000;

(async () => {
  const db = new Client({ connectionString: process.env.DATABASE_URL });
  await db.connect();
  const one = async (sql, params) => (await db.query(sql, params)).rows[0];
  const smtp = await startFakeSmtp(Number(process.env.FAKE_SMTP_PORT));
  const paddle = await startFakePaddle(Number(process.env.FAKE_PADDLE_PORT), { apiKey: API_KEY, webhookSecret: SECRET });
  paddle.state.webhookUrl = WEBHOOK;

  const signUp = async (email, companyName) => {
    const seen = smtp.mails.length;
    const r = await call('POST', '/auth/register', { body: { name: 'Sami Trabelsi', companyName, email, phone: '22 535 181', password: PASSWORD, sector: 'commerce', acceptTerms: true } });
    if (r.status !== 201) throw new Error(`inscription ${email} : ${r.status} ${JSON.stringify(r.body)}`);
    const user = { token: r.body.access_token, id: r.body.user.id, email, account: r.body.account };
    if (r.body.verification?.required) await call('POST', '/auth/verify-email-code', { token: user.token, body: { code: await smtp.codeFor(email, seen) } });
    return user;
  };
  const owner = (id) => one('SELECT "accountStatus", "planCode", "billingCycle", "subscriptionEnd", "trialEndsAt", "userLimit", "paddleCustomerId" FROM users WHERE id = $1', [id]);
  const payments = async (id) => (await db.query('SELECT * FROM subscription_payments WHERE "userId" = $1 ORDER BY id', [id])).rows;
  const audits = async (action, id) => (await one('SELECT COUNT(*)::int AS n FROM audit_logs WHERE action = $1 AND "userId" = $2', [action, id])).n;
  const mailTo = async (to, needle, timeoutMs = 6000) => {
    const deadline = Date.now() + timeoutMs;
    while (Date.now() < deadline) {
      const m = smtp.mails.find((x) => x.to.includes(to) && x.text.includes(needle));
      if (m) return m;
      await sleep(80);
    }
    return null;
  };
  const checkout = (user, planCode, billingCycle, extra = {}) => call('POST', '/billing/checkout', { token: user.token, body: { planCode, billingCycle, ...extra } });
  const send = (type, data, opts) => paddle.deliver(WEBHOOK, paddle.event(type, data, opts));

  await db.query(`INSERT INTO users (email,password,name,role,modules) VALUES ($1,$2,'Admin','admin','{}')`, ['admin@test.tn', await bcrypt.hash('Admin#2026-secret', 10)]);
  let r = await call('POST', '/auth/login', { body: { email: 'admin@test.tn', password: 'Admin#2026-secret' } });
  const admin = r.body.access_token;

  // ═════ 1. Configuration : Paddle est le prestataire, aucun secret ne sort ═════
  console.log('\n— Configuration —');
  const A = await signUp('a@test.tn', 'Société A');
  r = await call('GET', '/billing/subscription', { token: A.token });
  const online = r.body.payment?.online;
  check('la page Abonnement annonce Paddle, en mode test', r.status === 200 && online?.provider === 'paddle' && online.enabled === true && online.test === true, online);
  check('jeton côté client du bac à sable remis au navigateur', /^test_/.test(online?.paddle?.clientToken || '') && online.paddle.environment === 'sandbox', online?.paddle);
  const leak = (body) => JSON.stringify(body).includes(API_KEY) || JSON.stringify(body).includes(SECRET);
  check('ni la clé d’API ni la clé de notification dans la réponse', !leak(r.body));
  r = await call('GET', '/admin/settings', { token: admin });
  check('administration : Paddle actif, aucun secret dans la réponse', r.body.onlinePayment?.provider === 'paddle' && !leak(r.body), r.body.onlinePayment);
  r = await call('GET', '/admin/online-payment', { token: admin });
  // (Dans ce test l'API et le site sont en http local : ce sont les deux seuls points bloquants attendus.)
  const blocking = (r.body.checks || []).filter((c) => !c.ok && c.level === 'error').map((c) => c.key).sort().join(',');
  check('liste de contrôle Paddle : identifiants, devise et formules en ordre, jamais « live »', r.status === 200 && r.body.provider === 'paddle' && r.body.enabled === true && blocking === 'apiUrl,siteUrl' && r.body.live === false && r.body.webhookUrl === WEBHOOK && !leak(r.body), r.body);
  r = await call('POST', '/admin/online-payment/test', { token: admin, body: {} });
  check('test de connexion : clé acceptée par le (faux) Paddle', r.status === 200 && r.body.keyAccepted === true && !leak(r.body), r.body);
  r = await call('GET', '/public/payments/flouci/webhook?payment_id=abcdef123&success=True');
  check('la route de notification Flouci existe toujours (401 sans signature, pas 404)', r.status === 401, r);

  // ═════ 2. Ouverture du paiement ═════
  console.log('\n— Ouverture du paiement —');
  r = await checkout(A, 'business', 'monthly', { amount: 1, price: 0.01, priceId: 'pri_pirate', currency: 'TND' });
  const co = r.body;
  check('paiement ouvert : identifiant de transaction renvoyé', r.status === 201 && co.provider === 'paddle' && /^txn_/.test(co.transactionId || '') && co.resumed === false, r);
  const priceCall = paddle.lastCall('POST', '/prices');
  check('prix créé chez Paddle à partir de la formule du serveur (29 USD hors taxes, mensuel) — pas de la requête', priceCall?.body?.unit_price?.amount === '2900' && priceCall.body.unit_price.currency_code === 'USD' && priceCall.body.billing_cycle.interval === 'month' && priceCall.body.tax_mode === 'external' && priceCall.body.quantity.maximum === 1, priceCall?.body);
  const txnCall = paddle.lastCall('POST', '/transactions');
  check('transaction créée par le serveur pour ce prix et ce client', txnCall?.body?.items?.length === 1 && txnCall.body.items[0].quantity === 1 && /^ctm_/.test(txnCall.body.customer_id) && txnCall.body.custom_data.inovexa_owner === String(A.id), txnCall?.body);
  check('client Paddle créé avec l’adresse du compte', paddle.state.customers.some((c) => c.email === 'a@test.tn') && (await owner(A.id)).paddleCustomerId === txnCall.body.customer_id);
  let row = await owner(A.id);
  check('rien n’est activé à l’ouverture du paiement', row.accountStatus === 'TRIAL' && row.subscriptionEnd === null && row.planCode === null, row);
  r = await checkout(A, 'business', 'monthly');
  check('même formule redemandée : la même transaction est reprise', r.status === 201 && r.body.resumed === true && r.body.transactionId === co.transactionId && paddle.countCalls('POST', '/transactions') === 1, r.body);
  r = await call('POST', `/billing/checkout/${co.id}/verify`, { token: A.token });
  check('retour du navigateur avant la notification : « pending », toujours en essai', r.status === 200 && r.body.status === 'pending' && r.body.account.status === 'TRIAL', r.body);
  const B = await signUp('b@test.tn', 'Société B');
  r = await call('POST', `/billing/checkout/${co.id}/verify`, { token: B.token });
  check('une autre société ne voit pas ce paiement', r.body.status === 'unknown' && r.body.payment === null, r.body);
  r = await checkout(A, 'inconnue', 'monthly');
  check('formule inconnue refusée', r.status === 400, r);

  // ═════ 3. Notifications : signature ═════
  console.log('\n— Signature des notifications —');
  const SUB_A = paddle.rid('sub');
  const paid = paddle.transactionData(co.transactionId, { subscriptionId: SUB_A, tax: 551 });
  const evtPaid = paddle.event('transaction.completed', paid);
  const rawPaid = JSON.stringify(evtPaid);
  r = await paddle.deliver(WEBHOOK, evtPaid, { signature: null });
  check('notification sans signature refusée (401)', r.status === 401, r);
  r = await paddle.deliver(WEBHOOK, evtPaid, { signature: paddle.sign(rawPaid, { secret: 'pdl_ntfset_autre_cle' }) });
  check('signature faite avec une autre clé refusée', r.status === 401, r);
  r = await paddle.deliver(WEBHOOK, evtPaid, { signature: paddle.sign(rawPaid, { ts: Math.floor(Date.now() / 1000) - 3600 }) });
  check('signature trop ancienne refusée (rejeu)', r.status === 401, r);
  r = await paddle.deliver(WEBHOOK, evtPaid, { signature: paddle.sign(rawPaid), raw: rawPaid.replace('"2900"', '"1"') });
  check('corps modifié après signature refusé', r.status === 401, r);
  r = await paddle.deliver(WEBHOOK, evtPaid, { signature: 'ts=abc;h1=zzz' });
  check('en-tête de signature illisible refusé', r.status === 401, r);
  row = await owner(A.id);
  check('après ces fausses notifications : toujours en essai, rien enregistré', row.accountStatus === 'TRIAL' && (await one('SELECT COUNT(*)::int AS n FROM payment_webhook_events')).n === 0, row);

  // ═════ 4. Activation par « transaction.completed » ═════
  console.log('\n— Activation —');
  const trialEnd = row.trialEndsAt;
  r = await paddle.deliver(WEBHOOK, evtPaid);
  check('notification signée acceptée (200)', r.status === 200 && r.body.received === true, r);
  row = await owner(A.id);
  check('compte actif, formule Business mensuelle, 10 utilisateurs', row.accountStatus === 'ACTIVE' && row.planCode === 'business' && row.billingCycle === 'monthly' && row.userLimit === 10, row);
  check('payé pendant l’essai : la période d’un mois commence à la fin de l’essai', Math.abs(days(trialEnd, row.subscriptionEnd) - 30.5) < 1.6, { trialEnd, end: row.subscriptionEnd });
  let pays = await payments(A.id);
  check('paiement validé avec les montants de Paddle (29 HT + 5,51 de taxe = 34,51)', pays.length === 1 && pays[0].status === 'validated' && Number(pays[0].amountHT) === 29 && Number(pays[0].amountTTC) === 34.51 && Number(pays[0].vatRate) === 19 && pays[0].currency === 'USD', pays[0]);
  check('reçu numéroté, abonnement Paddle noté sur le paiement', /^REC-\d{4}-\d{5}$/.test(pays[0].receiptNumber || '') && pays[0].providerSubscriptionRef === SUB_A && pays[0].provider === 'paddle', pays[0]);
  check('reçu envoyé par email', !!(await mailTo('a@test.tn', pays[0].receiptNumber)));
  r = await call('POST', `/billing/checkout/${co.id}/verify`, { token: A.token });
  check('retour du navigateur après la notification : « paid »', r.body.status === 'paid' && r.body.payment.receiptNumber === pays[0].receiptNumber && r.body.account.status === 'ACTIVE', r.body);
  const endAfterFirst = row.subscriptionEnd;

  console.log('\n— Traitement unique —');
  r = await paddle.deliver(WEBHOOK, evtPaid);
  check('même notification renvoyée : acceptée comme doublon', r.status === 200 && r.body.duplicate === true, r);
  r = await send('transaction.completed', paid);
  check('autre événement pour la même transaction : ignoré', r.status === 200 && /déjà traité/.test(r.body.outcome || ''), r);
  row = await owner(A.id);
  pays = await payments(A.id);
  check('aucune prolongation ni second reçu', String(row.subscriptionEnd) === String(endAfterFirst) && pays.length === 1 && (await audits('payment_received', A.id)) === 1, { end: row.subscriptionEnd, n: pays.length });

  // ═════ 5. Abonnement, renouvellement, échec ═════
  console.log('\n— Abonnement et renouvellement —');
  const priceA = paddle.state.prices[0].id;
  const custA = (await owner(A.id)).paddleCustomerId;
  r = await send('subscription.created', paddle.subscriptionData(SUB_A, { customer_id: custA, transaction_id: co.transactionId, price_id: priceA }));
  check('abonnement créé : copie locale tenue', r.status === 200 && /abonnement active/.test(r.body.outcome || ''), r);
  r = await call('GET', '/billing/subscription', { token: A.token });
  check('la page Abonnement montre le renouvellement automatique', r.body.renewal?.live === true && r.body.renewal.status === 'active' && !!r.body.renewal.nextBilledAt && r.body.renewal.portal === true, r.body.renewal);
  r = await checkout(A, 'enterprise', 'monthly');
  check('second paiement refusé tant que l’abonnement se renouvelle seul (409)', r.status === 409 && r.body.code === 'SUBSCRIPTION_ACTIVE', r);

  const renewal = paddle.transactionData(paddle.rid('txn'), { origin: 'subscription_recurring', subscriptionId: SUB_A, customerId: custA, priceId: priceA, tax: 551 });
  const evtRenewal = paddle.event('transaction.completed', renewal);
  const burst = await Promise.all([1, 2, 3, 4, 5].map(() => paddle.deliver(WEBHOOK, evtRenewal)));
  check('renouvellement envoyé cinq fois en même temps : toujours 200', burst.every((x) => x.status === 200), burst.map((x) => x.status));
  row = await owner(A.id);
  pays = await payments(A.id);
  check('une seule nouvelle période d’un mois, ajoutée à la suite', pays.length === 2 && pays[1].status === 'validated' && Math.abs(days(endAfterFirst, row.subscriptionEnd) - 30.5) < 1.6, { n: pays.length, end: row.subscriptionEnd });
  check('second reçu, numéros qui se suivent', pays[1].receiptNumber && pays[1].receiptNumber !== pays[0].receiptNumber && (await audits('payment_received', A.id)) === 2, pays.map((p) => p.receiptNumber));
  const endAfterRenewal = row.subscriptionEnd;

  r = await send('transaction.payment_failed', { ...paddle.transactionData(paddle.rid('txn'), { origin: 'subscription_recurring', subscriptionId: SUB_A, customerId: custA, priceId: priceA }), status: 'past_due' });
  check('prélèvement refusé : noté', r.status === 200 && /échec du renouvellement/.test(r.body.outcome || ''), r);
  row = await owner(A.id);
  check('accès inchangé après un prélèvement refusé', row.accountStatus === 'ACTIVE' && String(row.subscriptionEnd) === String(endAfterRenewal) && (await audits('payment_failed', A.id)) === 1, row);
  check('le client est prévenu par email', !!(await mailTo('a@test.tn', 'renouvellement')));

  r = await send('subscription.past_due', paddle.subscriptionData(SUB_A, { status: 'past_due' }));
  r = await send('subscription.updated', paddle.subscriptionData(SUB_A, { status: 'active' }), { occurredAt: new Date(Date.now() - 3600_000).toISOString() });
  check('notification plus ancienne que l’état connu : ignorée', r.status === 200 && /plus ancienne/.test(r.body.outcome || ''), r);
  check('l’état reste celui de la notification la plus récente', (await one('SELECT status FROM paddle_subscriptions WHERE "subscriptionId" = $1', [SUB_A])).status === 'past_due');
  await send('subscription.updated', paddle.subscriptionData(SUB_A, { status: 'active' }));

  // ═════ 6. Résiliation, reprise, espace client ═════
  console.log('\n— Résiliation par le client —');
  r = await call('POST', '/billing/cancel', { token: A.token, body: { password: 'mauvais' } });
  check('résiliation refusée sans le bon mot de passe', r.status === 403, r);
  r = await call('POST', '/billing/cancel', { token: A.token, body: { password: PASSWORD, reason: 'test' } });
  const cancelCall = paddle.lastCall('POST', `/subscriptions/${SUB_A}/cancel`);
  check('résiliation : Paddle reçoit l’arrêt à la fin de la période', r.status === 200 && r.body.renewalStopped === true && cancelCall?.body?.effective_from === 'next_billing_period', r.body);
  row = await owner(A.id);
  check('accès conservé jusqu’à l’échéance (le compte n’est pas fermé)', row.accountStatus === 'ACTIVE' && String(row.subscriptionEnd) === String(endAfterRenewal), row);
  r = await call('GET', '/billing/subscription', { token: A.token });
  check('résiliation programmée affichée', r.body.renewal?.scheduledAction === 'cancel' && !!r.body.renewal.scheduledAt && r.body.account.blocked === false, r.body.renewal);
  check('email de confirmation de l’arrêt du renouvellement', !!(await mailTo('a@test.tn', 'renouvellement automatique')));
  r = await call('POST', '/billing/renewal/resume', { token: A.token });
  check('le client revient sur sa résiliation', r.status === 200 && r.body.resumed === true && paddle.lastCall('PATCH', `/subscriptions/${SUB_A}`)?.body?.scheduled_change === null, r);
  r = await call('POST', '/billing/portal', { token: A.token });
  check('lien vers l’espace client Paddle', r.status === 200 && /^https:\/\/sandbox-customer-portal\.paddle\.com\//.test(r.body.url || ''), r);
  r = await call('POST', '/billing/portal', { token: B.token });
  check('pas d’espace client sans abonnement Paddle (404)', r.status === 404, r);

  // ═════ 7. Suspension par l'administrateur ═════
  console.log('\n— Suspension par l’administrateur —');
  r = await call('POST', `/admin/accounts/${A.id}/suspend`, { token: admin, body: { reason: 'contrôle' } });
  check('suspension : les prélèvements Paddle sont mis en pause', r.status === 200 && r.body.status === 'SUSPENDED' && !r.body.warning && paddle.lastCall('POST', `/subscriptions/${SUB_A}/pause`)?.body?.effective_from === 'next_billing_period', r.body);
  r = await call('POST', `/admin/accounts/${A.id}/reactivate`, { token: admin });
  check('réactivation : la pause programmée est retirée', r.status === 200 && r.body.status === 'ACTIVE' && (await one('SELECT "scheduledAction" FROM paddle_subscriptions WHERE "subscriptionId" = $1', [SUB_A])).scheduledAction === null, r.body);

  // ═════ 8. Remboursement ═════
  console.log('\n— Remboursement —');
  r = await call('POST', `/admin/payments/${pays[1].id}/refund`, { token: admin, body: { reason: 'Geste commercial' } });
  const adj = paddle.state.adjustments[0];
  check('remboursement demandé à Paddle (intégral, pour cette transaction)', r.status === 200 && r.body.requested === true && adj?.type === 'full' && adj.transaction_id === pays[1].providerRef, r.body);
  row = await owner(A.id);
  check('rien ne change tant que Paddle n’a pas confirmé', (await payments(A.id))[1].status === 'validated' && String(row.subscriptionEnd) === String(endAfterRenewal));
  r = await send('adjustment.created', { ...adj, totals: { total: '3451', currency_code: 'USD' } });
  check('remboursement en attente d’approbation : sans effet', r.status === 200 && (await payments(A.id))[1].status === 'validated', r);
  r = await send('adjustment.updated', { ...adj, status: 'approved', totals: { total: '3451', currency_code: 'USD' } });
  row = await owner(A.id);
  pays = await payments(A.id);
  check('remboursement approuvé : paiement remboursé, période retirée', r.status === 200 && pays[1].status === 'refunded' && String(row.subscriptionEnd) === String(endAfterFirst) && row.accountStatus === 'ACTIVE', { r, end: row.subscriptionEnd });
  r = await send('adjustment.updated', { ...adj, status: 'approved', totals: { total: '3451', currency_code: 'USD' } });
  check('confirmation reçue une seconde fois : sans effet', r.status === 200 && String((await owner(A.id)).subscriptionEnd) === String(endAfterFirst), r);

  // ═════ 9. Fraude et cas limites ═════
  console.log('\n— Prix modifié, prix inconnu, transaction étrangère —');
  r = await checkout(B, 'enterprise', 'annual');
  const coB = r.body;
  check('société B : paiement ouvert pour Enterprise annuel (790 USD)', r.status === 201 && paddle.lastCall('POST', '/prices')?.body?.unit_price?.amount === '79000', r);
  // Le client remplace, dans la fenêtre de paiement, le prix par celui de Business mensuel (29 USD) et le paie.
  r = await send('transaction.completed', paddle.transactionData(coB.transactionId, { priceId: priceA, subscriptionId: paddle.rid('sub') }));
  row = await owner(B.id);
  pays = await payments(B.id);
  check('prix remplacé par un moins cher : seule la formule réellement payée est ouverte', r.status === 200 && row.planCode === 'business' && row.billingCycle === 'monthly' && Number(pays[pays.length - 1].amountTTC) === 29 && days(new Date(), row.subscriptionEnd) < 40, row);

  const C = await signUp('c@test.tn', 'Société C');
  r = await checkout(C, 'starter', 'monthly');
  const coC = r.body;
  const foreign = paddle.state.products.length;
  paddle.state.products.push({ id: paddle.rid('pro'), status: 'active', name: 'Autre produit', custom_data: null });
  paddle.state.prices.push({ id: paddle.rid('pri'), status: 'active', product_id: paddle.state.products[foreign].id, description: 'Autre', unit_price: { amount: '100', currency_code: 'USD' }, billing_cycle: { interval: 'month', frequency: 1 }, tax_mode: 'external', custom_data: null });
  r = await send('transaction.completed', paddle.transactionData(coC.transactionId, { priceId: paddle.state.prices[paddle.state.prices.length - 1].id }));
  row = await owner(C.id);
  check('prix étranger aux formules : aucun abonnement ouvert, anomalie journalisée', r.status === 200 && /inconnu/.test(r.body.outcome || '') && row.accountStatus === 'TRIAL' && row.subscriptionEnd === null && (await audits('payment_mismatch', C.id)) === 1, { r, row });
  r = await send('transaction.completed', paddle.transactionData(paddle.rid('txn'), { customerId: paddle.rid('ctm'), priceId: priceA }));
  check('transaction que le serveur n’a pas ouverte : ignorée', r.status === 200 && /non rattachée/.test(r.body.outcome || ''), r);
  r = await send('transaction.paid', paddle.transactionData(coC.transactionId, { status: 'paid' }));
  check('« transaction.paid » ne suffit pas à activer', r.status === 200 && (await owner(C.id)).accountStatus === 'TRIAL', r);
  r = await paddle.deliver(WEBHOOK, null, { raw: '{"event_id":"evt_x"}' });
  check('notification signée mais incomplète : refusée (400)', r.status === 400, r);

  // ═════ 10. Notification non livrée, puis redemandée à Paddle ═════
  console.log('\n— Notification non livrée —');
  r = await checkout(C, 'starter', 'monthly');
  const coC2 = r.body;
  const missed = paddle.event('transaction.completed', paddle.transactionData(coC2.transactionId, { subscriptionId: paddle.rid('sub') }));
  paddle.state.notifications.push({ id: missed.notification_id, type: 'transaction.completed', status: 'failed', origin: 'event', payload: missed });
  check('paiement encaissé chez Paddle mais notification perdue : le compte n’est pas encore ouvert', (await owner(C.id)).accountStatus === 'TRIAL');
  r = await call('POST', '/admin/maintenance/sweep', { token: admin });
  for (let i = 0; i < 40 && (await owner(C.id)).accountStatus !== 'ACTIVE'; i++) await sleep(100);
  row = await owner(C.id);
  check('le balayage redemande la notification à Paddle : elle arrive signée et ouvre le compte', r.status === 200 && row.accountStatus === 'ACTIVE' && row.planCode === 'starter' && paddle.state.notifications[0].replays === 1, { r: r.status, row });
  r = await call('POST', '/admin/maintenance/sweep', { token: admin });
  await sleep(300);
  check('une notification déjà traitée n’est pas redemandée', paddle.state.notifications[0].replays === 1);

  // ═════ 11. Panne de Paddle, compte suspendu, membre d'équipe ═════
  console.log('\n— Panne et refus —');
  const D = await signUp('d@test.tn', 'Société D');
  paddle.state.down = true;
  r = await checkout(D, 'business', 'monthly');
  check('Paddle en panne : 502, message neutre, rien d’activé', r.status === 502 && r.body.code === 'PAYMENT_PROVIDER_ERROR' && !leak(r.body) && (await owner(D.id)).accountStatus === 'TRIAL', r);
  paddle.state.down = false;
  await call('POST', `/admin/accounts/${D.id}/suspend`, { token: admin, body: {} });
  r = await checkout(D, 'business', 'monthly');
  check('compte suspendu : paiement refusé (403)', r.status === 403, r);
  r = await call('POST', '/billing/checkout', { body: { planCode: 'business' } });
  check('paiement sans connexion refusé (401)', r.status === 401, r);

  await paddle.close();
  await smtp.close();
  await db.end();
  console.log(`\n${passes} ok, ${failures} échec(s)`);
  process.exit(failures ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
