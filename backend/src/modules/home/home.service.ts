import { Injectable, Logger } from '@nestjs/common';
import { DataSource } from 'typeorm';
import type { AuthUser } from '../../common/authed-request';
import { PermissionsService } from '../auth/permissions.service';
import { isModuleEnabled, isPlatformAdmin } from '../saas/account-access';
import { ChartView, HOME_CHARTS, HomeChartDef, shapeChart } from './home.charts';
import { HOME_KPIS, HomeKpiDef, SOURCES, SourceKey, toneOf } from './home.kpis';

export const ACTIVITY_PERIODS = ['day', 'week', 'month', 'quarter', 'year'] as const;
export type ActivityPeriod = (typeof ACTIVITY_PERIODS)[number];

/**
 * Découpage de chaque période (début, pas, nombre de tranches) — mêmes périodes que l'ancien tableau de bord :
 *  jour = 7 derniers jours · semaine = 4 dernières semaines · mois = les 12 mois de l'année · trimestre = les 4 de l'année · année = 5 ans.
 * Textes SQL fixes (jamais construits à partir d'une saisie) : la période arrive validée par le DTO.
 */
const PERIODS: Record<ActivityPeriod, { start: string; step: string; n: number }> = {
  day: { start: '(CURRENT_DATE - 6)', step: `interval '1 day'`, n: 7 },
  week: { start: `(date_trunc('week', CURRENT_DATE)::date - 21)`, step: `interval '7 days'`, n: 4 },
  month: { start: `date_trunc('year', CURRENT_DATE)::date`, step: `interval '1 month'`, n: 12 },
  quarter: { start: `date_trunc('year', CURRENT_DATE)::date`, step: `interval '3 months'`, n: 4 },
  year: { start: `(date_trunc('year', CURRENT_DATE) - interval '4 years')::date`, step: `interval '1 year'`, n: 5 },
};

/** Nombre de tables lues en même temps pour un accueil. */
const PARALLEL_SOURCES = 6;
/** Nombre de graphiques lus en même temps. */
const PARALLEL_CHARTS = 6;

const num = (v: unknown): number | null => {
  if (v === null || v === undefined) return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
};

/** Ce qu'il faut savoir de la personne connectée pour décider quels indicateurs elle reçoit. */
type Viewer = Pick<AuthUser, 'role' | 'isTeamMember' | 'permissions' | 'modules'>;

/**
 * Accueil : indicateurs et graphiques de chaque module ouvert, et activité récente de la société.
 *
 * Règles (testées) :
 *  - un indicateur (ou un graphique) n'est calculé que si son module est OUVERT pour la société (users.modules) ET si la personne a
 *    le droit de lire la page qu'il résume (permissions) : sinon il n'est ni lu ni envoyé ;
 *  - toutes les requêtes filtrent sur la société (`$1` = req.user.userId, jamais une valeur de l'URL) et passent par la
 *    connexion de la requête, donc sous la protection RLS de la base ;
 *  - les indicateurs d'une même table partagent UNE requête ; une table illisible n'efface pas le reste du tableau de bord.
 */
@Injectable()
export class HomeService {
  private readonly log = new Logger(HomeService.name);

  constructor(private readonly ds: DataSource, private readonly permissions: PermissionsService) {}

  /** L'accueil concerne les comptes de l'ERP : ni l'administrateur de la plateforme, ni les transporteurs (leur espace est à part). */
  private hasHome(viewer: Pick<Viewer, 'role'>): boolean {
    return !isPlatformAdmin(viewer.role) && viewer.role !== 'transporteur';
  }

  /** Indicateurs que cette personne a le droit de voir, d'après les modules ouverts et ses droits. */
  visibleKpis(viewer: Viewer): HomeKpiDef[] {
    if (!this.hasHome(viewer)) return [];
    return HOME_KPIS.filter((k) => isModuleEnabled(viewer.modules, k.module) && k.perm.every((p) => this.permissions.allows(viewer, p)));
  }

  /** Graphiques que cette personne a le droit de voir : mêmes règles que les indicateurs (module ouvert, droits de lecture). */
  visibleCharts(viewer: Viewer): HomeChartDef[] {
    if (!this.hasHome(viewer)) return [];
    return HOME_CHARTS.filter((c) => isModuleEnabled(viewer.modules, c.module) && c.perm.every((p) => this.permissions.allows(viewer, p)));
  }

  private can(viewer: Viewer, module: string, perm: string): boolean {
    return this.hasHome(viewer) && isModuleEnabled(viewer.modules, module) && this.permissions.allows(viewer, perm);
  }

