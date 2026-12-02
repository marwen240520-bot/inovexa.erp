import { Injectable, Logger, Optional } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { JwtService } from '@nestjs/jwt';
import { DataSource } from 'typeorm';
import { createHash, randomBytes, randomUUID } from 'crypto';
import type { Request, Response } from 'express';
import { AuditService } from '../../common/audit/audit.service';
import { readCookie, setSessionCookie } from '../../common/security/session-cookie';
import { REFRESH_COOKIE, clearRefreshCookie, refreshDays, refreshEnabled, setRefreshCookie } from '../../common/security/refresh-cookie';

const sha256 = (s: string) => createHash('sha256').update(s).digest('hex');
/** Deux onglets peuvent rafraîchir « en même temps » avec le même cookie : dans ce court délai, ce n'est pas un vol. */
export const reuseGraceMs = (): number => (process.env.REFRESH_REUSE_GRACE_MS !== undefined ? Number(process.env.REFRESH_REUSE_GRACE_MS) : 10_000);
const absoluteDays = () => Math.max(1, Number(process.env.REFRESH_ABSOLUTE_DAYS) || 90);

export type RefreshOutcome =
  | { ok: true }
  | { ok: false; status: 401 | 409; code: 'REFRESH_INVALID' | 'REFRESH_REUSED' | 'REFRESH_IN_PROGRESS' };

/**
 * Jetons de rafraîchissement rotatifs, avec détection de réutilisation.
 *  - connexion : `issue` crée une NOUVELLE famille (un navigateur = une famille) ;
 *  - `rotate` : le jeton présenté est marqué utilisé (UPDATE atomique) et remplacé par un nouveau ; un nouveau jeton d'accès part
 *    dans son cookie. Un jeton déjà utilisé qui revient après le délai de grâce = vol probable → toute la famille est révoquée ;
 *  - déconnexion : la famille est révoquée ; changement de mot de passe / « se déconnecter partout » : users.tokenVersion change
 *    et tous les jetons de rafraîchissement existants deviennent invalides.
 * Désactivé sans AUTH_REFRESH=true (et AUTH_COOKIE=true).
 */
@Injectable()
export class RefreshTokenService {
  private readonly logger = new Logger('Refresh');

  constructor(
    @InjectDataSource() private readonly ds: DataSource,
    private readonly jwt: JwtService,
    @Optional() private readonly audit?: AuditService,
  ) {}

  /** Nouvelle famille, posée dans le cookie de la réponse (connexion, inscription…). */
  async issue(res: Response, userId: number, tokenVersion: number): Promise<void> {
    if (!refreshEnabled()) return;
    await this.create(res, userId, tokenVersion, randomUUID(), new Date());
    if (Math.random() < 0.02) void this.purge();
  }

