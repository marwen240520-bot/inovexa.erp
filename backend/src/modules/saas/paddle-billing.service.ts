import {
  BadGatewayException, BadRequestException, ConflictException, ForbiddenException, HttpException, Injectable, Logger, NotFoundException, OnModuleInit,
  ServiceUnavailableException, UnauthorizedException,
} from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource, EntityManager, In, IsNull } from 'typeorm';
import { User } from '../users/entities/user.entity';
import { MailService } from '../../common/mail/mail.service';
import { pickMailLang } from '../../common/mail/auth-mails';
import { renewalFailedMail, renewalStoppedMail } from '../../common/mail/billing-mails';
import { AuditService } from '../../common/audit/audit.service';
import { allowedOrigins, apiPublicUrl, frontendUrl, isPublicHttps } from '../../common/origins';
import { Plan, PlatformSettings, SubscriptionPayment } from './entities/saas.entity';
import { PaddleSubscription, PaymentWebhookEvent } from './entities/paddle.entity';
import { SaasSettingsService } from './saas-settings.service';
import { SubscriptionService } from './subscription.service';
import { PADDLE_CURRENCIES, PADDLE_PROVIDER, PaddleError, PaddleGatewayService, fromPaddleAmount } from './paddle-gateway.service';

const HOUR = 3_600_000;
/** Durée pendant laquelle une transaction ouverte est reprise au lieu d'en créer une autre. */
const CHECKOUT_MINUTES = 60;
const CHECKOUTS_PER_HOUR = 12;
/** États Paddle d'un abonnement qui continue (ou peut reprendre) de prélever. */
const LIVE_STATUSES = ['active', 'trialing', 'past_due', 'paused'];
/** Origines d'une transaction qui ouvrent une période d'abonnement : première souscription et renouvellement automatique. */
const PERIOD_ORIGINS = ['web', 'api', 'subscription_recurring'];
const WEBHOOK_PATH = '/public/payments/paddle/webhook';
const round2 = (n: number) => Math.round(n * 100) / 100;
const round3 = (n: number) => Math.round(n * 1000) / 1000;
const asDate = (v: unknown): Date | null => {
  if (!v) return null;
  const d = new Date(String(v));
  return Number.isNaN(d.getTime()) ? null : d;
};
/** Résultat d'un UPDATE … RETURNING : selon le pilote, les lignes seules ou [lignes, nombre]. */
const returnedRows = (res: any): any[] => (Array.isArray(res) && Array.isArray(res[0]) ? res[0] : Array.isArray(res) ? res : []);

const PROBLEM_TEXT: Record<string, string> = {
  ENV_NOT_SANDBOX: 'PADDLE_ENV doit valoir « sandbox » : le paiement réel par Paddle n’est pas activé dans cette version.',
  API_KEY_MISSING: 'PADDLE_API_KEY n’est pas définie sur le serveur de l’API.',
  API_KEY_LIVE: 'PADDLE_API_KEY est une clé de PRODUCTION (pdl_live_…) : elle est refusée. Mettez la clé du bac à sable (pdl_sdbx_apikey_…).',
  API_KEY_NOT_SANDBOX: 'PADDLE_API_KEY n’est pas une clé du bac à sable au format pdl_sdbx_apikey_… (créez-en une dans Paddle › Developer tools › Authentication).',
  WEBHOOK_SECRET_MISSING: 'PADDLE_WEBHOOK_SECRET n’est pas définie : sans elle, aucune notification de Paddle n’est acceptée et aucun paiement n’ouvre d’abonnement.',
  CLIENT_TOKEN_MISSING: 'PADDLE_CLIENT_TOKEN n’est pas défini : la fenêtre de paiement ne peut pas s’ouvrir.',
  CLIENT_TOKEN_LIVE: 'PADDLE_CLIENT_TOKEN est un jeton de PRODUCTION (live_…) : il est refusé. Mettez le jeton du bac à sable (test_…).',
  CLIENT_TOKEN_INVALID: 'PADDLE_CLIENT_TOKEN n’a pas le format d’un jeton du bac à sable (test_…).',
};

export interface PaddleSummary {
  status: string;
  planCode: string | null;
  billingCycle: string | null;
  nextBilledAt: Date | null;
  currentPeriodEnd: Date | null;
  /** cancel | pause | resume programmé chez Paddle, et sa date. */
  scheduledAction: string | null;
  scheduledAt: Date | null;
  canceledAt: Date | null;
  /** true : un renouvellement automatique est en cours (ou en pause) — un nouveau paiement créerait un second abonnement. */
  live: boolean;
  /** true : l'espace client de Paddle peut être ouvert pour ce compte. */
  portal: boolean;
}

/**
 * Abonnements payés par Paddle : ouverture du paiement, traitement des notifications signées, renouvellements,
 * résiliation, pause, remboursements. Règle de base : RIEN n'ouvre ni ne prolonge un abonnement en dehors d'une
 * notification « transaction.completed » dont la signature a été vérifiée — ni le retour du navigateur, ni une lecture
 * de l'API. Chaque notification n'est traitée qu'une fois (journal payment_webhook_events), et chaque transaction ne
 * peut donner qu'un paiement (index unique en base).
 */
@Injectable()
export class PaddleBillingService implements OnModuleInit {
  private readonly logger = new Logger('PaddleBilling');
  /** Notifications déjà redemandées à Paddle par ce processus (évite de redemander la même à chaque balayage). */
  private readonly replayed = new Map<string, number>();

  constructor(
    @InjectDataSource() private readonly ds: DataSource,
    private readonly settings: SaasSettingsService,
    private readonly subscriptions: SubscriptionService,
    private readonly gateway: PaddleGatewayService,
    private readonly audit: AuditService,
    private readonly mail: MailService,
  ) {}

  onModuleInit() {
    this.subscriptions.addSweepHook((now) => this.reconcile(now));
  }

  /** Paddle est-il le prestataire du bouton « Payer », et utilisable ? */
  active(): boolean {
    return this.subscriptions.onlineProvider() === 'paddle' && this.gateway.isConfigured();
  }

  // ───────────── Ouverture du paiement ─────────────

  /** Abonnement Paddle en cours (ou en pause) de ce compte, le plus récent ; null s'il n'y en a pas. */
  async liveSubscription(ownerId: number, em?: EntityManager): Promise<PaddleSubscription | null> {
    return (em || this.ds.manager).getRepository(PaddleSubscription).findOne({ where: { userId: ownerId, status: In(LIVE_STATUSES) }, order: { id: 'DESC' } });
  }