  /** Requête d'une source : une colonne par indicateur (et une colonne « __p » pour le mois précédent). */
  buildQuery(source: SourceKey, defs: HomeKpiDef[]): string {
    const src = SOURCES[source];
    const columns = defs.flatMap((d) => [`(${d.expr})::float8 AS "${d.id}"`, ...(d.prev ? [`(${d.prev})::float8 AS "${d.id}__p"`] : [])]);
    return `SELECT ${columns.join(', ')}${src.from ? ` FROM ${src.from} WHERE ${src.where}` : ''}`;
  }

  private async readSource(user: AuthUser, source: SourceKey, defs: HomeKpiDef[]): Promise<Record<string, unknown> | null> {
    try {
      // Source personnelle (assistant) : la personne connectée et son statut de propriétaire, en plus de la société.
      const params = SOURCES[source].actor ? [user.userId, user.actorId, this.permissions.isOwnerLike(user.role, user.isTeamMember)] : [user.userId];
      const rows: Array<Record<string, unknown>> = await this.ds.query(this.buildQuery(source, defs), params);
      return rows[0] ?? null;
    } catch (e) {
      this.log.warn(`Indicateurs « ${source} » indisponibles : ${(e as Error).message}`);
      return null;
    }
  }

  /** Indicateurs de tous les modules ouverts, avec le mois précédent quand l'écran peut afficher une évolution. */
  async overview(user: AuthUser) {
    const defs = this.visibleKpis(user);
    const bySource = new Map<SourceKey, HomeKpiDef[]>();
    for (const d of defs) bySource.set(d.source, [...(bySource.get(d.source) ?? []), d]);

    const values = new Map<string, { value: number | null; previous: number | null }>();
    // Par petits groupes : un accueil ne doit pas occuper toutes les connexions de la base à lui seul.
    const sources = [...bySource];
    for (let i = 0; i < sources.length; i += PARALLEL_SOURCES) {
      await Promise.all(
        sources.slice(i, i + PARALLEL_SOURCES).map(async ([source, list]) => {
          const row = await this.readSource(user, source, list);
          for (const d of list) values.set(d.id, { value: num(row?.[d.id]), previous: d.prev ? num(row?.[`${d.id}__p`]) : null });
        }),
      );
    }

    return {
      generatedAt: new Date().toISOString(),
      kpis: defs.map((d) => {
        const v = values.get(d.id) ?? { value: null, previous: null };
        return {
          id: d.id, entry: d.entry, module: d.module, label: d.label, format: d.format, tone: toneOf(d, v.value), href: d.href,
          value: v.value, previous: v.previous, ...(d.feature ? { feature: d.feature } : {}),
        };
      }),
    };
  }

  private async readChart(user: AuthUser, def: HomeChartDef): Promise<ChartView> {
    try {
      // Source personnelle (assistant) : la personne connectée et son statut de propriétaire, en plus de la société.
      const params = def.actor ? [user.userId, user.actorId, this.permissions.isOwnerLike(user.role, user.isTeamMember)] : [user.userId];
      const rows: Array<Record<string, unknown>> = await this.ds.query(def.sql, params);
      return shapeChart(def, rows);
    } catch (e) {
      // Un graphique illisible n'efface ni les autres graphiques ni les indicateurs.
      this.log.warn(`Graphique « ${def.id} » indisponible : ${(e as Error).message}`);
      return shapeChart(def, null);
    }
  }

  /** Un graphique au moins par module ouvert : barres, anneau, segments, classement ou avancement (voir home.charts.ts). */
  async charts(user: AuthUser) {
    const defs = this.visibleCharts(user);
    const done = new Map<string, ChartView>();
    // Par petits groupes : un accueil ne doit pas occuper toutes les connexions de la base à lui seul.
    for (let i = 0; i < defs.length; i += PARALLEL_CHARTS) {
      await Promise.all(defs.slice(i, i + PARALLEL_CHARTS).map(async (d) => { done.set(d.id, await this.readChart(user, d)); }));
    }
    return { generatedAt: new Date().toISOString(), charts: defs.map((d) => done.get(d.id) as ChartView) };
  }

