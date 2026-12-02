import { HttpException, HttpStatus, Injectable, Logger, Optional } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource } from 'typeorm';

const errorText = (e: unknown): string => (e instanceof Error ? e.message : String(e));

type Record_ = { count: number; resetAt: number; blockedUntil: number };

/**
 * Limiteur de tentatives PARTAGÉ : les compteurs vivent dans PostgreSQL (table « auth_attempts »), donc
 *  - ils survivent à un redémarrage de l'API ;
 *  - ils sont communs à toutes les instances (2 instances ne doublent plus le nombre d'essais permis) ;
 *  - l'incrément est ATOMIQUE (INSERT … ON CONFLICT DO UPDATE) : des requêtes simultanées ne passent pas entre les mailles.
 *
 * Sans base (tests unitaires : aucun DataSource) ou si la base ne répond pas, il retombe sur une table en mémoire, comme
 * l'ancienne version : une panne de base ne bloque jamais les connexions à elle seule (la connexion a besoin de la base de
 * toute façon), et l'erreur est journalisée.
 */
@Injectable()
export class LoginThrottleService {
  private readonly logger = new Logger('LoginThrottle');
  private readonly memory = new Map<string, Record_>();

  /** Fenêtre de comptage des échecs. */
  readonly WINDOW_MS = 15 * 60 * 1000;
  /** Durée du blocage une fois la limite atteinte. */
  readonly BLOCK_MS = 15 * 60 * 1000;

  constructor(@Optional() @InjectDataSource() private readonly ds?: DataSource) {}

  /** Lève 429 si la clé est bloquée. */
  async assertNotBlocked(key: string): Promise<void> {
    const now = Date.now();
    const until = await this.blockedUntil(key);
    if (until > now) {
      const mins = Math.ceil((until - now) / 60000);
      throw new HttpException(`Trop de tentatives. Réessayez dans ${mins} min.`, HttpStatus.TOO_MANY_REQUESTS);
    }
  }

  /** Compte un échec ; bloque la clé quand `max` échecs sont atteints dans la fenêtre. */
  async fail(key: string, max = 5): Promise<void> {
    const now = Date.now();
    if (this.ds) {
      try {
        await this.ds.query(
          `INSERT INTO "auth_attempts" ("key", "count", "resetAt", "blockedUntil")
           VALUES ($1, 1, $2::bigint, CASE WHEN 1 >= $3::int THEN $4::bigint ELSE 0 END)
           ON CONFLICT ("key") DO UPDATE SET
             "count" = CASE WHEN "auth_attempts"."resetAt" < $5::bigint THEN 1 ELSE "auth_attempts"."count" + 1 END,
             "resetAt" = CASE WHEN "auth_attempts"."resetAt" < $5::bigint THEN $2::bigint ELSE "auth_attempts"."resetAt" END,
             "blockedUntil" = CASE
               WHEN "auth_attempts"."resetAt" < $5::bigint THEN (CASE WHEN 1 >= $3::int THEN $4::bigint ELSE 0 END)
               WHEN "auth_attempts"."count" + 1 >= $3::int THEN $4::bigint
               ELSE "auth_attempts"."blockedUntil" END`,
          [key, now + this.WINDOW_MS, max, now + this.BLOCK_MS, now],
        );
        // Ménage occasionnel : les clés dont la fenêtre et le blocage sont écoulés ne servent plus à rien.
        if (Math.random() < 0.01) void this.purge();
        return;
      } catch (e) {
        this.logger.warn(`Compteur partagé indisponible, repli en mémoire : ${errorText(e)}`);
      }
    }
    this.failInMemory(key, max, now);
  }

  /** Efface le compteur (connexion réussie, adresse modifiée…). */
  async reset(key: string): Promise<void> {
    this.memory.delete(key);
    if (!this.ds) return;
    try {
      await this.ds.query(`DELETE FROM "auth_attempts" WHERE "key" = $1`, [key]);
    } catch (e) {
      this.logger.warn(`Compteur partagé indisponible : ${errorText(e)}`);
    }
  }

  /** Supprime les compteurs périmés (appelé de temps en temps, jamais bloquant). */
  async purge(): Promise<void> {
    const now = Date.now();
    for (const [k, r] of this.memory) if (r.resetAt < now && r.blockedUntil < now) this.memory.delete(k);
    if (!this.ds) return;
    try {
      await this.ds.query(`DELETE FROM "auth_attempts" WHERE "resetAt" < $1::bigint AND "blockedUntil" < $1::bigint`, [now]);
    } catch {
      /* sans importance : le prochain passage réessaiera */
    }
  }

  private async blockedUntil(key: string): Promise<number> {
    const mem = this.memory.get(key)?.blockedUntil ?? 0;
    if (!this.ds) return mem;
    try {
      const rows: Array<{ blockedUntil: string }> = await this.ds.query(`SELECT "blockedUntil" FROM "auth_attempts" WHERE "key" = $1`, [key]);
      return Math.max(mem, rows.length ? Number(rows[0].blockedUntil) : 0);
    } catch (e) {
      this.logger.warn(`Compteur partagé indisponible, repli en mémoire : ${errorText(e)}`);
      return mem;
    }
  }

  private failInMemory(key: string, max: number, now: number) {
    if (this.memory.size > 5000) {
      for (const [k, r] of this.memory) if (r.resetAt < now && r.blockedUntil < now) this.memory.delete(k);
    }
    let rec = this.memory.get(key);
    if (!rec || rec.resetAt < now) rec = { count: 0, resetAt: now + this.WINDOW_MS, blockedUntil: 0 };
    rec.count += 1;
    if (rec.count >= max) rec.blockedUntil = now + this.BLOCK_MS;
    this.memory.set(key, rec);
  }
}
