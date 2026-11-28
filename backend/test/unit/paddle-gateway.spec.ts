import { createHmac } from 'crypto';
import { PADDLE_SANDBOX_URL, PaddleError, PaddleGatewayService, fromPaddleAmount, paddleDeps, toPaddleAmount } from '../../src/modules/saas/paddle-gateway.service';

// Faux identifiants (format du bac à sable, volontairement différents du format exact de Paddle) : ils n'ouvrent rien.
const KEY = 'pdl_sdbx_apikey_unit_test_only_not_a_real_key';
const SECRET = 'pdl_ntfset_01gkdcmrtest_unit_secret';
const TOKEN = 'test_unitTestOnlyNotARealToken00';
const ENV_KEYS = ['PADDLE_ENV', 'PADDLE_API_KEY', 'PADDLE_WEBHOOK_SECRET', 'PADDLE_CLIENT_TOKEN', 'PADDLE_API_URL', 'PADDLE_TAX_MODE', 'PADDLE_WEBHOOK_TOLERANCE_S', 'PADDLE_TAX_CATEGORY'];
const saved: Record<string, string | undefined> = {};
const realFetch = paddleDeps.fetch;

function configure(over: Record<string, string | undefined> = {}) {
  for (const k of ENV_KEYS) delete process.env[k];
  Object.assign(process.env, { PADDLE_API_KEY: KEY, PADDLE_WEBHOOK_SECRET: SECRET, PADDLE_CLIENT_TOKEN: TOKEN });
  for (const [k, v] of Object.entries(over)) { if (v === undefined) delete process.env[k]; else process.env[k] = v; }
}
const sign = (body: string, ts = Math.floor(Date.now() / 1000), secret = SECRET) => `ts=${ts};h1=${createHmac('sha256', secret).update(`${ts}:${body}`).digest('hex')}`;
const reply = (status: number, body: unknown) => ({ ok: status >= 200 && status < 300, status, text: async () => JSON.stringify(body) }) as unknown as Response;

beforeAll(() => { for (const k of ENV_KEYS) saved[k] = process.env[k]; });
afterAll(() => { for (const k of ENV_KEYS) { if (saved[k] === undefined) delete process.env[k]; else process.env[k] = saved[k]; } });
afterEach(() => { paddleDeps.fetch = realFetch; });

describe('Paddle — bac à sable uniquement', () => {
  const gateway = new PaddleGatewayService();

  it('est prêt avec une clé, une clé de notification et un jeton du bac à sable', () => {
    configure();
    expect(gateway.problems()).toEqual([]);
    expect(gateway.isConfigured()).toBe(true);
    expect(gateway.info()).toEqual({ provider: 'paddle', configured: true, mode: 'sandbox', problems: [] });
    expect(gateway.clientToken()).toBe(TOKEN);
  });

  it('refuse une clé d’API de production', () => {
    configure({ PADDLE_API_KEY: KEY.replace('pdl_sdbx_', 'pdl_live_') });
    expect(gateway.problems()).toEqual(['API_KEY_LIVE']);
    expect(gateway.isConfigured()).toBe(false);
  });

  it('refuse une clé dont on ne peut pas dire qu’elle est du bac à sable (ancien format)', () => {
    configure({ PADDLE_API_KEY: 'da3f01dbed7a549cf0d8eb454bf5fded90d021f9975eba5cae' });
    expect(gateway.problems()).toEqual(['API_KEY_NOT_SANDBOX']);
  });

  it('refuse un jeton côté client de production et ne le remet jamais au navigateur', () => {
    configure({ PADDLE_CLIENT_TOKEN: 'live_unitTestOnlyNotARealToken00' });
    expect(gateway.problems()).toEqual(['CLIENT_TOKEN_LIVE']);
    expect(gateway.clientToken()).toBeNull();
  });

  it('refuse tout autre environnement que le bac à sable', () => {
    for (const env of ['production', 'live', 'prod']) {
      configure({ PADDLE_ENV: env });
      expect(gateway.problems()).toEqual(['ENV_NOT_SANDBOX']);
    }
    configure({ PADDLE_ENV: 'Sandbox' });
    expect(gateway.problems()).toEqual([]);
  });

  it('signale chaque variable manquante', () => {
    configure({ PADDLE_API_KEY: undefined, PADDLE_WEBHOOK_SECRET: undefined, PADDLE_CLIENT_TOKEN: undefined });
    expect(gateway.problems()).toEqual(['API_KEY_MISSING', 'WEBHOOK_SECRET_MISSING', 'CLIENT_TOKEN_MISSING']);
  });

  it('n’appelle jamais l’API de production, même si PADDLE_API_URL la désigne', async () => {
    const urls: string[] = [];
    paddleDeps.fetch = async (url) => { urls.push(url); return reply(200, { data: [] }); };
    for (const custom of ['https://api.paddle.com', 'https://evil.example.com', 'pas une adresse']) {
      configure({ PADDLE_API_URL: custom });
      await gateway.probe();
    }
    configure({ PADDLE_API_URL: 'http://127.0.0.1:4203/' });
    await gateway.probe();
    expect(urls).toEqual([`${PADDLE_SANDBOX_URL}/event-types`, `${PADDLE_SANDBOX_URL}/event-types`, `${PADDLE_SANDBOX_URL}/event-types`, 'http://127.0.0.1:4203/event-types']);
  });

  it('n’appelle pas Paddle quand la configuration est refusée', async () => {
    configure({ PADDLE_API_KEY: KEY.replace('pdl_sdbx_', 'pdl_live_') });
    let called = 0;
    paddleDeps.fetch = async () => { called++; return reply(200, { data: {} }); };
    await expect(gateway.createTransaction({ customerId: 'ctm_01h8441jn5pcwrfhwh78jqt8hk', priceId: 'pri_01gsz8x8sawmvhz1pv30nge1ke', customData: {} })).rejects.toBeInstanceOf(PaddleError);
    expect(called).toBe(0);
  });

  it('ne sait pas encaisser en dinars', () => {
    expect(gateway.supportsCurrency('USD')).toBe(true);
    expect(gateway.supportsCurrency('eur')).toBe(true);
    expect(gateway.supportsCurrency('TND')).toBe(false);
  });
});

