import { Global, Injectable, Logger, Module, OnApplicationShutdown } from '@nestjs/common';
import PgBoss = require('pg-boss');
import { reportError } from '../observability/sentry';

/**
 * File de tâches en arrière-plan (PDF, emails, imports lourds) avec reprises automatiques.
 *
 *  - JOBS_ENABLED=true : pg-boss, dans la même base PostgreSQL (schéma « pgboss », créé au premier démarrage : le compte de la
 *    base doit pouvoir créer un schéma). Une tâche en échec est rejouée (JOBS_RETRIES fois, délai croissant) et survit à un
 *    redémarrage du serveur.
 *  - Sinon, ou si la file est injoignable : la tâche s'exécute tout de suite dans le processus, comme avant. Aucun changement
 *    de comportement tant que l'option n'est pas activée.
 * Les données d'une tâche passent en JSON : pas de Buffer ni d'objet complexe.
 */
export type JobHandler<T = unknown> = (data: T) => Promise<void>;
const msg = (e: unknown) => (e instanceof Error ? e.message : String(e));

@Injectable()
export class JobQueueService implements OnApplicationShutdown {
  private readonly log = new Logger('Tâches');
  private readonly handlers = new Map<string, JobHandler<never>>();
  private boss: PgBoss | null = null;
  private starting: Promise<void> | null = null;

  enabled(): boolean {
    return process.env.JOBS_ENABLED === 'true' && !!process.env.DATABASE_URL;
  }

  /** Déclare ce que fait une tâche. À appeler au démarrage du module qui en est propriétaire. */
  register<T>(name: string, handler: JobHandler<T>): void {
    this.handlers.set(name, handler as JobHandler<never>);
    if (this.boss) void this.boss.work(name, { batchSize: 1 }, (jobs) => this.run(name, jobs)).catch((e) => this.log.warn(`Worker « ${name} » : ${msg(e)}`));
  }

  private async run(name: string, jobs: Array<{ data: unknown }>) {
    const handler = this.handlers.get(name);
    if (!handler) throw new Error(`Tâche inconnue : ${name}`);
    for (const j of jobs) {
      try {
        await handler(j.data as never);
      } catch (e) {
        reportError(e, { job: name });
        throw e; // pg-boss rejoue selon la politique de reprise
      }
    }
  }

  private async start(): Promise<void> {
    if (this.boss || !this.enabled()) return;
    this.starting ??= (async () => {
      const boss = new PgBoss({ connectionString: process.env.DATABASE_URL, max: Number(process.env.JOBS_POOL) || 3 });
      boss.on('error', (e) => this.log.warn(`pg-boss : ${msg(e)}`));
      await boss.start();
      for (const name of this.handlers.keys()) {
        await boss.createQueue(name).catch(() => undefined);
        await boss.work(name, { batchSize: 1 }, (jobs) => this.run(name, jobs));
      }
      this.boss = boss;
      this.log.log(`File de tâches active (${this.handlers.size} type(s)).`);
    })().catch((e) => {
      this.log.warn(`File de tâches indisponible, exécution immédiate : ${msg(e)}`);
      this.starting = null;
      this.boss = null;
      process.env.JOBS_ENABLED = 'false';
    });
    await this.starting;
  }

  async onModuleInit() {
    await this.start();
  }

  /** Met une tâche en file ; renvoie true si elle est mise en file (false = exécutée sur place). */
  async enqueue<T>(name: string, data: T): Promise<boolean> {
    const handler = this.handlers.get(name);
    if (!handler) throw new Error(`Tâche inconnue : ${name}`);
    if (this.enabled()) {
      await this.start();
      if (this.boss) {
        try {
          await this.boss.createQueue(name).catch(() => undefined);
          await this.boss.send(name, data as object, { retryLimit: Number(process.env.JOBS_RETRIES) || 3, retryDelay: 30, retryBackoff: true });
          return true;
        } catch (e) {
          this.log.warn(`Mise en file impossible (« ${name} »), exécution immédiate : ${msg(e)}`);
        }
      }
    }
    try {
      await handler(data as never);
    } catch (e) {
      reportError(e, { job: name });
      this.log.warn(`Tâche « ${name} » en échec : ${msg(e)}`);
    }
    return false;
  }

  async onApplicationShutdown() {
    if (this.boss) await this.boss.stop({ graceful: true, timeout: 10_000 }).catch(() => undefined);
  }
}

@Global()
@Module({ providers: [JobQueueService], exports: [JobQueueService] })
export class JobsModule {}
