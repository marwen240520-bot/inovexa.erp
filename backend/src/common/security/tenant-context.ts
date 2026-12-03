import { AsyncLocalStorage } from 'async_hooks';
import { CallHandler, ExecutionContext, Injectable, Logger, NestInterceptor, OnApplicationBootstrap } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import type { NextFunction, Request, Response } from 'express';
import { DataSource } from 'typeorm';
import { Observable } from 'rxjs';
import { isPlatformAdmin } from '../../modules/saas/account-access';

/**
 * Row-Level Security PostgreSQL — contexte de société (« tenant »).
 *
 * Chaque connexion prise dans le pool reçoit `app.user_id`, que lisent les politiques `tenant_isolation` des tables protégées
 * (fonction `app_tenant_matches`, migration RowLevelSecurityFailClosed) :
 *   - '<id>' : une société → la base ne montre et n'accepte QUE ses lignes ;
 *   - '*'    : contexte système DÉCLARÉ (routes publiques, administrateurs, transporteurs, migrations, tâches système) → tout ;
 *   - ''     : aucun contexte déclaré → la base ne montre AUCUNE ligne protégée et refuse toute écriture.
 *
 * Le dernier cas est le principe « refus par défaut » : un code qui tourne hors requête (minuterie, tâche de fond, nouveau point
 * d'entrée) sans avoir déclaré pour qui il travaille échoue de façon visible au lieu de voir toutes les sociétés. Pour un tel
 * code : `runInTenant(id, …)` (une société) ou `runAsSystem(…)` (toutes, à réserver aux tâches de la plateforme).
 *
 * Déroulement d'une requête HTTP :
 *   1. `tenantRequestScope` (main.ts) ouvre le contexte de la requête à '*' (routes publiques : connexion, inscription…) ;
 *   2. dès que JwtAuthGuard a authentifié un client ou un membre d'équipe, `scopeRequestTo` le RESTREINT à sa société —
 *      avant les autres gardes et le contrôleur ;
 *   3. TenantContextInterceptor rattrape les applications montées sans main.ts (tests) et réapplique la même décision.
 *
 * Activation : par défaut en production (RLS_ENABLED=false pour couper), sur demande ailleurs (RLS_ENABLED=true).
 * RLS coupé : chaque connexion reçoit '*' — exactement le comportement d'avant, quel que soit le rôle de la base.
 *
 * ⚠️ PostgreSQL n'applique jamais les politiques à un super-utilisateur ni à un rôle BYPASSRLS : TenantContextBootstrap le vérifie
 *    au démarrage et le signale en erreur (voir aussi le rapport de sécurité et docs/RLS.md).
 */

/** Valeur de `app.user_id` pour « toutes les sociétés » (contexte système déclaré). */
export const ALL_TENANTS = '*';

interface TenantScope {
  /** '<id de la société>' ou ALL_TENANTS */
  tenant: string;
}
const storage = new AsyncLocalStorage<TenantScope>();

/** RLS actif ? Oui par défaut en production ; RLS_ENABLED=true|false décide explicitement. */
export const rlsEnabled = (): boolean => {
  const flag = (process.env.RLS_ENABLED || '').trim().toLowerCase();
  if (flag === 'true') return true;
  if (flag === 'false') return false;
  return process.env.NODE_ENV === 'production';
};

/** Société de la requête en cours, ou null (hors contexte, ou contexte « toutes les sociétés »). */
export const currentTenant = (): number | null => {
  const tenant = storage.getStore()?.tenant;
  return tenant && tenant !== ALL_TENANTS ? Number(tenant) : null;
};

/** Valeur brute du contexte : '<id>', ALL_TENANTS, ou null si aucun contexte n'a été déclaré. */
export const currentScope = (): string | null => storage.getStore()?.tenant ?? null;

/** Exécute `fn` pour UNE société (ex. une tâche de fond qui agit pour un client précis). */
export const runInTenant = <T>(tenantId: number, fn: () => T): T => {
  if (!Number.isInteger(tenantId) || tenantId <= 0) throw new Error(`runInTenant : identifiant de société invalide (${tenantId})`);
  return storage.run({ tenant: String(tenantId) }, fn);
};

/** Exécute `fn` pour TOUTES les sociétés : migrations, contenu de départ, tâches de la plateforme. À utiliser avec parcimonie. */
export const runAsSystem = <T>(fn: () => T): T => storage.run({ tenant: ALL_TENANTS }, fn);

/** Cette personne doit-elle être cloisonnée à sa société ? (client et équipe : oui ; administrateur, transporteur : non) */
export const isTenantScoped = (user: { role?: string; userId?: number } | null | undefined): boolean =>
  !!user && Number.isInteger(user.userId) && !isPlatformAdmin(user.role) && user.role !== 'transporteur';

type ScopedRequest = { user?: { role?: string; userId?: number }; __tenantScope?: string };

/**
 * Restreint la requête en cours à la société de la personne authentifiée (appelé par JwtAuthGuard).
 * Administrateurs et transporteurs gardent « toutes les sociétés » : leurs routes sont protégées par leurs propres gardes.
 */
export function scopeRequestTo(req: ScopedRequest): void {
  const value = isTenantScoped(req.user) ? String(req.user!.userId) : ALL_TENANTS;
  req.__tenantScope = value;
  const store = storage.getStore();
  if (store) store.tenant = value;
}

/** Valeur à poser sur une connexion prise MAINTENANT dans le pool. */
export function tenantSetting(): string {
  if (!rlsEnabled()) return ALL_TENANTS;
  return storage.getStore()?.tenant ?? '';
}