describe('Paddle — signature des notifications', () => {
  const gateway = new PaddleGatewayService();
  const body = JSON.stringify({ event_id: 'evt_01hv8x29kz0t586xy6zn1a62ny', event_type: 'transaction.completed', data: { id: 'txn_01hv8wptq8987qeep44cyrewp9' } });
  beforeEach(() => configure());

  it('accepte une notification signée avec la clé de la destination (corps en octets ou en texte)', () => {
    expect(gateway.verifyWebhook(Buffer.from(body, 'utf8'), sign(body))).toBe(true);
    expect(gateway.verifyWebhook(body, sign(body))).toBe(true);
  });

  it('refuse une signature absente, illisible ou faite avec une autre clé', () => {
    expect(gateway.verifyWebhook(body, undefined)).toBe(false);
    expect(gateway.verifyWebhook(body, '')).toBe(false);
    expect(gateway.verifyWebhook(body, 'ts=abc;h1=zz')).toBe(false);
    expect(gateway.verifyWebhook(body, `ts=${Math.floor(Date.now() / 1000)}`)).toBe(false);
    expect(gateway.verifyWebhook(body, sign(body, undefined, 'pdl_ntfset_une_autre_cle'))).toBe(false);
    expect(gateway.verifyWebhook(undefined, sign(body))).toBe(false);
  });

  it('refuse un corps modifié, même d’un seul caractère ou réécrit à l’identique en JSON', () => {
    expect(gateway.verifyWebhook(body.replace('completed', 'c0mpleted'), sign(body))).toBe(false);
    expect(gateway.verifyWebhook(JSON.stringify(JSON.parse(body), null, 1), sign(body))).toBe(false);
  });

  it('refuse une signature trop ancienne ou datée du futur (rejeu)', () => {
    const now = Math.floor(Date.now() / 1000);
    expect(gateway.verifyWebhook(body, sign(body, now - 31))).toBe(false);
    expect(gateway.verifyWebhook(body, sign(body, now + 600))).toBe(false);
    expect(gateway.verifyWebhook(body, sign(body, now - 20))).toBe(true);
    configure({ PADDLE_WEBHOOK_TOLERANCE_S: '5' });
    expect(gateway.verifyWebhook(body, sign(body, now - 20))).toBe(false);
  });

  it('accepte si l’une des signatures h1 est juste (renouvellement de la clé chez Paddle)', () => {
    const ts = Math.floor(Date.now() / 1000);
    const good = createHmac('sha256', SECRET).update(`${ts}:${body}`).digest('hex');
    expect(gateway.verifyWebhook(body, `ts=${ts};h1=${'0'.repeat(64)};h1=${good}`)).toBe(true);
  });

  it('refuse tout sans clé de notification sur le serveur', () => {
    configure({ PADDLE_WEBHOOK_SECRET: undefined });
    expect(gateway.verifyWebhook(body, sign(body))).toBe(false);
  });
});