  /**
   * Activité : ventes et achats par tranche de la période, meilleurs produits et clients de la période, dernières pièces.
   * Chaque bloc n'existe que si le module est ouvert et lisible ; sinon il vaut `null`.
   */
  async activity(user: AuthUser, period: ActivityPeriod) {
    const cfg = PERIODS[period] ?? PERIODS.month;
    const company = user.userId;
    const canSales = this.can(user, 'sales', 'sales:view');
    const canPurchases = this.can(user, 'purchases', 'purchases:view');
    const canOrders = this.can(user, 'orders', 'orders:view');
    const canDocs = this.can(user, 'invoices', 'documents:view');

    let buckets: Array<{ from: string; to: string }> | null = null;
    let sales: number[] | null = null;
    let purchases: number[] | null = null;
    if (canSales || canPurchases) {
      const part = (table: string, name: string) =>
        `, (SELECT COALESCE(SUM(t."total"), 0) FROM "${table}" t WHERE t."userId" = $1 AND t."status" IS DISTINCT FROM 'cancelled' AND t."createdAt" >= b.d AND t."createdAt" < b.e)::float8 AS ${name}`;
      const rows: Array<{ d: string; e: string; sales?: number; purchases?: number }> = await this.ds.query(
        `WITH b AS (SELECT g::date AS d, (g + ${cfg.step})::date AS e FROM generate_series(${cfg.start}::timestamp, ${cfg.start}::timestamp + ${cfg.step} * ${cfg.n - 1}, ${cfg.step}) g)`
        + ` SELECT to_char(b.d, 'YYYY-MM-DD') AS d, to_char(b.e, 'YYYY-MM-DD') AS e${canSales ? part('sales', 'sales') : ''}${canPurchases ? part('purchases', 'purchases') : ''} FROM b ORDER BY b.d`,
        [company],
      );
      buckets = rows.map((r) => ({ from: r.d, to: r.e }));
      sales = canSales ? rows.map((r) => Number(r.sales ?? 0)) : null;
      purchases = canPurchases ? rows.map((r) => Number(r.purchases ?? 0)) : null;
    }

    const window = buckets && buckets.length ? [buckets[0].from, buckets[buckets.length - 1].to] : null;
    const top = async (column: 'productName' | 'clientName') =>
      this.ds.query(
        `SELECT "${column}" AS name, SUM("total")::float8 AS amount FROM "sales" WHERE "userId" = $1 AND "status" IS DISTINCT FROM 'cancelled' AND "createdAt" >= $2 AND "createdAt" < $3 AND "${column}" IS NOT NULL AND BTRIM("${column}") <> ''`
        + ` GROUP BY 1 ORDER BY 2 DESC, 1 LIMIT 5`,
        [company, ...window!],
      ) as Promise<Array<{ name: string; amount: number }>>;
    const [topProducts, topClients] = canSales && window ? await Promise.all([top('productName'), top('clientName')]) : [null, null];

    const parts: string[] = [];
    if (canOrders) parts.push(`(SELECT 'order' AS kind, o."id", o."createdAt" AS at, o."total"::float8 AS amount, o."clientName" AS party, o."status" AS status, NULL::text AS ref, NULL::text AS dtype FROM "orders" o WHERE o."userId" = $1 ORDER BY o."createdAt" DESC LIMIT 8)`);
    if (canDocs) parts.push(`(SELECT 'document' AS kind, d."id", d."createdAt" AS at, d."totalTTC"::float8 AS amount, d."partyName" AS party, d."status" AS status, d."number" AS ref, d."type"::text AS dtype FROM "documents" d WHERE d."userId" = $1 AND d."type" = 'invoice' AND d."status" <> 'cancelled' ORDER BY d."createdAt" DESC LIMIT 8)`);
    if (canSales) parts.push(`(SELECT 'sale' AS kind, s."id", s."createdAt" AS at, s."total"::float8 AS amount, s."clientName" AS party, s."status" AS status, s."ticketNumber" AS ref, NULL::text AS dtype FROM "sales" s WHERE s."userId" = $1 ORDER BY s."createdAt" DESC LIMIT 8)`);
    const recent = parts.length
      ? await this.ds.query(`SELECT * FROM (${parts.join(' UNION ALL ')}) u ORDER BY at DESC, id DESC LIMIT 8`, [company])
      : null;

    return {
      generatedAt: new Date().toISOString(),
      period, buckets, sales, purchases,
      topProducts, topClients,
      recent: recent && (recent as Array<Record<string, unknown>>).map((r) => ({
        kind: r.kind, id: Number(r.id), at: r.at instanceof Date ? r.at.toISOString() : String(r.at), amount: num(r.amount) ?? 0,
        party: (r.party as string | null) ?? null, status: (r.status as string | null) ?? null, ref: (r.ref as string | null) ?? null, type: (r.dtype as string | null) ?? null,
      })),
    };
  }
}
