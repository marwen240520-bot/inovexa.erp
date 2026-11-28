import { Injectable, Logger } from '@nestjs/common';
import { createHmac, timingSafeEqual } from 'crypto';

/**
 * Paiement en ligne — prestataire unique : Paddle Billing (paddle.com), « marchand officiel » (merchant of record) : c'est
 * Paddle qui encaisse le client, calcule et reverse la taxe de son pays, et émet la facture. Le client paie dans la
 * fenêtre sécurisée de Paddle (carte bancaire, PayPal, Apple Pay, Google Pay… selon le pays).
 *
 * Principe (API Paddle Billing, documentation : https://developer.paddle.com) :
 *  1. le serveur crée le client, le produit et le prix Paddle s'ils n'existent pas, puis une TRANSACTION pour ce prix
 *     (POST /transactions) : le navigateur ne reçoit que l'identifiant de la transaction (txn_…) ;
 *  2. le navigateur ouvre la fenêtre de paiement de Paddle (Paddle.js, jeton public côté client) pour cette transaction ;
 *  3. Paddle notifie le serveur (POST …/public/payments/paddle/webhook), requête signée par l'en-tête Paddle-Signature :
 *     SEULE la notification « transaction.completed », signature vérifiée, ouvre ou prolonge un abonnement.
 *
 * ⚠️  BAC À SABLE UNIQUEMENT. Ce service refuse toute clé ou tout jeton de production (pdl_live_…, live_…) et n'appelle
 *     que https://sandbox-api.paddle.com : aucun paiement réel ne peut partir d'ici. Le passage en production est une
 *     décision à part, qui demandera une modification explicite de ce fichier.
 *
 * Configuration (variables d'environnement du serveur de l'API — jamais dans la base, le code ou le site) :
 *   PADDLE_ENV               « sandbox » (seule valeur acceptée ; toute autre valeur désactive Paddle)
 *   PADDLE_API_KEY           clé d'API du bac à sable (pdl_sdbx_apikey_…) — SECRET
 *   PADDLE_WEBHOOK_SECRET    clé secrète de la destination de notification (pdl_ntfset_…) — SECRET
 *   PADDLE_CLIENT_TOKEN      jeton côté client du bac à sable (test_…) — public par nature, remis au navigateur par l'API
 *   PADDLE_TAX_MODE          facultatif — « external » (par défaut : la taxe du pays du client s'ajoute au prix hors taxes),
 *                            « internal » (taxe comprise dans le prix) ou « account_setting » (réglage du compte Paddle)
 *   PADDLE_TAX_CATEGORY      facultatif — catégorie fiscale des produits créés (« saas » par défaut)
 *   PADDLE_WEBHOOK_TOLERANCE_S  facultatif — ancienneté maximale d'une notification signée, en secondes (30 par défaut)
 *   PADDLE_API_URL           facultatif — tests automatisés seulement (adresse locale 127.0.0.1 / localhost)
 */

export const PADDLE_PROVIDER = 'paddle';
export const PADDLE_SANDBOX_URL = 'https://sandbox-api.paddle.com';
const TIMEOUT_MS = 15_000;

/** Devises que Paddle sait encaisser, avec le nombre de décimales de leur plus petite unité. Le dinar n'en fait pas partie. */
export const PADDLE_CURRENCIES: Record<string, number> = {
  USD: 2, EUR: 2, GBP: 2, ARS: 2, AUD: 2, BRL: 2, CAD: 2, CHF: 2, CLP: 0, CNY: 2, COP: 2, CZK: 2, DKK: 2, HKD: 2, HUF: 2, ILS: 2, INR: 2,
  JPY: 0, KRW: 0, MXN: 2, NOK: 2, NZD: 2, PEN: 2, PLN: 2, SEK: 2, SGD: 2, THB: 2, TRY: 2, TWD: 2, UAH: 2, VND: 0, ZAR: 2,
};

/** Remplaçable dans les tests : l'appel réseau vers Paddle. */
export const paddleDeps = {
  fetch: (url: string, init: RequestInit): Promise<Response> => fetch(url, init),
};

export class PaddleError extends Error {
  constructor(message: string, readonly status: number | null = null, readonly code: string | null = null) {
    super(message);
  }
}

export type PaddleTaxMode = 'external' | 'internal' | 'account_setting';