describe('Paddle — appels à l’API', () => {
  const gateway = new PaddleGatewayService();
  beforeEach(() => configure());

  it('convertit les montants dans la plus petite unité de la devise', () => {
    expect(toPaddleAmount(29, 'USD')).toBe('2900');
    expect(toPaddleAmount(34.51, 'usd')).toBe('3451');
    expect(toPaddleAmount(3000, 'JPY')).toBe('3000');
    expect(fromPaddleAmount('3451', 'USD')).toBe(34.51);
    expect(fromPaddleAmount('3000', 'JPY')).toBe(3000);
    expect(fromPaddleAmount('abc', 'USD')).toBeNull();
    expect(fromPaddleAmount(undefined, 'USD')).toBeNull();
  });

  it('crée la transaction pour un seul prix, côté serveur, avec la clé en en-tête', async () => {
    const calls: Array<{ url: string; init: any }> = [];
    paddleDeps.fetch = async (url, init) => { calls.push({ url, init }); return reply(201, { data: { id: 'txn_01hv8wptq8987qeep44cyrewp9', status: 'ready', checkout: { url: 'https://www.inovexa-erp.com/subscription?_ptxn=txn_01hv8wptq8987qeep44cyrewp9' } } }); };
    const txn = await gateway.createTransaction({ customerId: 'ctm_01h8441jn5pcwrfhwh78jqt8hk', priceId: 'pri_01gsz8x8sawmvhz1pv30nge1ke', customData: { inovexa_owner: '7' } });
    expect(txn).toEqual({ id: 'txn_01hv8wptq8987qeep44cyrewp9', status: 'ready', checkoutUrl: 'https://www.inovexa-erp.com/subscription?_ptxn=txn_01hv8wptq8987qeep44cyrewp9' });
    expect(calls[0].url).toBe(`${PADDLE_SANDBOX_URL}/transactions`);
    expect(calls[0].init.headers.Authorization).toBe(`Bearer ${KEY}`);
    expect(JSON.parse(calls[0].init.body)).toEqual({ items: [{ price_id: 'pri_01gsz8x8sawmvhz1pv30nge1ke', quantity: 1 }], customer_id: 'ctm_01h8441jn5pcwrfhwh78jqt8hk', collection_mode: 'automatic', custom_data: { inovexa_owner: '7' } });
  });

  it('retrouve le client existant quand l’adresse email est déjà connue de Paddle', async () => {
    paddleDeps.fetch = async (url, init) => (init.method === 'POST'
      ? reply(409, { error: { code: 'customer_already_exists', detail: 'customer email conflicts with customer of id ctm_01h8441jn5pcwrfhwh78jqt8hk' } })
      : reply(200, { data: [{ id: 'ctm_01h8441jn5pcwrfhwh78jqt8hk', email: 'a@test.tn' }] }));
    await expect(gateway.ensureCustomer({ email: 'A@Test.tn ', ownerId: 3 })).resolves.toBe('ctm_01h8441jn5pcwrfhwh78jqt8hk');
  });

  it('réutilise un prix identique au lieu d’en créer un autre, et en crée un quand le montant change', async () => {
    const existing = { id: 'pri_01gsz8x8sawmvhz1pv30nge1ke', unit_price: { amount: '2900', currency_code: 'USD' }, billing_cycle: { interval: 'month', frequency: 1 }, tax_mode: 'external', trial_period: null };
    const posted: any[] = [];
    paddleDeps.fetch = async (_url, init) => {
      if (init.method === 'GET') return reply(200, { data: [existing] });
      posted.push(JSON.parse(String(init.body)));
      return reply(201, { data: { id: 'pri_01h1vjfevh5etwq3rb416a23h2' } });
    };
    const base = { productId: 'pro_01gsz4t5hdjse780zja8vvr7jg', planCode: 'business', planName: 'Business', currency: 'USD' };
    await expect(gateway.ensurePrice({ ...base, cycle: 'monthly', amount: 29 })).resolves.toBe(existing.id);
    expect(posted).toHaveLength(0);
    await expect(gateway.ensurePrice({ ...base, cycle: 'monthly', amount: 35 })).resolves.toBe('pri_01h1vjfevh5etwq3rb416a23h2');
    expect(posted[0]).toMatchObject({ product_id: base.productId, unit_price: { amount: '3500', currency_code: 'USD' }, billing_cycle: { interval: 'month', frequency: 1 }, tax_mode: 'external', quantity: { minimum: 1, maximum: 1 }, custom_data: { inovexa_plan: 'business', inovexa_cycle: 'monthly' } });
  });

  it('rend une erreur sans jamais y mettre la clé', async () => {
    paddleDeps.fetch = async () => reply(403, { error: { code: 'forbidden', detail: 'Invalid or revoked API key.' } });
    const err: any = await gateway.cancelSubscription('sub_01h04vsc0qhwtsbsxh3422wjs4', 'immediately').catch((e) => e);
    expect(err).toBeInstanceOf(PaddleError);
    expect(err.status).toBe(403);
    expect(err.code).toBe('forbidden');
    expect(String(err.message)).not.toContain(KEY);
    const probe = await gateway.probe();
    expect(probe.keyAccepted).toBe(false);
    expect(JSON.stringify(probe)).not.toContain(KEY);
  });

  it('refuse un identifiant qui n’a pas la forme d’un identifiant Paddle', async () => {
    paddleDeps.fetch = async () => reply(200, { data: {} });
    await expect(gateway.cancelSubscription('sub_../../customers', 'immediately')).rejects.toBeInstanceOf(PaddleError);
    await expect(gateway.createFullRefund('42', 'x')).rejects.toBeInstanceOf(PaddleError);
  });
});
