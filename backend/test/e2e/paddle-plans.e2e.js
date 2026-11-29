// Tests de bout en bout du changement de formule d'un abonnement Paddle en cours, de la reprise des notifications en
// échec, de la facture Paddle et du contrôle de santé de l'API (faux Paddle, voir fake-paddle.js) :
//  1. aperçu puis montée en gamme : rien ne change sur le compte tant que Paddle ne l'a pas notifié ; la formule suit
//     « subscription.updated », le paiement au prorata « transaction.completed » (sans seconde période) ;
//  2. passage du mensuel à l'annuel : l'accès est prolongé jusqu'à la fin de la période que Paddle a facturée ;
//  3. descente en gamme et retour au mensuel refusés (ils se font à l'échéance), paiement refusé = rien ne change ;
//  4. notification enregistrée dont le traitement a échoué : reprise par le balayage, une seule fois ;
//  5. facture Paddle d'un paiement (société propriétaire et administrateur seulement), GET /health.
// Lancé par run.sh comme paddle.e2e.js : base neuve créée par les migrations, PADDLE_API_URL vers le faux Paddle.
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
    const user = { token: r.body.access_token, id: r.body.user.id, email };
    if (r.body.verification?.required) await call('POST', '/auth/verify-email-code', { token: user.token, body: { code: await smtp.codeFor(email, seen) } });
    return user;
  };
  const owner = (id) => one('SELECT "accountStatus", "planCode", "billingCycle", "subscriptionEnd", "userLimit", "paddleCustomerId" FROM users WHERE id = $1', [id]);
  const payments = async (id) => (await db.query('SELECT * FROM subscription_payments WHERE "userId" = $1 ORDER BY id', [id])).rows;
  const send = (type, data, opts) => paddle.deliver(WEBHOOK, paddle.event(type, data, opts));
  const priceOf = (plan, cycle) => paddle.state.prices.find((p) => p.custom_data?.inovexa_plan === plan && p.custom_data?.inovexa_cycle === cycle);
  /** Souscrit une formule pour de bon : paiement ouvert, puis notifications signées de Paddle. */
  const subscribe = async (user, planCode, billingCycle) => {
    const co = (await call('POST', '/billing/checkout', { token: user.token, body: { planCode, billingCycle } })).body;
    const subId = paddle.rid('sub');
    await send('transaction.completed', paddle.transactionData(co.transactionId, { subscriptionId: subId }));
    const customerId = (await owner(user.id)).paddleCustomerId;
    await send('subscription.created', paddle.subscriptionData(subId, { customer_id: customerId, transaction_id: co.transactionId, price_id: priceOf(planCode, billingCycle).id }));
    return { subId, customerId, co };
  };

  await db.query(`INSERT INTO users (email,password,name,role,modules) VALUES ($1,$2,'Admin','admin','{}')`, ['admin@test.tn', await bcrypt.hash('Admin#2026-secret', 10)]);
  let r = await call('POST', '/auth/login', { body: { email: 'admin@test.tn', password: 'Admin#2026-secret' } });
  const admin = r.body.access_token;

  console.log('\n— Santé de l’API —');
  r = await call('GET', '/health');
  check('GET /health répond 200 sans connexion, base de données joignable', r.status === 200 && r.body.status === 'ok' && r.body.database === 'ok', r);

  console.log('\n— Aperçu et montée en gamme —');
  const A = await signUp('plan-a@test.tn', 'Société A');
  const B = await signUp('plan-b@test.tn', 'Société B');
  r = await call('POST', '/billing/plan-change/preview', { token: A.token, body: { planCode: 'enterprise', billingCycle: 'monthly' } });
  check('sans abonnement en cours : changement refusé (409)', r.status === 409 && r.body.code === 'NO_SUBSCRIPTION', r);
  const subA = await subscribe(A, 'business', 'monthly');
  let row = await owner(A.id);
  check('société A abonnée à Business mensuel', row.accountStatus === 'ACTIVE' && row.planCode === 'business' && row.userLimit === 10, row);
  const endBefore = row.subscriptionEnd;

  r = await call('POST', '/billing/plan-change/preview', { token: A.token, body: { planCode: 'enterprise', billingCycle: 'monthly', amount: 1, priceId: 'pri_pirate' } });
  const previewCall = paddle.lastCall('PATCH', `/subscriptions/${subA.subId}/preview`);
  check('aperçu : différence à payer tout de suite (79 − 29 = 50 USD) et nouvelle échéance (79 USD)', r.status === 200 && r.body.dueNow?.total === 50 && r.body.recurring?.total === 79 && r.body.currency === 'USD' && r.body.planCode === 'enterprise', r.body);
  check('aperçu demandé à Paddle pour le prix de la formule du serveur, au prorata, sans changement si le paiement échoue', previewCall?.body?.items?.length === 1 && previewCall.body.items[0].price_id === priceOf('enterprise', 'monthly').id && previewCall.body.items[0].quantity === 1 && previewCall.body.proration_billing_mode === 'prorated_immediately' && previewCall.body.on_payment_failure === 'prevent_change', previewCall?.body);
  row = await owner(A.id);
  check('l’aperçu ne change rien', row.planCode === 'business' && paddle.state.subscriptions.get(subA.subId).price_id === priceOf('business', 'monthly').id, row);

  r = await call('POST', '/billing/plan-change', { token: A.token, body: { planCode: 'starter', billingCycle: 'monthly' } });
  check('descente en gamme refusée : elle se fait à l’échéance (409)', r.status === 409 && r.body.code === 'DOWNGRADE_AT_RENEWAL', r);
  r = await call('POST', '/billing/plan-change', { token: A.token, body: { planCode: 'business', billingCycle: 'monthly' } });
  check('même formule : refusé (400)', r.status === 400, r);
  r = await call('POST', '/billing/plan-change', { token: B.token, body: { planCode: 'enterprise', billingCycle: 'monthly' } });
  check('une autre société ne peut pas modifier cet abonnement (elle n’en a pas)', r.status === 409 && r.body.code === 'NO_SUBSCRIPTION', r);
  r = await call('POST', '/billing/plan-change', { body: { planCode: 'enterprise', billingCycle: 'monthly' } });
  check('changement sans connexion refusé (401)', r.status === 401, r);

  paddle.state.declineChange = true;
  r = await call('POST', '/billing/plan-change', { token: A.token, body: { planCode: 'enterprise', billingCycle: 'monthly' } });
  row = await owner(A.id);
  check('paiement de la différence refusé : 402, rien ne change', r.status === 402 && r.body.code === 'PAYMENT_DECLINED' && row.planCode === 'business' && paddle.state.subscriptions.get(subA.subId).price_id === priceOf('business', 'monthly').id, r);
  paddle.state.declineChange = false;

  r = await call('POST', '/billing/plan-change', { token: A.token, body: { planCode: 'enterprise', billingCycle: 'monthly' } });
  check('montée en gamme confirmée : demandée à Paddle', r.status === 200 && r.body.requested === true && r.body.dueNow?.total === 50 && paddle.state.subscriptions.get(subA.subId).price_id === priceOf('enterprise', 'monthly').id, r.body);
  row = await owner(A.id);
  check('le compte ne change pas avant la notification de Paddle', row.planCode === 'business' && row.userLimit === 10, row);

  r = await send('subscription.updated', paddle.subscriptionData(subA.subId));
  row = await owner(A.id);
  check('« subscription.updated » : formule Enterprise appliquée (utilisateurs illimités), échéance inchangée', r.status === 200 && row.planCode === 'enterprise' && row.userLimit === null && row.billingCycle === 'monthly' && String(row.subscriptionEnd) === String(endBefore), row);
  const prorata = paddle.transactionData(paddle.rid('txn'), { origin: 'subscription_update', subscriptionId: subA.subId, customerId: subA.customerId, priceId: priceOf('enterprise', 'monthly').id, subtotal: 5000 });
  r = await send('transaction.completed', prorata);
  row = await owner(A.id);
  let pays = await payments(A.id);
  check('paiement au prorata enregistré (50 USD, reçu), sans nouvelle période', r.status === 200 && pays.length === 2 && pays[1].status === 'validated' && Number(pays[1].amountTTC) === 50 && pays[1].periodMonths === 0 && !!pays[1].receiptNumber && String(row.subscriptionEnd) === String(endBefore), { r, p: pays[1] });
  r = await send('transaction.completed', prorata);
  check('le même paiement notifié deux fois ne compte qu’une fois', (await payments(A.id)).length === 2 && String((await owner(A.id)).subscriptionEnd) === String(endBefore), r);

  console.log('\n— Passage à l’annuel —');
  r = await call('POST', '/billing/plan-change', { token: A.token, body: { planCode: 'enterprise', billingCycle: 'annual' } });
  check('passage à l’annuel accepté', r.status === 200 && r.body.requested === true && r.body.billingCycle === 'annual', r.body);
  const yearEnd = new Date(Date.now() + 365 * 86400000).toISOString();
  await send('subscription.updated', paddle.subscriptionData(subA.subId, { ends_at: yearEnd }));
  r = await send('transaction.completed', paddle.transactionData(paddle.rid('txn'), { origin: 'subscription_update', subscriptionId: subA.subId, customerId: subA.customerId, priceId: priceOf('enterprise', 'annual').id, subtotal: 71100, billingPeriod: { starts_at: new Date().toISOString(), ends_at: yearEnd } }));
  row = await owner(A.id);
  check('périodicité annuelle appliquée et accès prolongé jusqu’à la fin de l’année facturée par Paddle', r.status === 200 && row.billingCycle === 'annual' && row.planCode === 'enterprise' && Math.abs(days(row.subscriptionEnd, yearEnd)) < 1, row);
  r = await call('POST', '/billing/plan-change', { token: A.token, body: { planCode: 'enterprise', billingCycle: 'monthly' } });
  check('retour au mensuel refusé : il se fait à l’échéance (409)', r.status === 409 && r.body.code === 'DOWNGRADE_AT_RENEWAL', r);

  r = await call('POST', '/billing/cancel', { token: A.token, body: { password: PASSWORD } });
  r = await call('POST', '/billing/plan-change/preview', { token: A.token, body: { planCode: 'enterprise', billingCycle: 'annual' } });
  check('arrêt du renouvellement programmé : aucun changement de formule tant qu’il n’est pas annulé (409)', r.status === 409 && r.body.code === 'SUBSCRIPTION_CHANGE_PENDING', r);

  console.log('\n— Facture Paddle —');
  pays = await payments(A.id);
  r = await call('GET', `/billing/payments/${pays[0].id}/invoice`, { token: A.token });
  check('la société obtient le lien de sa facture Paddle', r.status === 200 && /^https:\/\//.test(r.body.url || '') && r.body.url.includes(pays[0].providerRef), r);
  r = await call('GET', `/billing/payments/${pays[0].id}/invoice`, { token: B.token });
  check('une autre société n’obtient pas cette facture (404)', r.status === 404, r);
  r = await call('GET', `/admin/payments/${pays[0].id}/invoice`, { token: admin });
  check('l’administrateur obtient la facture', r.status === 200 && /^https:\/\//.test(r.body.url || ''), r);
  r = await call('GET', `/admin/payments/${pays[0].id}/invoice`, { token: A.token });
  check('un client n’accède pas à la route de l’administrateur (403)', r.status === 403, r);

  console.log('\n— Notification enregistrée dont le traitement avait échoué —');
  const C = await signUp('plan-c@test.tn', 'Société C');
  const coC = (await call('POST', '/billing/checkout', { token: C.token, body: { planCode: 'starter', billingCycle: 'monthly' } })).body;
  const stuck = paddle.event('transaction.completed', paddle.transactionData(coC.transactionId, { subscriptionId: paddle.rid('sub') }));
  await db.query(
    `INSERT INTO payment_webhook_events ("provider","eventId","eventType","entityId","occurredAt","status","attempts","error","payload") VALUES ('paddle',$1,$2,$3,now(),'failed',1,'base de données indisponible',$4)`,
    [stuck.event_id, stuck.event_type, coC.transactionId, JSON.stringify(stuck)],
  );
  check('avant la reprise : le compte n’est pas encore ouvert', (await owner(C.id)).accountStatus === 'TRIAL');
  r = await call('POST', '/admin/maintenance/sweep', { token: admin });
  row = await owner(C.id);
  const evt = await one('SELECT status, attempts FROM payment_webhook_events WHERE "eventId" = $1', [stuck.event_id]);
  check('le balayage reprend la notification enregistrée : compte ouvert, notification traitée', r.status === 200 && row.accountStatus === 'ACTIVE' && row.planCode === 'starter' && evt.status === 'processed' && evt.attempts === 2, { row, evt });
  await call('POST', '/admin/maintenance/sweep', { token: admin });
  check('elle n’est pas traitée une seconde fois', (await payments(C.id)).filter((p) => p.status === 'validated').length === 1 && (await one('SELECT attempts FROM payment_webhook_events WHERE "eventId" = $1', [stuck.event_id])).attempts === 2);
  r = await paddle.deliver(WEBHOOK, stuck);
  check('si Paddle la renvoie ensuite : doublon, sans effet', r.status === 200 && r.body.duplicate === true, r);

  await sleep(50);
  await paddle.close();
  await smtp.close();
  await db.end();
  console.log(`\n${passes} ok, ${failures} échec(s)`);
  process.exit(failures ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
