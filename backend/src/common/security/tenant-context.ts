import { AsyncLocalStorage } from 'async_hooks';
import { CallHandler, ExecutionContext, Injectable, Logger, NestInterceptor, OnModuleInit } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource } from 'typeorm';
import { Observable } from 'rxjs';
import { isPlatformAdmin } from '../../modules/saas/account-access';

/**
 * Row-Level Security PostgreSQL — contexte de société (« tenant »).
 *
 * Principe : chaque requête d'un client connecté s'exécute avec l'identifiant de SA société (`userId` du jeton). Chaque
 * connexion à la base reçoit `SET app.user_id = <société>` au moment où elle est prise dans le pool, et les tables
 * protégées (voir la migration RowLevelSecurityPilot) ne laissent voir et écrire QUE les lignes de cette société —
 * même si le code d'un service oublie son `WHERE userId = …`.
 *
 * Activation : RLS_ENABLED=true. Sans elle, rien n'est posé et les politiques de la base laissent tout passer
 * (aucune société définie = comportement d'avant).
 *
 * ⚠️ PostgreSQL ne fait pas respecter les politiques aux super-utilisateurs : l'API doit se connecter avec un rôle
 *    ordinaire (propriétaire des tables, sans SUPERUSER ni BYPASSRLS) — la migration utilise FORCE ROW LEVEL SECURITY pour
 *    que le propriétaire des tables soit lui aussi soumis aux politiques. Voir docs/RLS.md.
 *
 * Exclus du contexte (ils voient toutes les sociétés, comme avant) : les administrateurs de la plateforme, les transporteurs,
 * les routes sans connexion et les scripts (migrations, create-admin).
 */
const storage = new AsyncLocalStorage<{ tenantId: number | null }>();

export const rlsEnabled = (): boolean => process.env.RLS_ENABLED === 'true';

/** Société de la requête en cours, ou null hors contexte. */
export const currentTenant = (): number | null => storage.getStore()?.tenantId ?? null;

/** Exécute `fn` dans le contexte d'une société (utile pour un travail de fond qui agit pour une société précise). */
export const runInTenant = <T>(tenantId: number | null, fn: () => T): T => storage.run({ tenantId }, fn);

/** Cette personne doit-elle être cloisonnée à sa société ? (client et équipe : oui ; administrateur, transporteur : non) */
export const isTenantScoped = (user: { role?: string; userId?: number } | null | undefined): boolean =>
  !!user && Number.isInteger(user.userId) && !isPlatformAdmin(user.role) && user.role !== 'transporteur';

/**
 * Fait suivre à chaque connexion prise dans le pool la société de la requête en cours.
 * On enveloppe `obtainMasterConnection` du pilote TypeORM : toutes les requêtes (dépôts, QueryBuilder, transactions,
 * requêtes brutes) passent par là. Un seul aller-retour supplémentaire quand la société change sur la connexion.
 */
export function installTenantConnections(ds: DataSource): void {
  type PgConnection = { query: (sql: string, params: string[]) => Promise<unknown>; __tenant?: string };
  type Driver = { __tenantInstalled?: boolean; obtainMasterConnection?: () => Promise<[PgConnection, (err?: Error) => void]> };
  const driver = ds.driver as unknown as Driver;
  if (!driver || driver.__tenantInstalled || typeof driver.obtainMasterConnection !== 'function') return;
  driver.__tenantInstalled = true;
  const original = driver.obtainMasterConnection.bind(driver);
  driver.obtainMasterConnection = async () => {
    const [connection, release] = await original();
    const wanted = currentTenant() === null ? '' : String(currentTenant());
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

@Injectable()
export class TenantContextInterceptor implements NestInterceptor {
  intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    if (!rlsEnabled() || context.getType() !== 'http') return next.handle();
    const user = context.switchToHttp().getRequest()?.user;
    if (!isTenantScoped(user)) return next.handle();
    // Le gestionnaire s'exécute à l'abonnement : on s'abonne DANS le contexte pour que toutes ses requêtes le voient.
    return new Observable((subscriber) => storage.run({ tenantId: user.userId }, () => next.handle().subscribe(subscriber)));
  }
}

@Injectable()
export class TenantContextBootstrap implements OnModuleInit {
  constructor(@InjectDataSource() private readonly ds: DataSource) {}
  onModuleInit() {
    if (!rlsEnabled()) return;
    installTenantConnections(this.ds);
    new Logger('RLS').log('Cloisonnement par société (Row-Level Security) actif.');
  }
}
