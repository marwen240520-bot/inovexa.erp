// Personne connectée (req.user) : voir common/authed-request.ts
import type { AuthUser } from '../common/authed-request';

declare global {
  namespace Express {
    interface Request {
      user: AuthUser;
    }
  }
}

export {};
