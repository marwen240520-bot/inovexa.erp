import type { INestApplication } from '@nestjs/common';
import { getDataSourceToken, getRepositoryToken } from '@nestjs/typeorm';
import { DataSource, In, Repository } from 'typeorm';
import { allowedOrigins, apiPublicUrl, isPublicHttps } from '../origins';
import { isSynchronizeEnabled } from '../../database/typeorm.config';
import { MailService } from '../mail/mail.service';
import { User } from '../../modules/users/entities/user.entity';
import type { SecurityFacts } from './security-report';
import { rlsDatabaseStatus, rlsEnabled, runAsSystem } from './tenant-context';
import { cookieAuthEnabled, tokenInBody } from './session-cookie';

export interface SecurityDeps {
  mail: Pick<MailService, 'isConfigured'>;
  users: Pick<Repository<User>, 'count'>;
  /** Pour vérifier ce que la base applique (Row-Level Security). Facultatif : sans elle, le contrôle est sauté. */
  db?: Pick<DataSource, 'query'>;
}

/** Relève l'état réel du serveur pour le rapport de sécurité. Ne lit que des indications : aucune valeur secrète n'en sort. */
export async function buildSecurityFacts({ mail, users, db }: SecurityDeps): Promise<SecurityFacts> {
  const secret = (process.env.JWT_SECRET || '').trim();
  let adminsWithoutTwoFactor: number | null = null;
  try {
    adminsWithoutTwoFactor = await users.count({ where: { role: In(['admin', 'super_admin']), isActive: true, twoFactorEnabled: false } });
  } catch {
    adminsWithoutTwoFactor = null;
  }
  const rls = rlsEnabled();
  let rlsDatabase: SecurityFacts['rlsDatabase'] = null;
  if (rls && db) {
    try {
      const s = await runAsSystem(() => rlsDatabaseStatus(db));
      rlsDatabase = { bypass: s.bypass, notForced: s.notForced.length, protectedTables: s.protectedTables };
    } catch {
      rlsDatabase = null;
    }
  }
  return {
    production: process.env.NODE_ENV === 'production',
    jwtSecretLength: secret.length,
    jwtSecretDistinct: new Set(secret).size,
    apiUrl: apiPublicUrl(),
    siteUrls: allowedOrigins().filter(isPublicHttps),
    synchronize: isSynchronizeEnabled(),
    swagger: process.env.ENABLE_SWAGGER === 'true',
    mailConfigured: mail.isConfigured(),
    backups: !!(process.env.BACKUP_PASSPHRASE && process.env.BACKUP_S3_URI),
    adminsWithoutTwoFactor,
    rlsEnabled: rls,
    rlsDatabase,
    sessionCookie: cookieAuthEnabled(),
    tokenLeavesBrowser: cookieAuthEnabled() && (!tokenInBody() || !!(process.env.AUTH_COOKIE_DOMAIN || '').trim()),
  };
}

/** Au démarrage : les mêmes relevés, en allant chercher les services dans l'application. */
export function collectSecurityFacts(app: INestApplication): Promise<SecurityFacts> {
  return buildSecurityFacts({
    mail: app.get(MailService, { strict: false }),
    users: app.get<Repository<User>>(getRepositoryToken(User), { strict: false }),
    db: app.get<DataSource>(getDataSourceToken(), { strict: false }),
  });
}