  /** Ce que la page Abonnement affiche du renouvellement automatique ; null si ce compte n'a jamais eu d'abonnement Paddle. */
  async summary(ownerId: number): Promise<PaddleSummary | null> {
    const repo = this.ds.getRepository(PaddleSubscription);
    const row = (await this.liveSubscription(ownerId)) || (await repo.findOne({ where: { userId: ownerId }, order: { id: 'DESC' } }));
    if (!row) return null;
    return {
      status: row.status, planCode: row.planCode, billingCycle: row.billingCycle, nextBilledAt: row.nextBilledAt, currentPeriodEnd: row.currentPeriodEnd,
      scheduledAction: row.scheduledAction, scheduledAt: row.scheduledAt, canceledAt: row.canceledAt,
      live: LIVE_STATUSES.includes(row.status), portal: !!row.customerId && this.gateway.isConfigured(),
    };
  }

  /** Produit et prix Paddle de la formule pour cette périodicité et ce montant : repris s'ils existent, créés sinon. */
  private async catalogPrice(plan: Plan, cycle: 'monthly' | 'annual', amount: number, currency: string): Promise<string> {
    const taxMode = this.gateway.taxMode();
    const known = plan.paddlePrices?.[cycle];
    if (plan.paddleProductId && known && known.amount === amount && known.currency === currency && (known.taxMode || 'external') === taxMode) return known.id;
    const productId = plan.paddleProductId || (await this.gateway.ensureProduct(plan));
    const priceId = await this.gateway.ensurePrice({ productId, planCode: plan.code, planName: plan.name, cycle, amount, currency });
    const prices = { ...(plan.paddlePrices || {}), [cycle]: { id: priceId, amount, currency, taxMode } };
    await this.ds.getRepository(Plan).update({ id: plan.id }, { paddleProductId: productId, paddlePrices: prices });
    plan.paddleProductId = productId;
    plan.paddlePrices = prices;
    return priceId;
  }

  /**
   * Le client choisit sa formule et clique « Payer » : le prix vient de la formule enregistrée sur le serveur, la
   * transaction est créée chez Paddle par le serveur, et le navigateur ne reçoit que son identifiant pour ouvrir la
   * fenêtre de paiement. Rien n'est activé ici.
   */
  async startCheckout(ownerId: number, dto: { planCode?: string; billingCycle?: string }, ctx: { actorId: number }) {
    const settings = await this.settings.get();
    const owner = await this.subscriptions.owner(ownerId);
    if (owner.accountStatus === 'SUSPENDED' || owner.isActive === false) throw new ForbiddenException('Votre compte est suspendu : contactez le support.');
    const plan = await this.ds.getRepository(Plan).findOne({ where: { code: String(dto.planCode || '') } });
    if (!plan || !plan.isActive || !plan.isPublic) throw new BadRequestException('Formule indisponible.');
    const cycle = dto.billingCycle === 'annual' ? 'annual' : 'monthly';
    const price = cycle === 'annual' ? plan.priceAnnual : plan.priceMonthly;
    if (price === null || price === undefined) throw new BadRequestException('Cette formule est sur devis : elle ne peut pas être souscrite en ligne.');
    const online = this.subscriptions.onlinePayment(settings);
    if (online.provider !== PADDLE_PROVIDER || !online.enabled) {
      throw new ServiceUnavailableException({ statusCode: 503, error: 'Service Unavailable', code: 'ONLINE_PAYMENT_UNAVAILABLE', message: 'Le paiement en ligne est en cours d’activation. Réessayez un peu plus tard.' });
    }
    const currency = String(settings.currency || '').toUpperCase();
    const unit = 10 ** (PADDLE_CURRENCIES[currency] ?? 2);
    const amount = Math.round(Number(price) * unit) / unit;
    if (!(amount > 0)) throw new BadRequestException('Cette formule est gratuite : il n’y a rien à payer.');

    // Un abonnement Paddle se renouvelle seul : en payer un second ferait prélever le client deux fois.
    if (await this.liveSubscription(owner.id)) {
      throw new ConflictException({ statusCode: 409, error: 'Conflict', code: 'SUBSCRIPTION_ACTIVE', message: 'Votre abonnement est déjà en cours et se renouvelle automatiquement. Utilisez « Gérer mon abonnement » pour le modifier.' });
    }

    const repo = this.ds.getRepository(SubscriptionPayment);
    const now = new Date();
    const recent = await repo.createQueryBuilder('p').where('p.userId = :ownerId AND p.provider = :provider AND p.createdAt > :since', { ownerId: owner.id, provider: PADDLE_PROVIDER, since: new Date(now.getTime() - HOUR) }).getCount();
    if (recent >= CHECKOUTS_PER_HOUR) throw new HttpException('Trop de tentatives de paiement. Réessayez dans une heure.', 429);

    // Une seule transaction ouverte à la fois : on reprend celle qui correspond, les autres sont refermées.
    // (Si le client paie quand même une transaction refermée, la notification de Paddle l'encaisse normalement.)
    const opened = await repo.find({ where: { userId: owner.id, status: 'initiated', provider: PADDLE_PROVIDER } });
    for (const row of opened) {
      const usable = !!row.providerRef && !!row.expiresAt && new Date(row.expiresAt).getTime() > now.getTime() + 2 * 60_000;
      if (usable && row.planCode === plan.code && row.billingCycle === cycle && row.amountHT === amount && row.currency === currency) {
        return { id: row.id, provider: PADDLE_PROVIDER, transactionId: row.providerRef!, payUrl: row.checkoutUrl, expiresAt: row.expiresAt, amountHT: amount, amountTTC: row.amountTTC, currency, resumed: true };
      }
      await repo.update({ id: row.id, status: 'initiated' }, { status: 'expired', checkoutUrl: null });
    }

    const payment = await repo.save(repo.create({
      userId: owner.id, planCode: plan.code, planName: plan.name, billingCycle: cycle, periodMonths: cycle === 'annual' ? 12 : 1,
      // Montant provisoire : la taxe du pays du client est calculée par Paddle ; les montants réels sont repris de la notification.
      amountHT: amount, vatRate: 0, amountTTC: amount, currency, method: 'card', provider: PADDLE_PROVIDER, status: 'initiated', declaredBy: 'client',
      expiresAt: new Date(now.getTime() + CHECKOUT_MINUTES * 60_000),
    }));
    try {
      const priceId = await this.catalogPrice(plan, cycle, amount, currency);
      let customerId = owner.paddleCustomerId;
      if (!customerId) {
        customerId = await this.gateway.ensureCustomer({ email: owner.email, name: owner.companyName || owner.name, ownerId: owner.id });
        await this.ds.getRepository(User).update({ id: owner.id }, { paddleCustomerId: customerId });
      }
      // custom_data n'est qu'une aide à la lecture dans le tableau de bord Paddle : le rattachement au compte se fait
      // par l'identifiant de la transaction, que seul le serveur a reçu.
      const txn = await this.gateway.createTransaction({ customerId, priceId, customData: { inovexa_payment: String(payment.id), inovexa_owner: String(owner.id), inovexa_plan: plan.code, inovexa_cycle: cycle } });
      payment.providerRef = txn.id;
      payment.checkoutUrl = txn.checkoutUrl;
      await repo.save(payment);
    } catch (e: any) {
      await repo.update({ id: payment.id }, { status: 'expired', note: `Ouverture du paiement refusée : ${String(e?.message || e).slice(0, 400)}` });
      this.logger.error(`Paiement Paddle non ouvert (compte ${owner.id}) : ${e?.message || e}`);
      throw new BadGatewayException({ statusCode: 502, error: 'Bad Gateway', code: 'PAYMENT_PROVIDER_ERROR', message: 'Le prestataire de paiement ne répond pas. Réessayez dans un instant.' });
    }
    await this.audit.record({ userId: owner.id, actorId: ctx.actorId, action: 'checkout_started', entity: 'subscription_payment', entityId: payment.id, details: { provider: PADDLE_PROVIDER, planCode: plan.code, cycle, amountHT: amount, currency, transaction: payment.providerRef } });
    return { id: payment.id, provider: PADDLE_PROVIDER, transactionId: payment.providerRef!, payUrl: payment.checkoutUrl, expiresAt: payment.expiresAt, amountHT: amount, amountTTC: amount, currency, resumed: false };
  }

