// Faux Paddle Billing pour les tests de bout en bout (aucun accès à Internet, aucun vrai paiement).
//  - imite l'API utilisée par le serveur : clients, produits, prix, transactions, abonnements (résiliation, pause, reprise),
//    ajustements (remboursements), espace client, notifications à renvoyer ;
//  - sait fabriquer et SIGNER une notification comme Paddle (en-tête Paddle-Signature: ts=…;h1=HMAC-SHA256(« ts:corps »)).
// Le serveur de l'ERP l'atteint par PADDLE_API_URL (voir run.sh).
const http = require('http');
const crypto = require('crypto');

const rid = (prefix) => `${prefix}_01${crypto.randomBytes(12).toString('hex')}`;

function startFakePaddle(port, { apiKey, webhookSecret }) {
  const state = { customers: [], products: [], prices: [], transactions: new Map(), subscriptions: new Map(), adjustments: [], notifications: [], calls: [], down: false, webhookUrl: null };
  const now = () => new Date().toISOString();

  const sign = (raw, { secret = webhookSecret, ts = Math.floor(Date.now() / 1000) } = {}) =>
    `ts=${ts};h1=${crypto.createHmac('sha256', secret).update(`${ts}:${raw}`).digest('hex')}`;
  const event = (type, data, { id = rid('evt'), occurredAt = now() } = {}) => ({ event_id: id, event_type: type, occurred_at: occurredAt, notification_id: rid('ntf'), data });
  /** Envoie une notification au serveur de l'ERP. signature: undefined = signature juste ; null = aucune ; texte = telle quelle. */
  const deliver = async (url, evt, { signature, raw } = {}) => {
    const body = raw !== undefined ? raw : JSON.stringify(evt);
    const headers = { 'Content-Type': 'application/json', 'User-Agent': 'Paddle' };
    if (signature !== null) headers['Paddle-Signature'] = signature === undefined ? sign(body) : signature;
    const res = await fetch(url, { method: 'POST', headers, body });
    const text = await res.text();
    let json; try { json = JSON.parse(text); } catch { json = text; }
    return { status: res.status, body: json };
  };

  const priceObject = (price) => ({ id: price.id, product_id: price.product_id, description: price.description, unit_price: price.unit_price, billing_cycle: price.billing_cycle, tax_mode: price.tax_mode, custom_data: price.custom_data || null });
  /** Données d'une transaction telles que Paddle les envoie dans « transaction.completed ». */
  const transactionData = (txnId, { origin = 'web', status = 'completed', subscriptionId = null, tax = 0, priceId, customerId, quantity = 1 } = {}) => {
    const txn = state.transactions.get(txnId) || { id: txnId, customer_id: customerId, items: [{ price_id: priceId, quantity: 1 }], custom_data: null };
    const price = state.prices.find((p) => p.id === (priceId || txn.items[0].price_id));
    const subtotal = Number(price.unit_price.amount) * quantity;
    const currency = price.unit_price.currency_code;
    return {
      id: txnId, status, origin, customer_id: customerId || txn.customer_id, subscription_id: subscriptionId, currency_code: currency, collection_mode: 'automatic',
      invoice_number: `325-${10000 + state.transactions.size + state.adjustments.length}`, custom_data: txn.custom_data,
      items: [{ price: priceObject(price), quantity }],
      details: { totals: { subtotal: String(subtotal), discount: '0', tax: String(tax), total: String(subtotal + tax), currency_code: currency } },
      payments: [{ status: 'captured', method_details: { type: 'card', card: { type: 'visa', last4: '4242' } } }],
      billed_at: now(), created_at: now(), updated_at: now(),
    };
  };
  const subscriptionData = (subId, patch = {}) => {
    const sub = { ...(state.subscriptions.get(subId) || { id: subId, status: 'active', scheduled_change: null, paused_at: null, canceled_at: null }), ...patch, updated_at: now() };
    state.subscriptions.set(subId, sub);
    const price = state.prices.find((p) => p.id === sub.price_id);
    return {
      id: sub.id, status: sub.status, customer_id: sub.customer_id, transaction_id: sub.transaction_id || null, currency_code: price ? price.unit_price.currency_code : 'USD',
      next_billed_at: sub.status === 'active' ? sub.next_billed_at || new Date(Date.now() + 30 * 86400000).toISOString() : null,
      current_billing_period: { starts_at: sub.starts_at || now(), ends_at: sub.ends_at || new Date(Date.now() + 30 * 86400000).toISOString() },
      scheduled_change: sub.scheduled_change, paused_at: sub.paused_at, canceled_at: sub.canceled_at,
      items: price ? [{ status: 'active', quantity: 1, price: priceObject(price) }] : [], updated_at: sub.updated_at,
    };
  };

  const server = http.createServer((req, res) => {
    let raw = '';
    req.on('data', (c) => { raw += c; });
    req.on('end', () => {
      const url = new URL(req.url, 'http://x');
      const path = url.pathname;
      let body = null;
      try { body = raw ? JSON.parse(raw) : null; } catch { body = null; }
      const send = (status, payload) => { res.writeHead(status, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(payload)); };
      const ok = (data, status = 200) => send(status, { data, meta: { request_id: 'fake' } });
      const fail = (status, code, detail) => send(status, { error: { type: 'request_error', code, detail }, meta: { request_id: 'fake' } });
      state.calls.push({ method: req.method, path, query: url.search, body, auth: req.headers.authorization || '' });
      if (state.down) return send(503, { error: { code: 'service_unavailable', detail: 'down' } });
      if (req.headers.authorization !== `Bearer ${apiKey}`) return fail(403, 'forbidden', 'Invalid or revoked API key.');
      let m;
      if (req.method === 'GET' && path === '/event-types') return ok([{ name: 'transaction.completed' }]);
      if (req.method === 'POST' && path === '/customers') {
        const email = String(body?.email || '').toLowerCase();
        const existing = state.customers.find((c) => c.email === email);
        if (existing) return fail(409, 'customer_already_exists', `customer email conflicts with customer of id ${existing.id}`);
        const c = { id: rid('ctm'), email, name: body?.name || null, custom_data: body?.custom_data || null };
        state.customers.push(c);
        return ok(c, 201);
      }
      if (req.method === 'GET' && path === '/customers') return ok(state.customers.filter((c) => c.email === String(url.searchParams.get('email') || '').toLowerCase()));
      if (req.method === 'GET' && path === '/products') return ok(state.products);
      if (req.method === 'POST' && path === '/products') {
        if (!body?.name || !body?.tax_category) return fail(400, 'bad_request', 'name and tax_category are required');
        const p = { id: rid('pro'), status: 'active', ...body };
        state.products.push(p);
        return ok(p, 201);
      }
      if (req.method === 'GET' && path === '/prices') return ok(state.prices.filter((p) => p.product_id === url.searchParams.get('product_id')));
      if (req.method === 'POST' && path === '/prices') {
        if (!body?.product_id || !/^\d+$/.test(String(body?.unit_price?.amount || '')) || !body?.unit_price?.currency_code || !body?.billing_cycle?.interval) return fail(400, 'bad_request', 'invalid price');
        const p = { id: rid('pri'), status: 'active', trial_period: null, ...body };
        state.prices.push(p);
        return ok(p, 201);
      }
      if (req.method === 'POST' && path === '/transactions') {
        const priceId = body?.items?.[0]?.price_id;
        if (!state.prices.some((p) => p.id === priceId) || !state.customers.some((c) => c.id === body?.customer_id)) return fail(400, 'bad_request', 'unknown price or customer');
        const t = { id: rid('txn'), status: 'ready', customer_id: body.customer_id, items: body.items, custom_data: body.custom_data || null };
        state.transactions.set(t.id, t);
        return ok({ ...t, checkout: { url: `https://www.inovexa-erp.com/subscription?_ptxn=${t.id}` } }, 201);
      }
      if ((m = /^\/subscriptions\/(sub_[a-z\d]+)(?:\/(cancel|pause|resume))?$/.exec(path))) {
        const sub = state.subscriptions.get(m[1]);
        if (!sub) return fail(404, 'not_found', 'subscription not found');
        if (state.locked) return fail(409, 'subscription_locked_renewal', 'subscription is locked for renewal');
        const at = sub.ends_at || new Date(Date.now() + 30 * 86400000).toISOString();
        if (req.method === 'GET' && !m[2]) return ok(subscriptionData(m[1]));
        if (req.method === 'PATCH' && !m[2]) return ok(subscriptionData(m[1], 'scheduled_change' in (body || {}) ? { scheduled_change: body.scheduled_change } : {}));
        if (req.method === 'POST' && m[2] === 'cancel') return ok(subscriptionData(m[1], body?.effective_from === 'immediately' ? { status: 'canceled', canceled_at: now(), scheduled_change: null } : { scheduled_change: { action: 'cancel', effective_at: at, resume_at: null } }));
        if (req.method === 'POST' && m[2] === 'pause') return ok(subscriptionData(m[1], body?.effective_from === 'immediately' ? { status: 'paused', paused_at: now(), scheduled_change: null } : { scheduled_change: { action: 'pause', effective_at: at, resume_at: null } }));
        if (req.method === 'POST' && m[2] === 'resume') return ok(subscriptionData(m[1], { status: 'active', paused_at: null, scheduled_change: null }));
      }
      if (req.method === 'POST' && path === '/adjustments') {
        if (body?.action !== 'refund' || !body?.transaction_id || !body?.reason) return fail(400, 'bad_request', 'invalid adjustment');
        const a = { id: rid('adj'), status: 'pending_approval', ...body };
        state.adjustments.push(a);
        return ok(a, 201);
      }
      if (req.method === 'POST' && (m = /^\/customers\/(ctm_[a-z\d]+)\/portal-sessions$/.exec(path))) {
        return ok({ id: rid('cpls'), customer_id: m[1], urls: { general: { overview: `https://sandbox-customer-portal.paddle.com/cpl_fake?token=${m[1]}` }, subscriptions: [] } }, 201);
      }
      if (req.method === 'GET' && path === '/notifications') return ok(state.notifications.filter((n) => n.status === 'failed'));
      if (req.method === 'POST' && (m = /^\/notifications\/(ntf_[a-z\d]+)\/replay$/.exec(path))) {
        const n = state.notifications.find((x) => x.id === m[1]);
        if (!n) return fail(404, 'not_found', 'notification not found');
        n.replays = (n.replays || 0) + 1;
        // Comme Paddle : la notification repart vers la destination, signée.
        if (state.webhookUrl) void deliver(state.webhookUrl, n.payload).then((r) => { n.lastReplay = r; if (r.status === 200) n.status = 'delivered'; }).catch(() => undefined);
        return ok({ notification_id: rid('ntf') }, 202);
      }
      return fail(404, 'not_found', `${req.method} ${path}`);
    });
  });

  return new Promise((resolve) => {
    server.listen(port, '127.0.0.1', () => resolve({
      state, sign, event, deliver, transactionData, subscriptionData, rid,
      /** Dernier appel reçu correspondant (méthode + début du chemin). */
      lastCall: (method, prefix) => [...state.calls].reverse().find((c) => c.method === method && c.path.startsWith(prefix)) || null,
      countCalls: (method, prefix) => state.calls.filter((c) => c.method === method && c.path.startsWith(prefix)).length,
      close: () => new Promise((r) => server.close(() => r())),
    }));
  });
}

module.exports = { startFakePaddle };
