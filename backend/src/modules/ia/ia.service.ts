import { BadRequestException, Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { IsNull, ObjectLiteral, Repository } from 'typeorm';
import { Sale } from '../sales/entities/sale.entity';
import { Product } from '../products/product.entity';
import { Client } from '../clients/entities/client.entity';
import { Order } from '../orders/entities/order.entity';
import { Invoice } from '../invoices/entities/invoice.entity';
import { IaChat } from './entities/ia-chat.entity';

const round2 = (n: number) => Math.round(n * 100) / 100;
/** Les colonnes « decimal » arrivent en texte : toujours convertir avant d'additionner. */
const num = (v: unknown) => Number(v) || 0;
const monthKey = (d: Date) => `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`;
const shiftMonth = (from: Date, delta: number) => new Date(Date.UTC(from.getUTCFullYear(), from.getUTCMonth() + delta, 1));
/** Évolution en % de `previous` à `current` ; null quand il n'y a pas de base de comparaison (jamais un chiffre inventé). */
const growth = (current: number, previous: number): number | null => (previous > 0 ? Math.round(((current - previous) / previous) * 1000) / 10 : null);

/**
 * Indicateurs simples calculés sur les données réelles de la société. Aucune valeur n'est fixée dans le code :
 * quand l'historique est trop court pour calculer, la réponse vaut null et dit pourquoi.
 */
@Injectable()
export class IaService {
  constructor(
    @InjectRepository(Sale)
    private saleRepository: Repository<Sale>,
    @InjectRepository(Product)
    private productRepository: Repository<Product>,
    @InjectRepository(Client)
    private clientRepository: Repository<Client>,
    @InjectRepository(Order)
    private orderRepository: Repository<Order>,
    @InjectRepository(Invoice)
    private invoiceRepository: Repository<Invoice>,
    @InjectRepository(IaChat)
    private iaChatRepository: Repository<IaChat>,
  ) {}

  /**
   * Conversation de la PERSONNE connectée (`actorId`) dans sa société. `includeLegacy` (propriétaire seulement) : y joindre les
   * messages enregistrés avant que la conversation ne devienne personnelle.
   */
  async getChatHistory(userId: number, actorId: number, includeLegacy = false) {
    const where = includeLegacy ? [{ userId, actorId }, { userId, actorId: IsNull() }] : [{ userId, actorId }];
    // Les 50 DERNIERS messages, relus dans l'ordre chronologique. (Trier par date croissante AVANT de limiter renvoyait les 50
    // plus anciens : au-delà de 50 messages, la conversation restait figée sur ses débuts et ne montrait plus jamais les récents.)
    const latest = await this.iaChatRepository.find({ where, order: { createdAt: 'DESC', id: 'DESC' }, take: 50 });
    return latest.reverse();
  }

  async saveChatMessage(userId: number, actorId: number, role: string, content: string) {
    if (!['user', 'assistant'].includes(String(role))) throw new BadRequestException('Rôle invalide (user ou assistant).');
    const text = String(content ?? '');
    if (!text.trim() || text.length > 20_000) throw new BadRequestException('Message vide ou trop long (20 000 caractères maximum).');
    const message = this.iaChatRepository.create({ userId, actorId, role, content: text });
    return this.iaChatRepository.save(message);
  }

  /**
   * `see` : ce que la personne connectée a le droit de lire — une alerte ne dit rien d'une donnée qui lui est fermée.
   * Comptages faits par la base : aucune liste n'est chargée en mémoire.
   */
  async getAlerts(userId: number, see: { stock: boolean; orders: boolean; invoices: boolean } = { stock: true, orders: true, invoices: true }) {
    // Seuil d'alerte propre à chaque produit ; les prestations (non stockées) ne comptent pas.
    const [stock] = see.stock
      ? await this.productRepository.query(
          `SELECT (COUNT(*) FILTER (WHERE COALESCE(quantity, 0) <= 0))::int AS "out",
                  (COUNT(*) FILTER (WHERE COALESCE(quantity, 0) > 0 AND COALESCE(quantity, 0) <= COALESCE("minStock", 0)))::int AS low
             FROM products WHERE "userId" = $1 AND "isStockable" IS DISTINCT FROM false`,
          [userId],
        )
      : [{ out: 0, low: 0 }];
    const pending = async (repo: Repository<ObjectLiteral>, table: 'orders' | 'invoices', allowed: boolean): Promise<number> =>
      allowed ? Number((await repo.query(`SELECT COUNT(*)::int AS n FROM ${table} WHERE "userId" = $1 AND status = 'pending'`, [userId]))[0].n) : 0;
    const pendingOrders = await pending(this.orderRepository, 'orders', see.orders);
    const pendingInvoices = await pending(this.invoiceRepository, 'invoices', see.invoices);
    const outOfStockCount = Number(stock.out);
    const lowStockCount = Number(stock.low);

    const alerts: Array<{ type: 'info' | 'warning' | 'danger'; message: string }> = [];
    if (lowStockCount > 0) alerts.push({ type: 'warning', message: `${lowStockCount} produit(s) en stock faible` });
    if (outOfStockCount > 0) alerts.push({ type: 'danger', message: `${outOfStockCount} produit(s) en rupture` });
    if (pendingOrders > 0) alerts.push({ type: 'info', message: `${pendingOrders} commande(s) en attente` });
    if (pendingInvoices > 0) alerts.push({ type: 'warning', message: `${pendingInvoices} facture(s) impayées` });

    return alerts;
  }

  /**
   * Total et nombre de lignes NON annulées, par mois civil (clé « AAAA-MM »), entre deux mois inclus. Calculé par la base à partir de
   * l'horodatage enregistré : plus aucune liste n'est chargée en mémoire. `from` et `to` sont des clés « AAAA-MM ».
   */
  private async monthSums(table: 'sales' | 'purchases', userId: number, from: string, to: string): Promise<Map<string, { total: number; count: number }>> {
    const rows: Array<{ key: string; total: string; count: number }> = await this.saleRepository.query(
      `SELECT to_char("createdAt", 'YYYY-MM') AS key, COALESCE(SUM(total), 0) AS total, COUNT(*)::int AS count
         FROM ${table}
        WHERE "userId" = $1 AND status IS DISTINCT FROM 'cancelled' AND "createdAt" >= $2::timestamp AND "createdAt" < $3::timestamp
        GROUP BY 1`,
      [userId, `${from}-01`, `${monthKey(shiftMonth(new Date(`${to}-01T00:00:00Z`), 1))}-01`],
    );
    return new Map(rows.map((r) => [r.key, { total: num(r.total), count: Number(r.count) }]));
  }

  /** Mois en cours comparé au mois précédent (l'ancien calcul mélangeait les années). */
  async getComparisonStats(userId: number) {
    const now = new Date();
    const current = monthKey(now);
    const previous = monthKey(shiftMonth(now, -1));
    const sales = await this.monthSums('sales', userId, previous, current);
    const cur = sales.get(current) || { total: 0, count: 0 };
    const prev = sales.get(previous) || { total: 0, count: 0 };

    const purchases = await this.monthSums('purchases', userId, previous, current);
    const bought = (key: string) => purchases.get(key)?.total ?? 0;
    const clientRows: Array<{ key: string; n: number }> = await this.clientRepository.query(
      `SELECT to_char("createdAt", 'YYYY-MM') AS key, COUNT(*)::int AS n FROM clients
        WHERE "userId" = $1 AND "createdAt" >= $2::timestamp AND "createdAt" < $3::timestamp GROUP BY 1`,
      [userId, `${previous}-01`, `${monthKey(shiftMonth(now, 1))}-01`],
    );
    const newClients = (key: string) => Number(clientRows.find((r) => r.key === key)?.n ?? 0);

    return {
      period: { current, previous },
      salesGrowth: growth(cur.total, prev.total),
      clientGrowth: growth(newClients(current), newClients(previous)),
      // Marge brute simple : ventes − achats du mois (les charges ne sont pas comptées ici).
      profitGrowth: growth(cur.total - bought(current), prev.total - bought(previous)),
      avgOrderGrowth: growth(cur.count ? cur.total / cur.count : 0, prev.count ? prev.total / prev.count : 0),
      note: 'Évolutions calculées sur vos ventes et achats. null = pas de mois précédent comparable.',
    };
  }

  async exportAnalytics(userId: number) {
    const live = async (table: 'sales' | 'purchases') => {
      const [r] = await this.saleRepository.query(
        `SELECT (COUNT(*) FILTER (WHERE status IS DISTINCT FROM 'cancelled'))::int AS count,
                COALESCE(SUM(total) FILTER (WHERE status IS DISTINCT FROM 'cancelled'), 0) AS total
           FROM ${table} WHERE "userId" = $1`,
        [userId],
      );
      return { count: Number(r.count), total: round2(num(r.total)) };
    };
    const [sales, purchases, clients, products] = await Promise.all([
      live('sales'),
      live('purchases'),
      this.clientRepository.count({ where: { userId } }),
      this.productRepository.count({ where: { userId } }),
    ]);
    return { generatedAt: new Date(), sales, purchases, clients, products };
  }

  /** Les N derniers mois COMPLETS (le mois en cours, incomplet, est exclu), du plus ancien au plus récent. */
  private async completeMonths(userId: number, count: number): Promise<Array<{ month: string; total: number }>> {
    const now = new Date();
    const [first] = await this.saleRepository.query(
      `SELECT to_char(MIN("createdAt"), 'YYYY-MM') AS key FROM sales WHERE "userId" = $1 AND status IS DISTINCT FROM 'cancelled'`,
      [userId],
    );
    const firstKey: string | null = first?.key ?? null;
    const sales = firstKey ? await this.monthSums('sales', userId, monthKey(shiftMonth(now, -count)), monthKey(shiftMonth(now, -1))) : new Map<string, { total: number; count: number }>();
    const out: Array<{ month: string; total: number }> = [];
    for (let i = count; i >= 1; i--) {
      const key = monthKey(shiftMonth(now, -i));
      if (firstKey && key >= firstKey) out.push({ month: key, total: round2(sales.get(key)?.total || 0) });
    }
    return out;
  }

  /**
   * Estimation du mois prochain = moyenne des 3 derniers mois complets. Méthode volontairement simple et affichée :
   * ce n'est pas un modèle statistique, donc aucun « indice de confiance » n'est fourni.
   */
  async getPredictions(userId: number) {
    const months = await this.completeMonths(userId, 6);
    if (months.length < 2) {
      return { nextMonthSales: null, growthRate: null, confidence: null, basisMonths: months.length, method: null, reason: 'Historique insuffisant : il faut au moins deux mois complets de ventes.' };
    }
    const last = months.slice(-3);
    const before = months.slice(0, -3);
    const avg = (rows: Array<{ total: number }>) => (rows.length ? rows.reduce((sum, r) => sum + r.total, 0) / rows.length : 0);
    return {
      nextMonthSales: round2(avg(last)),
      growthRate: before.length ? growth(avg(last), avg(before)) : null,
      confidence: null,
      basisMonths: last.length,
      method: `Moyenne des ${last.length} derniers mois complets`,
      history: months,
    };
  }

  /** Projection sur 6 mois par tendance linéaire (moindres carrés) sur les 12 derniers mois complets au plus. */
  async getForecast(userId: number, period?: string, scenario?: string) {
    const months = await this.completeMonths(userId, 12);
    const base = { period: period || 'month', scenario: scenario || 'normal' };
    if (months.length < 3) {
      return { ...base, forecast: [], method: null, reason: 'Historique insuffisant : il faut au moins trois mois complets de ventes.', history: months };
    }
    const n = months.length;
    const xs = months.map((_, i) => i);
    const ys = months.map((m) => m.total);
    const mx = xs.reduce((a, b) => a + b, 0) / n;
    const my = ys.reduce((a, b) => a + b, 0) / n;
    const denom = xs.reduce((sum, x) => sum + (x - mx) ** 2, 0);
    const slope = denom ? xs.reduce((sum, x, i) => sum + (x - mx) * (ys[i] - my), 0) / denom : 0;
    const intercept = my - slope * mx;
    // Scénarios : la tendance est conservée telle quelle (normal), prudente (pente réduite de moitié si elle monte) ou optimiste.
    const factor = scenario === 'pessimistic' ? 0.5 : scenario === 'optimistic' ? 1.5 : 1;
    const adjusted = slope >= 0 ? slope * factor : slope / factor;
    const forecast: number[] = [];
    for (let i = 1; i <= 6; i++) forecast.push(Math.max(0, Math.round(intercept + slope * (n - 1) + adjusted * i)));
    return { ...base, forecast, method: `Tendance linéaire sur ${n} mois complets`, monthlyTrend: round2(adjusted), history: months };
  }
}