  /**
   * Où en est un paiement Paddle, d'après NOTRE base seulement : « paid » n'apparaît qu'après la notification signée.
   * Appelé par le navigateur quand la fenêtre de paiement se referme ; il ne lit pas Paddle et n'active rien.
   */
  async localStatus(paymentId: number, ownerId: number): Promise<{ status: 'paid' | 'pending' | 'expired' | 'unknown'; payment: SubscriptionPayment | null }> {
    const row = await this.ds.getRepository(SubscriptionPayment).findOne({ where: { id: paymentId, userId: ownerId, provider: PADDLE_PROVIDER } });
    if (!row) return { status: 'unknown', payment: null };
    if (row.status === 'validated') return { status: 'paid', payment: row };
    if (row.status === 'initiated') return { status: 'pending', payment: row };
    return { status: 'expired', payment: row };
  }

  // ───────────── Notifications de Paddle ─────────────

  /**
   * Point d'entrée d'une notification : signature, journal, traitement unique. Une signature absente ou fausse est
   * refusée sans rien lire d'autre. Une erreur de traitement répond 500 : Paddle renverra la notification, et le
   * traitement, sans effet en double, reprendra là où il s'était arrêté.
   */
  async receive(rawBody: Buffer | undefined, signature: string | undefined): Promise<{ received: true; duplicate?: boolean; outcome?: string }> {
    if (!this.gateway.verifyWebhook(rawBody, signature)) {
      this.logger.warn(`Notification Paddle refusée (${!rawBody ? 'corps absent' : signature ? 'signature invalide ou trop ancienne' : 'signature absente'}).`);
      throw new UnauthorizedException('Notification refusée : signature absente ou invalide.');
    }
    let event: any;
    try { event = JSON.parse(rawBody!.toString('utf8')); } catch { throw new BadRequestException('Notification illisible.'); }
    const eventId = String(event?.event_id || '');
    const type = String(event?.event_type || '').slice(0, 60);
    if (!/^evt_[a-z\d]{10,60}$/.test(eventId) || !type || typeof event?.data !== 'object' || event.data === null) throw new BadRequestException('Notification incomplète.');
    const occurredAt = asDate(event.occurred_at);
    const entityId = typeof event.data.id === 'string' ? event.data.id.slice(0, 80) : null;

    await this.ds.query(
      `INSERT INTO "payment_webhook_events" ("provider","eventId","eventType","entityId","occurredAt","status","payload") VALUES ($1,$2,$3,$4,$5,'received',$6)
       ON CONFLICT ("provider","eventId") DO NOTHING`,
      [PADDLE_PROVIDER, eventId, type, entityId, occurredAt, JSON.stringify(event)],
    );
    // Prise en charge atomique : un seul traitement par événement, même si Paddle l'envoie deux fois en même temps.
    // Un traitement interrompu (serveur redémarré) est repris au bout de deux minutes.
    const claimed = returnedRows(await this.ds.query(
      `UPDATE "payment_webhook_events" SET "status" = 'processing', "attempts" = "attempts" + 1, "claimedAt" = now()
       WHERE "provider" = $1 AND "eventId" = $2 AND ("status" IN ('received','failed') OR ("status" = 'processing' AND "claimedAt" < now() - interval '2 minutes'))
       RETURNING "id"`,
      [PADDLE_PROVIDER, eventId],
    ));
    if (!claimed.length) return { received: true, duplicate: true };
    const id = Number(claimed[0].id);
    try {
      const outcome = await this.dispatch(type, event.data, occurredAt);
      const ignored = outcome.startsWith('ignored');
      await this.ds.getRepository(PaymentWebhookEvent).update({ id }, { status: ignored ? 'ignored' : 'processed', outcome: outcome.slice(0, 200), error: null, processedAt: new Date() });
      return { received: true, outcome };
    } catch (e: any) {
      await this.ds.getRepository(PaymentWebhookEvent).update({ id }, { status: 'failed', error: String(e?.message || e).slice(0, 500) }).catch(() => undefined);
      this.logger.error(`Notification Paddle ${eventId} (${type}) non traitée : ${e?.message || e}`);
      throw e;
    }
  }

  private async dispatch(type: string, data: any, occurredAt: Date | null): Promise<string> {
    if (type === 'transaction.completed') return this.onTransactionCompleted(data);
    if (type === 'transaction.payment_failed') return this.onPaymentFailed(data);
    if (type === 'transaction.canceled') return this.onTransactionCanceled(data);
    if (type.startsWith('subscription.')) return this.onSubscription(type, data, occurredAt);
    if (type === 'adjustment.created' || type === 'adjustment.updated') return this.onAdjustment(data);
    return 'ignored: type non géré';
  }

