import { CallHandler, ExecutionContext, Injectable, NestInterceptor } from '@nestjs/common';
import { Observable } from 'rxjs';
import { mergeMap } from 'rxjs/operators';
import { COOKIE_SENTINEL, cookieAuthEnabled, setSessionCookie, tokenInBody } from '../../common/security/session-cookie';
import { refreshEnabled } from '../../common/security/refresh-cookie';
import { RefreshTokenService } from './refresh-token.service';

/**
 * Pose le cookie de session HttpOnly chaque fois qu'une réponse contient un nouveau jeton (connexion, inscription, Google,
 * acceptation d'une invitation, changement de mot de passe…) : aucun contrôleur n'a à s'en occuper.
 * Avec AUTH_REFRESH=true, ouvre aussi une nouvelle famille de jetons de rafraîchissement (cookie dédié, chemin /auth).
 * Avec AUTH_TOKEN_IN_BODY=false, le jeton est remplacé dans le corps par une valeur factice : le navigateur n'en garde
 * aucune copie lisible par JavaScript. Sans AUTH_COOKIE=true, ne fait rien.
 */
@Injectable()
export class SessionCookieInterceptor implements NestInterceptor {
  constructor(private readonly refresh: RefreshTokenService) {}

  intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    if (!cookieAuthEnabled() || context.getType() !== 'http') return next.handle();
    const res = context.switchToHttp().getResponse();
    return next.handle().pipe(
      mergeMap(async (body) => {
        if (body && typeof body === 'object' && typeof body.access_token === 'string' && body.access_token.split('.').length === 3) {
          setSessionCookie(res, body.access_token);
          if (refreshEnabled()) {
            const payload = decode(body.access_token);
            if (payload && Number.isInteger(payload.userId)) await this.refresh.issue(res, payload.userId, Number(payload.tv ?? 0));
          }
          if (!tokenInBody()) return { ...body, access_token: COOKIE_SENTINEL };
        }
        return body;
      }),
    );
  }
}

function decode(jwt: string): { userId?: number; tv?: number } | null {
  try {
    return JSON.parse(Buffer.from(jwt.split('.')[1], 'base64url').toString('utf8'));
  } catch {
    return null;
  }
}
