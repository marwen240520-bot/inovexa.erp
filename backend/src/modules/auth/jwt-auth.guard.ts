import { ExecutionContext, Injectable } from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';
import { scopeRequestTo } from '../../common/security/tenant-context';

@Injectable()
export class JwtAuthGuard extends AuthGuard('jwt') {
  async canActivate(context: ExecutionContext): Promise<boolean> {
    const req = context.switchToHttp().getRequest();
    // Le garde global (AccessGuard) a déjà authentifié la requête : inutile de relire l'utilisateur en base.
    const ok = req.user && req.__jwtDone ? true : ((await super.canActivate(context)) as boolean);
    // Row-Level Security : à partir d'ici (autres gardes, contrôleur), la base ne montre que la société de la personne connectée.
    // Uniquement sur les routes protégées : une route publique appelée avec un jeton garde son contexte « toutes les sociétés ».
    if (ok) scopeRequestTo(req);
    return ok;
  }
}