  /** Formule, périodicité et durée correspondant à ce qui est RÉELLEMENT facturé (un seul prix récurrent attendu). */
  private async planForItems(items: unknown, em?: EntityManager): Promise<{ plan: Plan; cycle: 'monthly' | 'annual'; months: number; priceId: string | null } | null> {
    const list = Array.isArray(items) ? items.filter((i: any) => i?.price?.billing_cycle) : [];
    if (list.length !== 1 || Number(list[0].quantity) !== 1) return null;
    const price = list[0].price;
    const interval = String(price.billing_cycle?.interval || '');
    const frequency = Number(price.billing_cycle?.frequency) || 0;
    const months = interval === 'year' ? 12 * frequency : interval === 'month' ? frequency : 0;
    if (!Number.isInteger(months) || months < 1 || months > 60) return null;
    const repo = (em || this.ds.manager).getRepository(Plan);
    // Le produit Paddle désigne la formule ; à défaut, le code que le serveur a inscrit sur le prix (custom_data, non modifiable par le client).
    const productId = String(price.product_id || '');
    let plan = productId ? await repo.findOne({ where: { paddleProductId: productId } }) : null;
    if (!plan && typeof price.custom_data?.inovexa_plan === 'string') plan = await repo.findOne({ where: { code: price.custom_data.inovexa_plan } });
    if (!plan) return null;
    return { plan, cycle: months >= 12 ? 'annual' : 'monthly', months, priceId: typeof price.id === 'string' ? price.id : null };
  }

  /** Compte concerné par un objet Paddle : par la transaction que le serveur a ouverte, sinon l'abonnement connu, sinon le client Paddle. */
  private async resolveOwner(em: EntityManager, ref: { transactionId?: string | null; subscriptionId?: string | null; customerId?: string | null }): Promise<number | null> {
    if (ref.transactionId) {
      const payment = await em.getRepository(SubscriptionPayment).findOne({ where: { provider: PADDLE_PROVIDER, providerRef: ref.transactionId }, select: ['id', 'userId'] });
      if (payment) return payment.userId;
    }
    if (ref.subscriptionId) {
      const sub = await em.getRepository(PaddleSubscription).findOne({ where: { subscriptionId: ref.subscriptionId }, select: ['id', 'userId'] });
      if (sub) return sub.userId;
    }
    if (ref.customerId) {
      const owners = await em.getRepository(User).find({ where: { paddleCustomerId: ref.customerId, role: 'client', ownerId: IsNull() }, select: ['id'], take: 2 });
      if (owners.length === 1) return owners[0].id;
    }
    return null;
  }

  /**
   * « transaction.completed » : le SEUL événement qui valide un paiement. Première souscription et renouvellement
   * ouvrent une période (même cœur que la validation par l'administrateur) ; un complément au prorata est seulement
   * enregistré. La formule et la durée viennent de ce qui a été facturé, les montants des totaux de Paddle.
   */
  private async onTransactionCompleted(txn: any): Promise<string> {
    const txnId = String(txn?.id || '');
    if (!/^txn_[a-z\d]{10,60}$/.test(txnId)) throw new BadRequestException('Transaction sans identifiant.');
    if (txn.status !== 'completed') return 'ignored: transaction non terminée';
    const origin = String(txn.origin || '');
    const subscriptionId = typeof txn.subscription_id === 'string' ? txn.subscription_id : null;
    const totals = txn.details?.totals || {};
    const currency = String(totals.currency_code || txn.currency_code || '').toUpperCase();
    const total = fromPaddleAmount(totals.total, currency);
    const tax = fromPaddleAmount(totals.tax, currency) ?? 0;
    if (total === null || !currency) throw new BadRequestException('Transaction sans total.');
    const opensPeriod = PERIOD_ORIGINS.includes(origin);
    if (!opensPeriod && !(total > 0)) return 'ignored: transaction sans montant (changement de moyen de paiement)';
    const now = new Date();

    const result = await this.ds.transaction(async (em) => {
      const repo = em.getRepository(SubscriptionPayment);
      let payment = await repo.findOne({ where: { provider: PADDLE_PROVIDER, providerRef: txnId }, lock: { mode: 'pessimistic_write' } });
      if (payment && !['initiated', 'expired'].includes(payment.status)) return { outcome: 'ignored: paiement déjà traité', settled: null };
      const ownerId = payment?.userId ?? (await this.resolveOwner(em, { subscriptionId, customerId: txn.customer_id }));
      if (!ownerId) return { outcome: 'ignored: transaction non rattachée à un compte', settled: null, unmatched: true };
      const mapped = await this.planForItems(txn.items, em);
      if (!mapped) return { outcome: 'ignored: prix facturé inconnu des formules', settled: null, ownerId, mismatch: true };

      const amountTTC = round3(total);
      const amountHT = round3(total - tax);
      const fields: Partial<SubscriptionPayment> = {
        planCode: mapped.plan.code, planName: mapped.plan.name, billingCycle: mapped.cycle, periodMonths: opensPeriod ? mapped.months : 0,
        amountHT, amountTTC, vatRate: amountHT > 0 ? round2((tax / amountHT) * 100) : 0, currency,
        chargedAmount: amountTTC, chargedCurrency: currency, method: this.methodOf(txn), providerSubscriptionRef: subscriptionId,
        reference: typeof txn.invoice_number === 'string' && txn.invoice_number ? txn.invoice_number.slice(0, 120) : txnId,
      };
      const planChanged = !!payment && payment.planCode !== mapped.plan.code;
      if (payment) Object.assign(payment, fields);
      else {
        // Renouvellement automatique (ou paiement fait directement chez Paddle) : la ligne du paiement est créée ici.
        // L'index unique sur la transaction refuse un doublon si deux notifications arrivent ensemble.
        payment = await repo.save(repo.create({ ...fields, userId: ownerId, provider: PADDLE_PROVIDER, providerRef: txnId, status: 'initiated', declaredBy: 'client' }));
      }
      const settled = opensPeriod ? await this.subscriptions.applyOnlinePayment(em, payment, now) : await this.subscriptions.recordOnlineCharge(em, payment, now);
      if (subscriptionId) await this.rememberSubscription(em, subscriptionId, ownerId, typeof txn.customer_id === 'string' ? txn.customer_id : null, mapped);
      return { outcome: opensPeriod ? `paiement validé, accès jusqu’au ${settled.payment.periodEnd?.toISOString()}` : 'encaissement enregistré (sans nouvelle période)', settled, planChanged, ownerId };
    }).catch((e: any) => {
      // 23505 : une autre notification vient de créer le paiement de cette transaction — rien à refaire.
      if (e?.code === '23505' || e?.driverError?.code === '23505') return { outcome: 'ignored: paiement déjà traité', settled: null } as any;
      throw e;
    });

    if (result.unmatched) await this.audit.record({ userId: null, actorId: null, action: 'payment_unmatched', entity: 'subscription_payment', details: { provider: PADDLE_PROVIDER, transaction: txnId, origin, total, currency } });
    if (result.mismatch) {
      this.logger.error(`Transaction Paddle ${txnId} : le prix facturé ne correspond à aucune formule. Abonnement NON ouvert.`);
      await this.audit.record({ userId: result.ownerId, actorId: null, action: 'payment_mismatch', entity: 'subscription_payment', details: { provider: PADDLE_PROVIDER, transaction: txnId, origin, total, currency } });
    }
    if (result.settled) {
      const { payment, owner } = result.settled;
      await this.audit.record({ userId: owner.id, actorId: null, action: 'payment_received', entity: 'subscription_payment', entityId: payment.id, details: { provider: PADDLE_PROVIDER, origin, receipt: payment.receiptNumber, amountTTC: payment.amountTTC, currency: payment.currency, periodEnd: payment.periodEnd, transaction: txnId, planChanged: result.planChanged || undefined } });
      this.subscriptions.sendOnlineReceipt(owner, payment);
    }
    return result.outcome;
  }