  async rotate(req: Request, res: Response): Promise<RefreshOutcome> {
    if (!refreshEnabled()) return { ok: false, status: 401, code: 'REFRESH_INVALID' };
    const raw = readCookie(req.headers.cookie, REFRESH_COOKIE);
    if (!raw) return this.refuse(res, 401, 'REFRESH_INVALID');
    const hash = sha256(raw);
    const rows: Array<{ id: number; userId: number; familyId: string; tokenVersion: number; familyStartedAt: Date; expiresAt: Date; usedAt: Date | null; revokedAt: Date | null }> =
      await this.ds.query(`SELECT * FROM "refresh_tokens" WHERE "tokenHash" = $1`, [hash]);
    const row = rows[0];
    if (!row || row.revokedAt) return this.refuse(res, 401, 'REFRESH_INVALID');

    // Jeton déjà utilisé : course entre deux onglets (délai de grâce) ou réutilisation d'un jeton volé (famille révoquée).
    if (row.usedAt) {
      if (Date.now() - new Date(row.usedAt).getTime() <= reuseGraceMs()) return { ok: false, status: 409, code: 'REFRESH_IN_PROGRESS' };
      await this.ds.query(`UPDATE "refresh_tokens" SET "revokedAt" = now() WHERE "familyId" = $1 AND "revokedAt" IS NULL`, [row.familyId]);
      this.logger.warn(`Jeton de rafraîchissement réutilisé (utilisateur ${row.userId}) : famille révoquée.`);
      void this.audit?.record({ userId: row.userId, actorId: row.userId, action: 'refresh_reuse_detected', entity: 'auth', status: 401 });
      return this.refuse(res, 401, 'REFRESH_REUSED');
    }
    if (new Date(row.expiresAt).getTime() < Date.now()) return this.refuse(res, 401, 'REFRESH_INVALID');
    if (new Date(row.familyStartedAt).getTime() + absoluteDays() * 86_400_000 < Date.now()) return this.refuse(res, 401, 'REFRESH_INVALID');

    const users: Array<{ id: number; email: string; role: string; tokenVersion: number; isActive: boolean }> =
      await this.ds.query(`SELECT "id", "email", "role", "tokenVersion", "isActive" FROM "users" WHERE "id" = $1`, [row.userId]);
    const user = users[0];
    if (!user || user.isActive === false || (user.tokenVersion ?? 0) !== (row.tokenVersion ?? 0)) return this.refuse(res, 401, 'REFRESH_INVALID');

    // Atomique : un seul des appels simultanés « gagne » ce jeton.
    // (TypeORM renvoie [lignes, nombre] pour un UPDATE … RETURNING.)
    const result: unknown[] = await this.ds.query(`UPDATE "refresh_tokens" SET "usedAt" = now() WHERE "id" = $1 AND "usedAt" IS NULL AND "revokedAt" IS NULL RETURNING "id"`, [row.id]);
    const won = Array.isArray(result[0]) ? (result[0] as unknown[]) : result;
    if (!won.length) return { ok: false, status: 409, code: 'REFRESH_IN_PROGRESS' };

    await this.create(res, user.id, user.tokenVersion ?? 0, row.familyId, new Date(row.familyStartedAt));
    setSessionCookie(res, this.jwt.sign({ userId: user.id, email: user.email, role: user.role, tv: user.tokenVersion ?? 0 }));
    return { ok: true };
  }

  /** Déconnexion de ce navigateur : la famille du cookie présenté est révoquée. */
  async revokeFromRequest(req: Request): Promise<void> {
    const raw = readCookie(req.headers.cookie, REFRESH_COOKIE);
    if (!raw) return;
    try {
      await this.ds.query(
        `UPDATE "refresh_tokens" SET "revokedAt" = now() WHERE "revokedAt" IS NULL AND "familyId" IN (SELECT "familyId" FROM "refresh_tokens" WHERE "tokenHash" = $1)`,
        [sha256(raw)],
      );
    } catch (e) {
      this.logger.warn(`Révocation impossible : ${e instanceof Error ? e.message : String(e)}`);
    }
  }

  async purge(): Promise<void> {
    try {
      await this.ds.query(`DELETE FROM "refresh_tokens" WHERE "expiresAt" < now() - interval '7 days'`);
    } catch { /* le prochain passage réessaiera */ }
  }

  private async create(res: Response, userId: number, tokenVersion: number, familyId: string, familyStartedAt: Date) {
    const token = randomBytes(48).toString('base64url');
    const expiresAt = new Date(Date.now() + refreshDays() * 86_400_000);
    await this.ds.query(
      `INSERT INTO "refresh_tokens" ("userId", "familyId", "tokenHash", "tokenVersion", "familyStartedAt", "expiresAt") VALUES ($1, $2, $3, $4, $5, $6)`,
      [userId, familyId, sha256(token), tokenVersion, familyStartedAt, expiresAt],
    );
    setRefreshCookie(res, token, refreshDays() * 86_400);
  }

  private refuse(res: Response, status: 401 | 409, code: 'REFRESH_INVALID' | 'REFRESH_REUSED' | 'REFRESH_IN_PROGRESS'): RefreshOutcome {
    clearRefreshCookie(res);
    return { ok: false, status, code };
  }
}

