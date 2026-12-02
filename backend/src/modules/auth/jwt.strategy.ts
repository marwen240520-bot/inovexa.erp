import { Injectable, UnauthorizedException } from '@nestjs/common';
import { PassportStrategy } from '@nestjs/passport';
import { Strategy } from 'passport-jwt';
import { extractToken } from '../../common/security/session-cookie';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { User } from '../users/entities/user.entity';
import { SaasSettingsService } from '../saas/saas-settings.service';
import { effectiveModules, resolveAccess } from '../saas/account-access';
import type { AuthedRequest } from '../../common/authed-request';

/**
 * Clé de signature des sessions.
 *  - Production : JWT_SECRET est OBLIGATOIRE (32 caractères au moins). Sans elle, le serveur REFUSE de démarrer : on ne retombe
 *    jamais sur une clé connue de tous (n'importe qui pourrait fabriquer une session d'administrateur), ni sur une clé
 *    aléatoire qui déconnecterait tout le monde à chaque redémarrage sans que personne ne s'en aperçoive.
 *  - Développement / tests : clé fixe, pour ne pas se reconnecter à chaque rechargement.
 */
function resolveJwtSecret(): string {
  const fromEnv = (process.env.JWT_SECRET || '').trim();
  if (process.env.NODE_ENV === 'production') {
    if (!fromEnv) throw new Error('JWT_SECRET n’est pas défini. Générez-en un (openssl rand -base64 48) et définissez-le chez votre hébergeur.');
    if (fromEnv.length < 32) throw new Error('JWT_SECRET est trop court (32 caractères au moins). Générez-en un : openssl rand -base64 48');
    return fromEnv;
  }
  return fromEnv || 'dev-only-secret-not-for-production';
}

export const JWT_SECRET = resolveJwtSecret();

@Injectable()
export class JwtStrategy extends PassportStrategy(Strategy) {
  constructor(
    @InjectRepository(User)
    private userRepository: Repository<User>,
    private settings: SaasSettingsService,
  ) {
    super({
      // Jeton « Bearer » ou, si AUTH_COOKIE=true, cookie de session HttpOnly.
      jwtFromRequest: (req: AuthedRequest) => extractToken(req),
      ignoreExpiration: false,
      secretOrKey: JWT_SECRET,
    });
  }

  /**
   * Retourne l'utilisateur de la requête :
   *  - userId  = la SOCIÉTÉ (propriétaire des données) : toutes les requêtes filtrent sur cet identifiant ;
   *  - actorId = la personne réellement connectée (membre d'équipe ou propriétaire) : audit, profil, mot de passe ;
   *  - account = l'état du compte (ouvert, suspendu, fermé, adresse à confirmer), recalculé ICI à chaque requête ;
   *  - modules = les modules ouverts par la société (tous gratuits).
   */
  async validate(payload: any) {
    const user = await this.userRepository.findOne({ where: { id: payload.userId } });
    if (!user || user.isActive === false) throw new UnauthorizedException('Compte introuvable ou désactivé');
    // Session révoquée (changement de mot de passe, « se déconnecter partout »)
    if ((payload.tv ?? 0) !== (user.tokenVersion ?? 0)) throw new UnauthorizedException('Session expirée, reconnectez-vous');

    let owner: User | null = null;
    if (user.ownerId) {
      owner = await this.userRepository.findOne({ where: { id: user.ownerId } });
      if (!owner || owner.isActive === false) throw new UnauthorizedException('Le compte de la société est désactivé');
    }
    const accountRow = owner ?? user;
    const settings = await this.settings.get();
    const access = resolveAccess(accountRow, { requireEmailVerification: this.settings.verificationRequired(settings) });
    const account = { status: access.status, blocked: access.blocked, reason: access.reason };
    const modules = effectiveModules(accountRow.modules);

    if (owner) {
      return { userId: owner.id, actorId: user.id, email: user.email, role: user.role, isTeamMember: true, permissions: user.extraPermissions || [], account, modules };
    }
    return { userId: user.id, actorId: user.id, email: user.email, role: user.role, isTeamMember: false, permissions: [], account, modules };
  }
}