  /** Moyen de paiement utilisé, ramené à nos codes (card, other). */
  private methodOf(txn: any): string {
    const paid = Array.isArray(txn?.payments) ? txn.payments.find((p: any) => p?.status === 'captured') || txn.payments[0] : null;
    const type = String(paid?.method_details?.type || '').toLowerCase();
    return !type || ['card', 'apple_pay', 'google_pay'].includes(type) ? 'card' : 'other';
  }

  /** Garde le lien abonnement Paddle → compte dès le premier paiement, sans écraser ce qu'une notification d'abonnement a déjà apporté. */
  private async rememberSubscription(em: EntityManager, subscriptionId: string, ownerId: number, customerId: string | null, mapped: { plan: Plan; cycle: string; priceId: string | null }) {
    await em.query(
      `INSERT INTO "paddle_subscriptions" ("userId","subscriptionId","customerId","status","planCode","billingCycle","priceId") VALUES ($1,$2,$3,'active',$4,$5,$6)
       ON CONFLICT ("subscriptionId") DO NOTHING`,
      [ownerId, subscriptionId, customerId, mapped.plan.code, mapped.cycle, mapped.priceId],
    );
  }

  /** Le prélèvement a échoué. Renouvellement : le client est prévenu ; l'accès ne change pas (il suit la période déjà payée). */
  private async onPaymentFailed(txn: any): Promise<string> {
    const txnId = String(txn?.id || '');
    const subscriptionId = typeof txn?.subscription_id === 'string' ? txn.subscription_id : null;
    const ownerId = await this.resolveOwner(this.ds.manager, { transactionId: txnId, subscriptionId, customerId: txn?.customer_id });
    if (!ownerId) return 'ignored: transaction non rattachée à un compte';
    const origin = String(txn.origin || '');
    await this.audit.record({ userId: ownerId, actorId: null, action: 'payment_failed', entity: 'subscription_payment', details: { provider: PADDLE_PROVIDER, transaction: txnId, origin } });
    if (origin !== 'subscription_recurring') return 'échec de paiement noté (première tentative : le client réessaie dans la fenêtre de paiement)';
    const owner = await this.ds.getRepository(User).findOne({ where: { id: ownerId } });
    if (owner) {
      const plan = owner.planCode ? await this.ds.getRepository(Plan).findOne({ where: { code: owner.planCode }, select: ['id', 'name'] }) : null;
      void this.mail.trySend({ to: owner.email, ...renewalFailedMail({ lang: pickMailLang(owner.language), name: owner.name, planName: plan?.name ?? null, endsAt: owner.subscriptionEnd ?? null, url: `${frontendUrl()}/dashboard/billing` }) });
    }
    return 'échec du renouvellement noté, client prévenu';
  }

  private async onTransactionCanceled(txn: any): Promise<string> {
    const res = await this.ds.getRepository(SubscriptionPayment).update({ provider: PADDLE_PROVIDER, providerRef: String(txn?.id || ''), status: 'initiated' }, { status: 'expired', checkoutUrl: null });
    return res.affected ? 'paiement ouvert refermé' : 'ignored: aucun paiement ouvert pour cette transaction';
  }

  /** Copie locale d'un abonnement Paddle, à partir d'une notification ou d'une réponse de l'API. */
  private async applySnapshot(em: EntityManager, sub: any, ownerId: number, at: Date | null): Promise<PaddleSubscription> {
    const repo = em.getRepository(PaddleSubscription);
    const row = (await repo.findOne({ where: { subscriptionId: String(sub.id) } })) || repo.create({ subscriptionId: String(sub.id), userId: ownerId });
    const mapped = await this.planForItems(sub.items, em);
    const scheduled = sub.scheduled_change && typeof sub.scheduled_change === 'object' ? sub.scheduled_change : null;
    row.status = String(sub.status || row.status || 'active').slice(0, 12);
    row.customerId = typeof sub.customer_id === 'string' ? sub.customer_id : row.customerId ?? null;
    if (mapped) { row.planCode = mapped.plan.code; row.billingCycle = mapped.cycle; row.priceId = mapped.priceId; }
    row.currency = typeof sub.currency_code === 'string' ? sub.currency_code.slice(0, 3) : row.currency ?? null;
    row.nextBilledAt = asDate(sub.next_billed_at);
    row.currentPeriodStart = asDate(sub.current_billing_period?.starts_at);
    row.currentPeriodEnd = asDate(sub.current_billing_period?.ends_at);
    row.scheduledAction = scheduled ? String(scheduled.action || '').slice(0, 10) || null : null;
    row.scheduledAt = scheduled ? asDate(scheduled.effective_at) : null;
    row.pausedAt = asDate(sub.paused_at);
    row.canceledAt = asDate(sub.canceled_at);
    row.lastEventAt = at ?? row.lastEventAt ?? null;
    return repo.save(row);
  }

