import { existsSync, readdirSync, readFileSync, statSync } from 'fs';
import { join, relative, sep } from 'path';
import { buildSecurityFacts } from '../../src/common/security/security-facts';
import { securityChecks } from '../../src/common/security/security-report';
import { PaddleGatewayService } from '../../src/modules/saas/paddle-gateway.service';
import { SaasSettingsService } from '../../src/modules/saas/saas-settings.service';
import { LEGACY_FLOUCI_PROVIDER, OPEN_ONLINE_STATUSES, SubscriptionService } from '../../src/modules/saas/subscription.service';

/**
 * Paddle est le SEUL prestataire de paiement en ligne. L'ancien prestataire (Flouci) n'est plus ni un choix, ni un
 * repli, ni une variable d'environnement : seules restent ses lignes d'historique (paiements déjà encaissés).
 */

// Faux identifiants (format du bac à sable) : ils n'ouvrent rien.
const PADDLE = { PADDLE_API_KEY: 'pdl_sdbx_apikey_unit_test_only_not_a_real_key', PADDLE_WEBHOOK_SECRET: 'pdl_ntfset_01gkdcmrtest_unit_secret', PADDLE_CLIENT_TOKEN: 'test_unitTestOnlyNotARealToken00' };
// Ce qu'un hébergeur configuré avant le retrait de l'ancien prestataire contient encore.
const LEGACY = { ONLINE_PAYMENT_PROVIDER: 'flouci', FLOUCI_PUBLIC_TOKEN: 'ancien-jeton-public', FLOUCI_PRIVATE_TOKEN: 'ancien-jeton-prive', FLOUCI_ENV: 'test', FLOUCI_RATE_USD: '3.1', FLOUCI_API_URL: 'http://127.0.0.1:9/api/v2', FLOUCI_ACCEPT_CARD: 'false' };
const ENV_KEYS = [...Object.keys(PADDLE), ...Object.keys(LEGACY), 'PADDLE_ENV', 'PADDLE_API_URL', 'PADDLE_TAX_MODE'];
const saved: Record<string, string | undefined> = {};

function configure(env: Record<string, string> = {}) {
  for (const k of ENV_KEYS) delete process.env[k];
  Object.assign(process.env, env);
}
beforeAll(() => { for (const k of ENV_KEYS) saved[k] = process.env[k]; });
afterAll(() => { for (const k of ENV_KEYS) { if (saved[k] === undefined) delete process.env[k]; else process.env[k] = saved[k]; } });

/** Le service n'a besoin, pour ces lectures, que de la passerelle Paddle (aucune base, aucun email). */
const subscriptions = () => new SubscriptionService(null as any, null as any, null as any, null as any, new PaddleGatewayService());
const settings = (currency: string) => ({ currency }) as any;