export interface PaddleInfo {
  provider: 'paddle';
  configured: boolean;
  mode: 'sandbox';
  /** Pourquoi Paddle n'est pas utilisable (codes stables, affichés à l'administrateur — jamais de secret). */
  problems: string[];
}

/** 29 USD → « 2900 » ; 3000 JPY → « 3000 ». */
export function toPaddleAmount(amount: number, currency: string): string {
  const digits = PADDLE_CURRENCIES[String(currency || '').toUpperCase()] ?? 2;
  return String(Math.round(Number(amount) * 10 ** digits));
}

/** « 2900 » USD → 29 ; valeur illisible → null. */
export function fromPaddleAmount(minor: unknown, currency: string): number | null {
  if (minor === null || minor === undefined || minor === '' || !/^-?\d+$/.test(String(minor))) return null;
  const digits = PADDLE_CURRENCIES[String(currency || '').toUpperCase()] ?? 2;
  return Number(minor) / 10 ** digits;
}

@Injectable()
export class PaddleGatewayService {
  private readonly logger = new Logger('PaddleGateway');

  // ───────────── Configuration (lue à chaque appel : une variable changée sur l'hébergeur s'applique au redémarrage) ─────────────

  private apiKey(): string {
    return (process.env.PADDLE_API_KEY || '').trim();
  }

  private webhookSecret(): string {
    return (process.env.PADDLE_WEBHOOK_SECRET || '').trim();
  }

  /** Jeton côté client (public par nature) : null s'il est absent ou s'il n'est pas un jeton du bac à sable. */
  clientToken(): string | null {
    const token = (process.env.PADDLE_CLIENT_TOKEN || '').trim();
    return /^test_[A-Za-z0-9]{10,60}$/.test(token) ? token : null;
  }

  mode(): 'sandbox' {
    return 'sandbox';
  }

  taxMode(): PaddleTaxMode {
    const raw = (process.env.PADDLE_TAX_MODE || '').trim().toLowerCase();
    return raw === 'internal' || raw === 'account_setting' ? raw : 'external';
  }

  private taxCategory(): string {
    const raw = (process.env.PADDLE_TAX_CATEGORY || '').trim().toLowerCase();
    return /^[a-z-]{3,40}$/.test(raw) ? raw : 'saas';
  }

  private tolerance(): number {
    const raw = Number((process.env.PADDLE_WEBHOOK_TOLERANCE_S || '').trim());
    return Number.isFinite(raw) && raw >= 5 && raw <= 3600 ? raw : 30;
  }

  private baseUrl(): string {
    // Seule une adresse locale peut remplacer celle du bac à sable (faux Paddle des tests) : jamais l'API de production.
    const custom = (process.env.PADDLE_API_URL || '').trim().replace(/\/+$/, '');
    if (custom) {
      try {
        const host = new URL(custom).hostname;
        if (host === '127.0.0.1' || host === 'localhost') return custom;
      } catch { /* adresse invalide : ignorée */ }
      this.logger.warn('PADDLE_API_URL ignorée : seule une adresse locale (tests) est acceptée.');
    }
    return PADDLE_SANDBOX_URL;
  }

  /** Ce qui empêche d'utiliser Paddle, en codes stables. Liste vide = prêt. */
  problems(): string[] {
    const out: string[] = [];
    const env = (process.env.PADDLE_ENV || 'sandbox').trim().toLowerCase();
    if (env !== 'sandbox') out.push('ENV_NOT_SANDBOX');
    const key = this.apiKey();
    if (!key) out.push('API_KEY_MISSING');
    else if (/^pdl_live_/i.test(key)) out.push('API_KEY_LIVE');
    else if (!/^pdl_sdbx_apikey_[A-Za-z0-9_]{10,80}$/.test(key)) out.push('API_KEY_NOT_SANDBOX');
    if (!this.webhookSecret()) out.push('WEBHOOK_SECRET_MISSING');
    const token = (process.env.PADDLE_CLIENT_TOKEN || '').trim();
    if (!token) out.push('CLIENT_TOKEN_MISSING');
    else if (/^live_/i.test(token)) out.push('CLIENT_TOKEN_LIVE');
    else if (!this.clientToken()) out.push('CLIENT_TOKEN_INVALID');
    return out;
  }

  isConfigured(): boolean {
    return this.problems().length === 0;
  }

  info(): PaddleInfo {
    const problems = this.problems();
    return { provider: 'paddle', configured: problems.length === 0, mode: 'sandbox', problems };
  }