  /** « subscription.* » : tient la copie locale à jour. N'ouvre jamais d'accès (seul un paiement terminé le fait). */
  private async onSubscription(type: string, sub: any, occurredAt: Date | null): Promise<string> {
    const subscriptionId = String(sub?.id || '');
    if (!/^sub_[a-z\d]{10,60}$/.test(subscriptionId)) throw new BadRequestException('Abonnement sans identifiant.');
    const em = this.ds.manager;
    const existing = await em.getRepository(PaddleSubscription).findOne({ where: { subscriptionId } });
    // Une notification plus ancienne que la dernière appliquée (livraison dans le désordre) ne doit pas faire reculer l'état.
    if (existing?.lastEventAt && occurredAt && occurredAt.getTime() < new Date(existing.lastEventAt).getTime()) return 'ignored: notification plus ancienne que l’état connu';
    const ownerId = existing?.userId ?? (await this.resolveOwner(em, { transactionId: typeof sub.transaction_id === 'string' ? sub.transaction_id : null, customerId: sub.customer_id }));
    if (!ownerId) {
      await this.audit.record({ userId: null, actorId: null, action: 'subscription_unmatched', entity: 'account', details: { provider: PADDLE_PROVIDER, subscription: subscriptionId, type } });
      return 'ignored: abonnement non rattaché à un compte';
    }
    const before = existing ? { status: existing.status, scheduledAction: existing.scheduledAction, planCode: existing.planCode } : null;
    const row = await this.applySnapshot(em, sub, ownerId, occurredAt);

    // Formule changée chez Paddle sur un abonnement déjà payé : le compte suit (modules, limite d'utilisateurs).
    if (type === 'subscription.updated' && row.planCode && LIVE_STATUSES.includes(row.status) && before && before.planCode && before.planCode !== row.planCode) {
      const paid = await em.getRepository(SubscriptionPayment).count({ where: { provider: PADDLE_PROVIDER, providerSubscriptionRef: subscriptionId, status: 'validated' } });
      if (paid) await this.subscriptions.changePlanFromProvider(ownerId, row.planCode, row.billingCycle);
    }
    if (!before || before.status !== row.status || before.scheduledAction !== row.scheduledAction) {
      await this.audit.record({ userId: ownerId, actorId: null, action: `paddle_${type.replace('.', '_')}`, entity: 'account', entityId: ownerId, details: { subscription: subscriptionId, status: row.status, scheduled: row.scheduledAction, scheduledAt: row.scheduledAt, nextBilledAt: row.nextBilledAt } });
    }
    return `abonnement ${row.status}${row.scheduledAction ? ` (${row.scheduledAction} programmé)` : ''}`;
  }

  /** « adjustment.* » : un remboursement approuvé par Paddle (ou une rétrofacturation) retire la période que le paiement avait ouverte. */
  private async onAdjustment(adj: any): Promise<string> {
    const action = String(adj?.action || '');
    const status = String(adj?.status || '');
    if (!['refund', 'chargeback'].includes(action)) return 'ignored: ajustement sans effet sur l’abonnement';
    const repo = this.ds.getRepository(SubscriptionPayment);
    const payment = await repo.findOne({ where: { provider: PADDLE_PROVIDER, providerRef: String(adj.transaction_id || '') } });
    if (!payment) return 'ignored: ajustement sans paiement connu';
    const detail = { provider: PADDLE_PROVIDER, adjustment: String(adj.id || ''), action, status, type: adj.type };
    if (status !== 'approved') {
      await this.audit.record({ userId: payment.userId, actorId: null, action: status === 'rejected' ? 'refund_rejected' : 'refund_pending', entity: 'subscription_payment', entityId: payment.id, details: detail });
      return `remboursement ${status || 'en attente'} : rien de changé`;
    }
    const refunded = fromPaddleAmount(adj.totals?.total, String(adj.totals?.currency_code || adj.currency_code || payment.currency));
    const full = adj.type === 'full' || (refunded !== null && Math.abs(refunded) >= payment.amountTTC - 0.005);
    if (!full) {
      await this.audit.record({ userId: payment.userId, actorId: null, action: 'payment_partially_refunded', entity: 'subscription_payment', entityId: payment.id, details: { ...detail, amount: refunded } });
      return 'remboursement partiel noté : abonnement inchangé';
    }
    const reason = action === 'chargeback' ? 'Paiement contesté auprès de la banque (rétrofacturation).' : typeof adj.reason === 'string' ? adj.reason : null;
    const out = await this.subscriptions.refundFromProvider(payment.id, reason);
    if (!out) return 'ignored: paiement déjà remboursé ou non validé';
    return out.periodWithdrawn ? 'paiement remboursé, période retirée' : 'paiement remboursé (période non retirée : un paiement plus récent existe)';
  }

  // ───────────── Actions du client et de l'administrateur ─────────────

  private fail(e: any, what: string): never {
    this.logger.error(`${what} : ${e?.message || e}`);
    const code = e instanceof PaddleError ? e.code || '' : '';
    if (/locked/.test(code)) throw new ConflictException('Un prélèvement est en cours pour cet abonnement : réessayez dans une heure.');
    throw new BadGatewayException({ statusCode: 502, error: 'Bad Gateway', code: 'PAYMENT_PROVIDER_ERROR', message: 'Le prestataire de paiement ne répond pas. Réessayez dans un instant.' });
  }

  /**
   * Le client arrête le renouvellement automatique : plus aucun prélèvement, l'accès reste ouvert jusqu'à la fin de la
   * période déjà payée. Renvoie false si ce compte n'a pas d'abonnement Paddle en cours (la résiliation locale s'applique).
   */
  async stopRenewal(ownerId: number, actorId: number): Promise<{ stopped: boolean; endsAt: Date | null }> {
    const sub = await this.liveSubscription(ownerId);
    if (!sub) return { stopped: false, endsAt: null };
    const owner = await this.subscriptions.owner(ownerId);
    if (sub.scheduledAction !== 'cancel') {
      // Un abonnement en pause ou en retard de paiement n'a pas de période payée à terminer : il s'arrête tout de suite.
      const when = sub.status === 'paused' || sub.status === 'past_due' ? 'immediately' : 'next_billing_period';
      let fresh: any;
      try { fresh = await this.gateway.cancelSubscription(sub.subscriptionId, when); } catch (e) { this.fail(e, `Résiliation Paddle (compte ${ownerId})`); }
      if (fresh?.id) await this.applySnapshot(this.ds.manager, fresh, ownerId, asDate(fresh.updated_at));
      await this.audit.record({ userId: ownerId, actorId, action: 'renewal_stopped', entity: 'account', entityId: ownerId, details: { provider: PADDLE_PROVIDER, subscription: sub.subscriptionId, when } });
      void this.mail.trySend({ to: owner.email, ...renewalStoppedMail({ lang: pickMailLang(owner.language), name: owner.name, endsAt: owner.subscriptionEnd ?? null, url: `${frontendUrl()}/dashboard/billing` }) });
    }
    return { stopped: true, endsAt: owner.subscriptionEnd ?? null };
  }