describe('Paddle, seul prestataire de paiement en ligne', () => {
  it('le prestataire est Paddle, sans réglage : les anciennes variables encore définies sur le serveur n’y changent rien', () => {
    for (const env of [{}, LEGACY, { ONLINE_PAYMENT_PROVIDER: 'FLOUCI' }, { ONLINE_PAYMENT_PROVIDER: 'konnect' }, { ...LEGACY, ...PADDLE }]) {
      configure(env);
      expect(subscriptions().onlineProvider()).toBe('paddle');
      expect(subscriptions().onlinePayment(settings('USD')).provider).toBe('paddle');
    }
  });

  it('anciennes clés seules (aucune clé Paddle) : le paiement en ligne est indisponible, il ne retombe pas sur l’ancien prestataire', () => {
    configure(LEGACY);
    expect(subscriptions().onlinePayment(settings('USD'))).toEqual({ enabled: false, provider: 'paddle', mode: 'sandbox', methods: ['card'], charge: null, reason: 'NOT_CONFIGURED', paddle: null });
    // Même en dinars (la devise que l'ancien prestataire encaissait) : rien n'est proposé.
    expect(subscriptions().onlinePayment(settings('TND'))).toMatchObject({ enabled: false, provider: 'paddle', charge: null, paddle: null });
  });

  it('Paddle configuré : forme attendue par le site (mêmes clés qu’avant, « charge » toujours null)', () => {
    configure({ ...LEGACY, ...PADDLE });
    const online = subscriptions().onlinePayment(settings('USD'));
    expect(online).toEqual({
      enabled: true, provider: 'paddle', mode: 'sandbox', methods: ['card'], charge: null, reason: null,
      paddle: { clientToken: PADDLE.PADDLE_CLIENT_TOKEN, environment: 'sandbox', taxMode: 'external' },
    });
    // Aucun secret, aucune trace de l'ancien prestataire dans ce qui part vers le navigateur.
    const text = JSON.stringify(online);
    expect(text).not.toContain(PADDLE.PADDLE_API_KEY);
    expect(text).not.toContain(PADDLE.PADDLE_WEBHOOK_SECRET);
    expect(text).not.toMatch(/flouci|ancien-jeton|3\.1/i);
    // Le dinar n'est pas encaissé par Paddle : indisponible, avec le motif — jamais de conversion.
    expect(subscriptions().onlinePayment(settings('TND'))).toEqual({ enabled: false, provider: 'paddle', mode: 'sandbox', methods: ['card'], charge: null, reason: 'CURRENCY_UNSUPPORTED', paddle: null });
    configure({ ...PADDLE, PADDLE_TAX_MODE: 'internal' });
    expect(subscriptions().onlinePayment(settings('EUR')).paddle).toEqual({ clientToken: PADDLE.PADDLE_CLIENT_TOKEN, environment: 'sandbox', taxMode: 'internal' });
  });

  it('rapport de sécurité : seul l’état de Paddle est relevé', async () => {
    const deps = { mail: { isConfigured: () => true }, paddle: new PaddleGatewayService(), users: { count: async () => 0 } as any };
    configure(LEGACY);
    let facts = await buildSecurityFacts(deps);
    expect(facts.gateway).toEqual({ provider: 'paddle', configured: false, mode: 'sandbox' });
    expect(securityChecks(facts).find((c) => c.key === 'payments')).toMatchObject({ ok: false, level: 'warn', message: expect.stringMatching(/^Paddle n’est pas configuré/) });
    configure({ ...LEGACY, ...PADDLE });
    facts = await buildSecurityFacts(deps);
    expect(facts.gateway).toEqual({ provider: 'paddle', configured: true, mode: 'sandbox' });
    expect(securityChecks(facts).find((c) => c.key === 'payments')).toMatchObject({ ok: false, level: 'warn', message: expect.stringMatching(/^Paddle est en bac à sable/) });
    expect(JSON.stringify(facts)).not.toMatch(/flouci|ancien-jeton/i);
  });

  it('l’historique reste reconnu : « flouci » n’est plus qu’une valeur de l’historique des paiements', () => {
    expect(LEGACY_FLOUCI_PROVIDER).toBe('flouci');
    // Les états « non abouti » restent ceux que l'historique du client et les compteurs ignorent.
    expect(OPEN_ONLINE_STATUSES).toEqual(['initiated', 'expired']);
  });
});