/**
 * Fait suivre à chaque connexion prise dans le pool le contexte en cours.
 * On enveloppe `obtainMasterConnection` du pilote TypeORM : toutes les requêtes (dépôts, QueryBuilder, transactions,
 * requêtes brutes, migrations) passent par là. Un seul aller-retour supplémentaire quand la valeur change sur la connexion.
 * Installé AVANT l'initialisation de la source de données (voir app.module.ts), pour couvrir aussi les migrations.
 */
export function installTenantConnections(ds: DataSource): void {
  type PgConnection = { query: (sql: string, params: string[]) => Promise<unknown>; __tenant?: string };
  type Driver = { __tenantInstalled?: boolean; obtainMasterConnection?: () => Promise<[PgConnection, (err?: Error) => void]> };
  const driver = ds.driver as unknown as Driver;
  if (!driver || driver.__tenantInstalled) return;
  if (typeof driver.obtainMasterConnection !== 'function') {
    // Les politiques de la base exigent ce réglage : mieux vaut un arrêt explicite qu'une API qui ne voit plus rien.
    throw new Error('RLS : le pilote TypeORM n’expose plus obtainMasterConnection (mise à jour de TypeORM ?). Adapter common/security/tenant-context.ts.');
  }
  driver.__tenantInstalled = true;
  const original = driver.obtainMasterConnection.bind(driver);
  driver.obtainMasterConnection = async () => {
    const [connection, release] = await original();
    const wanted = tenantSetting();
    if (connection.__tenant !== wanted) {
      try {
        await connection.query(`SELECT set_config('app.user_id', $1, false)`, [wanted]);
        connection.__tenant = wanted;
      } catch (e) {
        release(e as Error);
        throw e;
      }
    }
    return [connection, release];
  };
}

/**
 * Middleware Express (main.ts, après la lecture des corps) : ouvre le contexte de chaque requête HTTP.
 * Valeur de départ « toutes les sociétés » : les routes publiques (connexion, inscription, site) en ont besoin ; JwtAuthGuard
 * restreint ensuite à la société dès que la personne est authentifiée.
 */
export function tenantRequestScope(_req: Request, _res: Response, next: NextFunction): void {
  storage.run({ tenant: ALL_TENANTS }, () => next());
}

@Injectable()
export class TenantContextInterceptor implements NestInterceptor {
  intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    if (context.getType() !== 'http') return next.handle();
    const req = context.switchToHttp().getRequest<ScopedRequest>();
    const decided = req?.__tenantScope;
    const store = storage.getStore();
    if (store) {
      if (decided) store.tenant = decided;
      return next.handle();
    }
    // Application montée sans main.ts (tests) : pas de contexte de requête, on l'ouvre ici avec la même décision.
    // Le gestionnaire s'exécute à l'abonnement : on s'abonne DANS le contexte pour que toutes ses requêtes le voient.
    return new Observable((subscriber) => storage.run({ tenant: decided ?? ALL_TENANTS }, () => next.handle().subscribe(subscriber)));
  }
}

export interface RlsDatabaseStatus {
  role: string;
  /** super-utilisateur ou BYPASSRLS : la base ignore toutes les politiques */
  bypass: boolean;
  /** tables protégées par une politique tenant_isolation */
  protectedTables: number;
  /** tables protégées sans FORCE ROW LEVEL SECURITY (leur propriétaire passerait outre) */
  notForced: string[];
}

/** Ce que la base applique vraiment (rôle courant, tables protégées). Ne lit que le catalogue PostgreSQL. */
export async function rlsDatabaseStatus(ds: Pick<DataSource, 'query'>): Promise<RlsDatabaseStatus> {
  const [role] = await ds.query(`SELECT current_user AS role, rolsuper, rolbypassrls FROM pg_roles WHERE rolname = current_user`);
  const tables: Array<{ t: string; forced: boolean }> = await ds.query(
    `SELECT c.relname AS t, c.relforcerowsecurity AS forced FROM pg_policy p JOIN pg_class c ON c.oid = p.polrelid
      WHERE p.polname = 'tenant_isolation' AND c.relrowsecurity ORDER BY 1`,
  );
  return {
    role: role?.role ?? '?',
    bypass: !!(role?.rolsuper || role?.rolbypassrls),
    protectedTables: tables.length,
    notForced: tables.filter((x) => !x.forced).map((x) => x.t),
  };
}

/** Au démarrage : dit clairement si la base applique le cloisonnement, et pourquoi pas sinon. */
@Injectable()
export class TenantContextBootstrap implements OnApplicationBootstrap {
  private readonly log = new Logger('RLS');
  constructor(@InjectDataSource() private readonly ds: DataSource) {}

  async onApplicationBootstrap() {
    if (!rlsEnabled()) {
      if (process.env.NODE_ENV === 'production') this.log.warn('Cloisonnement par société (Row-Level Security) DÉSACTIVÉ (RLS_ENABLED=false) : seule la vérification du code protège les données.');
      return;
    }
    try {
      const s = await runAsSystem(() => rlsDatabaseStatus(this.ds));
      if (s.bypass) {
        this.log.error(`RLS_ENABLED est actif mais le rôle « ${s.role} » est super-utilisateur ou BYPASSRLS : PostgreSQL IGNORE les politiques. Connectez l'API avec un rôle ordinaire (docs/RLS.md).`);
      } else if (s.notForced.length) {
        this.log.error(`RLS : ${s.notForced.length} table(s) protégée(s) sans FORCE ROW LEVEL SECURITY (${s.notForced.slice(0, 5).join(', ')}…) : leur propriétaire passe outre.`);
      } else {
        this.log.log(`Cloisonnement par société (Row-Level Security) actif et appliqué par la base : rôle « ${s.role} », ${s.protectedTables} tables protégées.`);
      }
    } catch (e) {
      this.log.warn(`RLS : état de la base non vérifiable (${e instanceof Error ? e.message : String(e)}).`);
    }
  }
}