  supportsCurrency(currency: string): boolean {
    return Object.prototype.hasOwnProperty.call(PADDLE_CURRENCIES, String(currency || '').toUpperCase());
  }

  // ───────────── Appels à l'API ─────────────

  private async call(method: 'GET' | 'POST' | 'PATCH', path: string, body?: unknown): Promise<any> {
    if (!this.isConfigured()) throw new PaddleError('Paddle n’est pas configuré.');
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
    let res: Response;
    try {
      res = await paddleDeps.fetch(`${this.baseUrl()}${path}`, {
        method,
        headers: { Authorization: `Bearer ${this.apiKey()}`, Accept: 'application/json', 'Paddle-Version': '1', ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}) },
        body: body !== undefined ? JSON.stringify(body) : undefined,
        signal: controller.signal,
      });
    } catch (e: any) {
      throw new PaddleError(e?.name === 'AbortError' ? 'Paddle ne répond pas (délai dépassé).' : `Paddle injoignable : ${e?.message || e}`);
    } finally {
      clearTimeout(timer);
    }
    const raw = await res.text().catch(() => '');
    let data: any = null;
    try { data = raw ? JSON.parse(raw) : null; } catch { data = null; }
    if (!res.ok) {
      // Le détail (clé refusée, champ invalide…) va dans le journal du serveur, jamais chez le client.
      const code = data?.error?.code ? String(data.error.code) : null;
      const detail = data?.error?.detail || raw.slice(0, 200);
      throw new PaddleError(`Paddle a répondu ${res.status}${code ? ` (${code})` : ''}${detail ? ` : ${String(detail).slice(0, 300)}` : ''}`, res.status, code);
    }
    return data?.data ?? null;
  }

  /** Test de connexion pour l'administrateur : la clé est-elle acceptée par le bac à sable ? Ne renvoie jamais la clé. */
  async probe(): Promise<{ configured: boolean; reachable: boolean | null; keyAccepted: boolean | null; message: string }> {
    const problems = this.problems();
    if (problems.length) return { configured: false, reachable: null, keyAccepted: null, message: `Paddle n’est pas configuré (${problems.join(', ')}).` };
    try {
      await this.call('GET', '/event-types');
      return { configured: true, reachable: true, keyAccepted: true, message: 'Clé acceptée par Paddle (bac à sable : aucun paiement réel).' };
    } catch (e: any) {
      const status = e instanceof PaddleError ? e.status : null;
      if (status === null) return { configured: true, reachable: false, keyAccepted: null, message: String(e?.message || e).slice(0, 200) };
      if (status === 401 || status === 403) return { configured: true, reachable: true, keyAccepted: false, message: 'Paddle refuse la clé : vérifiez PADDLE_API_KEY (clé du bac à sable, non révoquée).' };
      return { configured: true, reachable: true, keyAccepted: null, message: `Paddle répond par une erreur (${status}) : réessayez dans quelques minutes.` };
    }
  }

  /** Crée le client Paddle (ou retrouve celui qui porte déjà cette adresse email). Renvoie ctm_… */
  async ensureCustomer(input: { email: string; name?: string | null; ownerId: number }): Promise<string> {
    const email = String(input.email || '').trim().toLowerCase();
    try {
      const created = await this.call('POST', '/customers', { email, ...(input.name ? { name: String(input.name).slice(0, 200) } : {}), custom_data: { inovexa_owner: String(input.ownerId) } });
      return this.id(created?.id, 'ctm');
    } catch (e: any) {
      if (!(e instanceof PaddleError) || e.status !== 409) throw e;
      const list = await this.call('GET', `/customers?email=${encodeURIComponent(email)}&per_page=5`);
      const found = Array.isArray(list) ? list.find((c: any) => String(c?.email || '').toLowerCase() === email) : null;
      if (!found) throw e;
      return this.id(found.id, 'ctm');
    }
  }

  /** Produit Paddle d'une formule : retrouvé par son code (custom_data), sinon créé. Renvoie pro_… */
  async ensureProduct(plan: { code: string; name: string; description?: string | null }): Promise<string> {
    const list = await this.call('GET', '/products?status=active&per_page=200');
    const found = Array.isArray(list) ? list.find((p: any) => p?.custom_data?.inovexa_plan === plan.code) : null;
    if (found) return this.id(found.id, 'pro');
    const created = await this.call('POST', '/products', {
      name: `Inovexa ERP — ${plan.name}`.slice(0, 200),
      ...(plan.description ? { description: String(plan.description).slice(0, 2000) } : {}),
      tax_category: this.taxCategory(),
      custom_data: { inovexa_plan: plan.code },
    });
    return this.id(created?.id, 'pro');
  }

  /** Prix récurrent d'une formule (mensuel ou annuel) pour un montant donné : retrouvé à l'identique, sinon créé. Renvoie pri_… */
  async ensurePrice(input: { productId: string; planCode: string; planName: string; cycle: 'monthly' | 'annual'; amount: number; currency: string }): Promise<string> {
    const currency = input.currency.toUpperCase();
    const amount = toPaddleAmount(input.amount, currency);
    const interval = input.cycle === 'annual' ? 'year' : 'month';
    const taxMode = this.taxMode();
    const list = await this.call('GET', `/prices?product_id=${encodeURIComponent(input.productId)}&status=active&per_page=200`);
    const found = Array.isArray(list)
      ? list.find((p: any) => p?.unit_price?.amount === amount && p?.unit_price?.currency_code === currency && p?.billing_cycle?.interval === interval
        && Number(p?.billing_cycle?.frequency) === 1 && p?.tax_mode === taxMode && !p?.trial_period)
      : null;
    if (found) return this.id(found.id, 'pri');
    const created = await this.call('POST', '/prices', {
      product_id: input.productId,
      description: `${input.planName} — ${input.cycle === 'annual' ? 'annual' : 'monthly'}`.slice(0, 200),
      name: input.cycle === 'annual' ? 'Annual' : 'Monthly',
      unit_price: { amount, currency_code: currency },
      billing_cycle: { interval, frequency: 1 },
      tax_mode: taxMode,
      // Un abonnement = une société : la quantité ne se modifie pas dans la fenêtre de paiement.
      quantity: { minimum: 1, maximum: 1 },
      custom_data: { inovexa_plan: input.planCode, inovexa_cycle: input.cycle },
    });
    return this.id(created?.id, 'pri');
  }

  /** Ouvre une transaction pour UN prix (créée par le serveur : le navigateur ne choisit ni le prix ni le client). */
  async createTransaction(input: { customerId: string; priceId: string; customData: Record<string, string> }): Promise<{ id: string; status: string; checkoutUrl: string | null }> {
    const txn = await this.call('POST', '/transactions', {
      items: [{ price_id: input.priceId, quantity: 1 }],
      customer_id: input.customerId,
      collection_mode: 'automatic',
      custom_data: input.customData,
    });
    const url = typeof txn?.checkout?.url === 'string' && /^https?:\/\//i.test(txn.checkout.url) ? String(txn.checkout.url).slice(0, 500) : null;
    return { id: this.id(txn?.id, 'txn'), status: String(txn?.status || ''), checkoutUrl: url };
  }

  async getSubscription(subscriptionId: string): Promise<any> {
    return this.call('GET', `/subscriptions/${encodeURIComponent(this.id(subscriptionId, 'sub'))}`);
  }

  /** Résilie : à la fin de la période payée (par défaut) ou tout de suite. Renvoie l'abonnement tel que Paddle le voit ensuite. */
  async cancelSubscription(subscriptionId: string, when: 'next_billing_period' | 'immediately'): Promise<any> {
    return this.call('POST', `/subscriptions/${encodeURIComponent(this.id(subscriptionId, 'sub'))}/cancel`, { effective_from: when });
  }

  /** Met en pause les prélèvements à partir de la prochaine échéance (compte suspendu par l'administrateur). */
  async pauseSubscription(subscriptionId: string): Promise<any> {
    return this.call('POST', `/subscriptions/${encodeURIComponent(this.id(subscriptionId, 'sub'))}/pause`, { effective_from: 'next_billing_period' });
  }

  async resumeSubscription(subscriptionId: string): Promise<any> {
    return this.call('POST', `/subscriptions/${encodeURIComponent(this.id(subscriptionId, 'sub'))}/resume`, { effective_from: 'immediately' });
  }

  /** Retire un changement programmé (résiliation ou pause à venir) : l'abonnement continue normalement. */
  async clearScheduledChange(subscriptionId: string): Promise<any> {
    return this.call('PATCH', `/subscriptions/${encodeURIComponent(this.id(subscriptionId, 'sub'))}`, { scheduled_change: null });
  }

  /** Demande le remboursement intégral d'une transaction. Le remboursement n'est effectif qu'une fois approuvé par Paddle (notification adjustment.updated). */
  async createFullRefund(transactionId: string, reason: string): Promise<{ id: string; status: string }> {
    const adj = await this.call('POST', '/adjustments', { action: 'refund', type: 'full', transaction_id: this.id(transactionId, 'txn'), reason: (reason || 'Refund requested by the administrator').slice(0, 250) });
    return { id: this.id(adj?.id, 'adj'), status: String(adj?.status || '') };
  }

  /** Lien vers l'espace client hébergé par Paddle (moyen de paiement, factures, résiliation), valable pour ce client seulement. */
  async portalUrl(customerId: string, subscriptionIds: string[]): Promise<string> {
    const session = await this.call('POST', `/customers/${encodeURIComponent(this.id(customerId, 'ctm'))}/portal-sessions`, subscriptionIds.length ? { subscription_ids: subscriptionIds.map((s) => this.id(s, 'sub')) } : {});
    const url = String(session?.urls?.general?.overview || '');
    if (!/^https:\/\//i.test(url)) throw new PaddleError('Réponse inattendue de Paddle (lien de l’espace client absent).');
    return url;
  }

  /** Notifications que Paddle n'a pas réussi à livrer (toutes les tentatives épuisées) depuis `since`. */
  async failedNotifications(since: Date): Promise<Array<{ id: string; type: string; eventId: string | null }>> {
    const list = await this.call('GET', `/notifications?status=failed&from=${encodeURIComponent(since.toISOString())}&per_page=50`);
    return (Array.isArray(list) ? list : []).filter((n: any) => /^ntf_[a-z\d]{20,40}$/.test(String(n?.id || '')) && n?.origin !== 'replay').map((n: any) => ({ id: String(n.id), type: String(n?.type || ''), eventId: typeof n?.payload?.event_id === 'string' ? n.payload.event_id : null }));
  }

  /** Demande à Paddle de renvoyer une notification : elle repasse par la route signée, comme la première fois. */
  async replayNotification(notificationId: string): Promise<void> {
    await this.call('POST', `/notifications/${encodeURIComponent(this.id(notificationId, 'ntf'))}/replay`);
  }

  private id(value: unknown, prefix: string): string {
    const s = String(value || '');
    if (!new RegExp(`^${prefix}_[a-z\\d]{20,40}$`).test(s)) throw new PaddleError(`Identifiant Paddle inattendu (${prefix}_…).`);
    return s;
  }

  // ───────────── Notifications ─────────────

  /**
   * Vérifie la signature d'une notification Paddle (en-tête Paddle-Signature: ts=<horodatage>;h1=<HMAC-SHA256 hexadécimal>).
   * Message signé : « <ts>:<corps brut de la requête> », clé : la clé secrète de la destination de notification.
   * Le corps doit être celui reçu, octet pour octet (jamais le JSON relu puis réécrit). Refusée si trop ancienne.
   */
  verifyWebhook(rawBody: Buffer | string | undefined | null, header: string | undefined | null, nowMs = Date.now()): boolean {
    const secret = this.webhookSecret();
    if (!secret || !header || rawBody === undefined || rawBody === null) return false;
    let ts = '';
    const signatures: string[] = [];
    for (const piece of String(header).split(';')) {
      const at = piece.indexOf('=');
      if (at <= 0) continue;
      const key = piece.slice(0, at).trim();
      const value = piece.slice(at + 1).trim();
      if (key === 'ts') ts = value;
      else if (key === 'h1') signatures.push(value.toLowerCase());
    }
    if (!/^\d{9,11}$/.test(ts) || !signatures.length) return false;
    if (Math.abs(Math.floor(nowMs / 1000) - Number(ts)) > this.tolerance()) return false;
    const body = Buffer.isBuffer(rawBody) ? rawBody : Buffer.from(String(rawBody), 'utf8');
    const expected = createHmac('sha256', secret).update(Buffer.concat([Buffer.from(`${ts}:`, 'utf8'), body])).digest();
    // Plusieurs h1 peuvent coexister pendant le renouvellement d'une clé : une seule signature juste suffit.
    return signatures.some((given) => /^[0-9a-f]{64}$/.test(given) && timingSafeEqual(expected, Buffer.from(given, 'hex')));
  }
}