  /** Le client revient sur sa résiliation tant qu'elle n'est pas effective : le renouvellement automatique reprend. */
  async resumeRenewal(ownerId: number, actorId: number): Promise<{ resumed: boolean }> {
    const sub = await this.liveSubscription(ownerId);
    if (!sub || sub.scheduledAction !== 'cancel') return { resumed: false };
    let fresh: any;
    try { fresh = await this.gateway.clearScheduledChange(sub.subscriptionId); } catch (e) { this.fail(e, `Reprise du renouvellement Paddle (compte ${ownerId})`); }
    if (fresh?.id) await this.applySnapshot(this.ds.manager, fresh, ownerId, asDate(fresh.updated_at));
    await this.audit.record({ userId: ownerId, actorId, action: 'renewal_resumed', entity: 'account', entityId: ownerId, details: { provider: PADDLE_PROVIDER, subscription: sub.subscriptionId } });
    return { resumed: true };
  }

  /**
   * Suites d'une décision de l'administrateur sur le compte, pour que Paddle ne prélève pas un client fermé :
   * suspension → pause à la prochaine échéance ; réactivation → reprise ; résiliation → arrêt immédiat.
   * Ne bloque jamais la décision : en cas d'échec, l'avertissement est renvoyé et inscrit au journal.
   */
  async syncAdminAction(ownerId: number, action: 'suspend' | 'reactivate' | 'cancel', adminId: number): Promise<{ synced: boolean; warning?: string } | null> {
    const sub = await this.liveSubscription(ownerId);
    if (!sub) return null;
    try {
      let fresh: any = null;
      if (action === 'cancel') fresh = await this.gateway.cancelSubscription(sub.subscriptionId, 'immediately');
      else if (action === 'suspend') { if (sub.status !== 'paused' && sub.scheduledAction !== 'pause' && sub.scheduledAction !== 'cancel') fresh = await this.gateway.pauseSubscription(sub.subscriptionId); }
      else if (sub.status === 'paused') fresh = await this.gateway.resumeSubscription(sub.subscriptionId);
      else if (sub.scheduledAction === 'pause') fresh = await this.gateway.clearScheduledChange(sub.subscriptionId);
      if (fresh?.id) await this.applySnapshot(this.ds.manager, fresh, ownerId, asDate(fresh.updated_at));
      await this.audit.record({ userId: ownerId, actorId: adminId, action: `paddle_${action}_synced`, entity: 'account', entityId: ownerId, details: { subscription: sub.subscriptionId, changed: !!fresh } });
      return { synced: true };
    } catch (e: any) {
      const warning = `Paddle n’a pas pu être mis à jour (${String(e?.message || e).slice(0, 200)}) : vérifiez l’abonnement ${sub.subscriptionId} dans le tableau de bord Paddle, il pourrait encore être prélevé.`;
      this.logger.error(`Compte ${ownerId}, action ${action} : ${warning}`);
      await this.audit.record({ userId: ownerId, actorId: adminId, action: 'paddle_sync_failed', entity: 'account', entityId: ownerId, details: { action, subscription: sub.subscriptionId, error: String(e?.message || e).slice(0, 300) } });
      return { synced: false, warning };
    }
  }

  /** Lien vers l'espace client de Paddle (moyen de paiement, factures, résiliation) pour le propriétaire connecté. */
  async portal(ownerId: number): Promise<{ url: string }> {
    const repo = this.ds.getRepository(PaddleSubscription);
    const sub = (await this.liveSubscription(ownerId)) || (await repo.findOne({ where: { userId: ownerId }, order: { id: 'DESC' } }));
    const owner = await this.subscriptions.owner(ownerId);
    const customerId = sub?.customerId || owner.paddleCustomerId;
    if (!customerId) throw new NotFoundException('Aucun abonnement payé par Paddle sur ce compte.');
    try {
      return { url: await this.gateway.portalUrl(customerId, sub && LIVE_STATUSES.includes(sub.status) ? [sub.subscriptionId] : []) };
    } catch (e) {
      this.fail(e, `Espace client Paddle (compte ${ownerId})`);
    }
  }

  /**
   * L'administrateur demande à Paddle de rembourser un paiement. L'abonnement n'est modifié qu'à la réception de la
   * notification confirmant le remboursement (comme pour l'activation : rien sans notification signée).
   */
  async requestRefund(paymentId: number, reason: string | undefined, adminId: number) {
    const repo = this.ds.getRepository(SubscriptionPayment);
    const payment = await repo.findOne({ where: { id: paymentId, provider: PADDLE_PROVIDER } });
    if (!payment || !payment.providerRef) throw new NotFoundException('Paiement Paddle introuvable.');
    if (payment.status !== 'validated') throw new ConflictException('Seul un paiement validé peut être remboursé.');
    const why = (reason || '').trim().slice(0, 250);
    let adj: { id: string; status: string };
    try { adj = await this.gateway.createFullRefund(payment.providerRef, why); } catch (e) { this.fail(e, `Remboursement Paddle (paiement ${paymentId})`); }
    await repo.update({ id: payment.id }, { note: `Remboursement demandé à Paddle (${adj.id}, ${adj.status}).`.slice(0, 500) });
    await this.audit.record({ userId: payment.userId, actorId: adminId, action: 'refund_requested', entity: 'subscription_payment', entityId: payment.id, details: { provider: PADDLE_PROVIDER, adjustment: adj.id, status: adj.status, reason: why || undefined } });
    return { requested: true, adjustment: adj.id, status: adj.status, payment: await repo.findOne({ where: { id: payment.id } }) };
  }

  // ───────────── Filet de sécurité et contrôles ─────────────