describe('réglages : ancien moyen de paiement « flouci » encore enregistré en base', () => {
  /** Fausse base réduite à la ligne des réglages : ce que contient une installation d'avant le retrait. */
  function setup(stored: unknown) {
    const row: Record<string, any> = { id: 1, currency: 'USD', manualPayments: true, paymentMethods: stored };
    const repo = {
      findOne: async () => ({ ...row, paymentMethods: Array.isArray(row.paymentMethods) ? [...row.paymentMethods] : row.paymentMethods }),
      update: async (_where: unknown, patch: Record<string, any>) => { Object.assign(row, patch); },
    };
    const ds = { getRepository: () => repo, query: async () => [] };
    return { row, service: new SaasSettingsService(ds as any, { isConfigured: () => false } as any) };
  }

  it('lu : « flouci » est ignoré, les autres moyens sont gardés dans l’ordre, la ligne en base n’est pas réécrite', async () => {
    const { row, service } = setup(['bank_transfer', 'd17', 'flouci', 'cheque', 'cash']);
    expect((await service.get(true)).paymentMethods).toEqual(['bank_transfer', 'd17', 'cheque', 'cash']);
    expect((await service.get()).paymentMethods).toEqual(['bank_transfer', 'd17', 'cheque', 'cash']); // depuis le cache aussi
    expect(row.paymentMethods).toEqual(['bank_transfer', 'd17', 'flouci', 'cheque', 'cash']);
    expect((await setup(['flouci']).service.get(true)).paymentMethods).toEqual([]);
    expect((await setup(null).service.get(true)).paymentMethods).toBeNull();
  });

  it('enregistré : un autre réglage se modifie sans erreur, et la liste renvoyée reste sans « flouci »', async () => {
    const { row, service } = setup(['bank_transfer', 'flouci']);
    const out = await service.update({ trialHours: 48 });
    expect(out.paymentMethods).toEqual(['bank_transfer']);
    expect(row.trialHours).toBe(48);
    expect(row.paymentMethods).toEqual(['bank_transfer', 'flouci']); // aucune réécriture cachée de l'historique des réglages
  });

  it('enregistré avec « flouci » dans la liste : ignoré (pas d’erreur 400), le reste est gardé ; un moyen vraiment inconnu reste refusé', async () => {
    const { row, service } = setup(['bank_transfer', 'd17', 'flouci', 'cheque', 'cash']);
    const out = await service.update({ paymentMethods: ['bank_transfer', 'flouci', 'cash', 'flouci', 'cash'] });
    expect(out.paymentMethods).toEqual(['bank_transfer', 'cash']);
    expect(row.paymentMethods).toEqual(['bank_transfer', 'cash']);
    await expect(service.update({ paymentMethods: ['bank_transfer', 'inconnu'] })).rejects.toThrow(/Moyen de paiement inconnu : inconnu/);
    await expect(service.update({ paymentMethods: ['flouci'] })).resolves.toMatchObject({ paymentMethods: [] });
  });
});

describe('code source : plus aucune trace active de l’ancien prestataire', () => {
  const SRC = join(__dirname, '..', '..', 'src');
  const files: string[] = [];
  const walk = (dir: string) => {
    for (const name of readdirSync(dir)) {
      const path = join(dir, name);
      if (statSync(path).isDirectory()) walk(path);
      else if (name.endsWith('.ts')) files.push(path);
    }
  };
  walk(SRC);
  const rel = (path: string) => relative(SRC, path).split(sep).join('/');
  // Les migrations déjà exécutées en production ne se modifient pas : leurs commentaires restent ce qu'ils étaient.
  const live = files.filter((f) => !rel(f).startsWith('database/migrations/'));

  it('la passerelle Flouci n’existe plus', () => {
    expect(existsSync(join(SRC, 'modules', 'saas', 'payment-gateway.service.ts'))).toBe(false);
    expect(live.length).toBeGreaterThan(100);
  });

  it('aucune variable FLOUCI_* ni ONLINE_PAYMENT_PROVIDER n’est lue (ni même citée)', () => {
    const hits = live.filter((f) => /FLOUCI_|ONLINE_PAYMENT_PROVIDER/.test(readFileSync(f, 'utf8'))).map(rel);
    expect(hits).toEqual([]);
  });

  it('« flouci » ne subsiste que là où l’historique ou les données des sociétés l’exigent', () => {
    const hits = live.filter((f) => /flouci/i.test(readFileSync(f, 'utf8'))).map(rel).sort();
    expect(hits).toEqual([
      'common/import-utils.ts', // mode de règlement que les SOCIÉTÉS saisissent pour leurs propres ventes (données métier)
      'modules/saas/entities/saas.entity.ts', // commentaires : valeurs présentes dans l'historique des paiements
      'modules/saas/saas-defaults.ts', // LEGACY_PAYMENT_METHODS : ancien moyen ignoré dans les réglages enregistrés
      'modules/saas/subscription.service.ts', // LEGACY_FLOUCI_PROVIDER : anciennes pages de paiement refermées par le balayage
    ]);
  });

  it('aucune route ni aucun appel vers l’ancien prestataire', () => {
    const hits = live.filter((f) => /payments\/flouci|flouci\.com|X-Flouci|generate_payment|verify_payment/i.test(readFileSync(f, 'utf8'))).map(rel);
    expect(hits).toEqual([]);
  });
});