  /**
   * Lancé par le balayage périodique. (1) Referme les transactions ouvertes abandonnées. (2) Demande à Paddle de RENVOYER
   * les notifications qu'il n'a pas réussi à livrer (serveur en veille ou redémarré) : elles repassent par la route
   * signée, l'abonnement n'est donc toujours ouvert que par une notification vérifiée.
   */
  async reconcile(now = new Date(), force = false): Promise<{ closed: number; replayed: number }> {
    const closed = await this.ds.getRepository(SubscriptionPayment).createQueryBuilder().update()
      .set({ status: 'expired', checkoutUrl: null })
      .where(`"provider" = :provider AND "status" = 'initiated' AND "expiresAt" < :limit`, { provider: PADDLE_PROVIDER, limit: new Date(now.getTime() - 24 * HOUR) })
      .execute();
    let replayed = 0;
    if (this.gateway.isConfigured() && (force || this.subscriptions.onlineProvider() === 'paddle' || (await this.ds.getRepository(PaddleSubscription).count()) > 0)) {
      const failed = await this.gateway.failedNotifications(new Date(now.getTime() - 72 * HOUR)).catch((e) => { this.logger.warn(`Notifications Paddle non relues : ${e?.message || e}`); return []; });
      for (const [id, at] of this.replayed) if (now.getTime() - at > 6 * HOUR) this.replayed.delete(id);
      for (const n of failed.slice(0, 20)) {
        if (this.replayed.has(n.id)) continue;
        this.replayed.set(n.id, now.getTime());
        // Déjà traitée (arrivée par une autre livraison) : inutile de la redemander.
        if (n.eventId && (await this.ds.getRepository(PaymentWebhookEvent).count({ where: { provider: PADDLE_PROVIDER, eventId: n.eventId, status: In(['processed', 'ignored']) } }))) continue;
        await this.gateway.replayNotification(n.id).then(() => { replayed++; }).catch((e) => this.logger.warn(`Notification ${n.id} non renvoyée : ${e?.message || e}`));
      }
    }
    return { closed: closed.affected || 0, replayed };
  }

  /** Support : « j'ai payé mais mon accès n'est pas ouvert ». Redemande à Paddle les notifications non livrées, puis donne l'état connu. */
  async recheck(paymentId: number, adminId: number) {
    const repo = this.ds.getRepository(SubscriptionPayment);
    const before = await repo.findOne({ where: { id: paymentId, provider: PADDLE_PROVIDER } });
    if (!before) throw new NotFoundException('Paiement Paddle introuvable.');
    const out = await this.reconcile(new Date(), true);
    const payment = await repo.findOne({ where: { id: paymentId } });
    await this.audit.record({ userId: before.userId, actorId: adminId, action: 'payment_rechecked', entity: 'subscription_payment', entityId: before.id, details: { provider: PADDLE_PROVIDER, before: before.status, replayed: out.replayed } });
    return { status: payment?.status === 'validated' ? 'paid' : payment?.status === 'initiated' ? 'pending' : 'expired', payment, replayed: out.replayed };
  }

  /** Liste de contrôle du paiement par Paddle pour l'administrateur. Aucun secret dans la réponse. */
  async readiness(settings: PlatformSettings) {
    const online = this.subscriptions.onlinePayment(settings);
    const api = apiPublicUrl();
    const sites = allowedOrigins();
    const production = process.env.NODE_ENV === 'production';
    const plans = (await this.subscriptions.plans('public')).filter((p) => Number(p.priceMonthly) > 0 || Number(p.priceAnnual) > 0);
    const cur = String(settings.currency || '').toUpperCase();
    type Level = 'error' | 'warn';
    const checks: Array<{ key: string; ok: boolean; level: Level; message: string }> = [];
    const add = (key: string, ok: boolean, level: Level, good: string, bad: string) => checks.push({ key, ok, level, message: ok ? good : bad });
    const problems = this.gateway.problems();
    add('credentials', problems.length === 0, 'error', 'Clé d’API, clé de notification et jeton client du bac à sable définis sur le serveur.', problems.map((p) => PROBLEM_TEXT[p] || p).join(' '));
    add('currency', this.gateway.supportsCurrency(cur), 'error', `Formules en ${cur} : montant débité tel quel par Paddle, taxe du pays du client ${this.gateway.taxMode() === 'internal' ? 'comprise' : 'ajoutée par Paddle'}.`, `Paddle n’encaisse pas en ${cur} : passez la devise des formules en USD ou en EUR (Réglages › Devise).`);
    add('plans', plans.length > 0, 'error', `${plans.length} formule(s) publiée(s) avec un prix.`, 'Aucune formule publiée avec un prix : publiez-en au moins une dans « Formules et tarifs ».');
    add('mode', false, 'warn', '', 'Bac à sable Paddle : aucun paiement réel n’est encaissé. Le passage en production se décide et se fait à part.');
    add('apiUrl', isPublicHttps(api), production ? 'error' : 'warn', `Paddle doit appeler ${api}${WEBHOOK_PATH}.`, `L’adresse publique de l’API (${api}) n’est pas une adresse https accessible depuis Internet : Paddle ne pourrait pas confirmer les paiements. Définissez API_PUBLIC_URL.`);
    const received = await this.ds.getRepository(PaymentWebhookEvent).count({ where: { provider: PADDLE_PROVIDER } });
    add('webhook', received > 0, 'warn', `${received} notification(s) Paddle reçue(s) et vérifiée(s).`, `Aucune notification Paddle reçue pour l’instant : créez la destination de notification (Paddle › Developer tools › Notifications) vers ${api}${WEBHOOK_PATH} et copiez sa clé secrète dans PADDLE_WEBHOOK_SECRET.`);
    add('siteUrl', sites.some(isPublicHttps), production ? 'error' : 'warn', `Retour des clients sur ${sites.filter(isPublicHttps)[0] || sites[0]}.`, 'FRONTEND_URL n’est pas une adresse https publique : les liens des emails pointeraient vers un site inaccessible.');
    add('mail', this.mail.isConfigured(), 'warn', 'Envoi d’emails configuré : reçus et alertes de prélèvement partent.', 'Envoi d’emails non configuré : aucun reçu ni alerte ne sera envoyé (variables SMTP_*).');
    const blocking = checks.filter((c) => !c.ok && c.level === 'error');
    return {
      enabled: online.enabled, mode: online.mode, provider: PADDLE_PROVIDER,
      webhookUrl: `${api}${WEBHOOK_PATH}`,
      siteUrls: sites.filter((s) => s !== 'http://localhost:3000' || sites.length === 1),
      ready: online.enabled && blocking.length === 0,
      // Jamais « live » : cette version n'encaisse pas de paiement réel par Paddle.
      live: false,
      checks,
    };
  }
}
