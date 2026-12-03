/* eslint-disable @typescript-eslint/no-explicit-any -- doublures de test (faux DataSource, faux requêtes) */
import {
  COOKIE_SENTINEL, SESSION_COOKIE_HEADER, cookieAuthEnabled, cookieUpgradeAvailable, csrfGuard, extractToken, readCookie, sessionCookieUpgrade,
} from '../../src/common/security/session-cookie';

const withEnv = (vars: Record<string, string | undefined>, fn: () => void) => {
  const old: Record<string, string | undefined> = {};
  for (const k of Object.keys(vars)) { old[k] = process.env[k]; if (vars[k] === undefined) delete process.env[k]; else process.env[k] = vars[k]; }
  try { fn(); } finally { for (const k of Object.keys(old)) { if (old[k] === undefined) delete process.env[k]; else process.env[k] = old[k]; } }
};
const res = () => { const r: any = { code: 0, json: jest.fn(), status: (c: number) => { r.code = c; return r; } }; return r; };

describe('extractToken', () => {
  it('Bearer réel : toujours accepté, cookie activé ou non', () => {
    expect(extractToken({ headers: { authorization: 'Bearer a.b.c' } })).toBe('a.b.c');
  });
  it('cookie : lu seulement si AUTH_COOKIE=true', () => {
    const req = { headers: { cookie: 'x=1; inovexa_session=a.b.c' } };
    withEnv({ AUTH_COOKIE: undefined }, () => expect(extractToken(req)).toBeNull());
    withEnv({ AUTH_COOKIE: 'true' }, () => expect(extractToken(req)).toBe('a.b.c'));
  });
  it('la valeur factice laisse la main au cookie, et ne vaut rien seule', () => {
    withEnv({ AUTH_COOKIE: 'true' }, () => {
      expect(extractToken({ headers: { authorization: `Bearer ${COOKIE_SENTINEL}`, cookie: 'inovexa_session=z.y.x' } })).toBe('z.y.x');
      expect(extractToken({ headers: { authorization: `Bearer ${COOKIE_SENTINEL}` } })).toBeNull();
    });
  });
  it('readCookie : valeur absente ou mal encodée', () => {
    expect(readCookie('a=1', 'b')).toBeNull();
    expect(readCookie('a=%E0%A4%A', 'a')).toBeNull();
  });
});

describe('csrfGuard', () => {
  const run = (req: any) => { const next = jest.fn(); const r = res(); csrfGuard(req, r, next); return { next, r }; };
  const base = { FRONTEND_URL: 'https://www.exemple.tn', FRONTEND_URLS: '', NODE_ENV: 'production' };
  it('désactivé avec AUTH_COOKIE=false', () => withEnv({ ...base, AUTH_COOKIE: 'false' }, () => {
    expect(run({ method: 'POST', headers: { cookie: 'inovexa_session=a.b.c' } }).next).toHaveBeenCalled();
  }));
  it('actif par défaut en production (sans AUTH_COOKIE)', () => withEnv({ ...base, AUTH_COOKIE: undefined }, () => {
    expect(run({ method: 'POST', headers: { cookie: 'inovexa_session=a.b.c', origin: 'https://evil.example' } }).r.code).toBe(403);
  }));
  it('refuse une écriture par cookie venue d’un autre site, accepte celle du site', () => withEnv({ ...base, AUTH_COOKIE: 'true' }, () => {
    const cookie = 'inovexa_session=a.b.c';
    expect(run({ method: 'POST', headers: { cookie, origin: 'https://evil.example' } }).r.code).toBe(403);
    expect(run({ method: 'DELETE', headers: { cookie } }).r.code).toBe(403);
    expect(run({ method: 'POST', headers: { cookie, origin: 'https://www.exemple.tn' } }).next).toHaveBeenCalled();
    expect(run({ method: 'POST', headers: { cookie, referer: 'https://www.exemple.tn/dashboard' } }).next).toHaveBeenCalled();
  }));
  it('ne gêne ni les lectures, ni les vrais jetons Bearer, ni les requêtes sans cookie', () => withEnv({ ...base, AUTH_COOKIE: 'true' }, () => {
    expect(run({ method: 'GET', headers: { cookie: 'inovexa_session=a.b.c' } }).next).toHaveBeenCalled();
    expect(run({ method: 'POST', headers: { cookie: 'inovexa_session=a.b.c', authorization: 'Bearer real.jwt.tok' } }).next).toHaveBeenCalled();
    expect(run({ method: 'POST', headers: {} }).next).toHaveBeenCalled();
  }));
});

describe('cookieAuthEnabled — par défaut en production', () => {
  it('production sans variable : actif ; AUTH_COOKIE=false le coupe ; ailleurs seulement sur demande', () => {
    withEnv({ NODE_ENV: 'production', AUTH_COOKIE: undefined }, () => expect(cookieAuthEnabled()).toBe(true));
    withEnv({ NODE_ENV: 'production', AUTH_COOKIE: 'false' }, () => expect(cookieAuthEnabled()).toBe(false));
    withEnv({ NODE_ENV: 'development', AUTH_COOKIE: undefined }, () => expect(cookieAuthEnabled()).toBe(false));
    withEnv({ NODE_ENV: 'development', AUTH_COOKIE: 'true' }, () => expect(cookieAuthEnabled()).toBe(true));
  });
});

describe('sessionCookieUpgrade — passage automatique au cookie seul', () => {
  const run = (headers: Record<string, string>) => {
    const set = jest.fn(); const next = jest.fn();
    sessionCookieUpgrade({ headers } as any, { setHeader: set } as any, next);
    expect(next).toHaveBeenCalled();
    return set;
  };
  const same = { authorization: 'Bearer a.b.c', cookie: 'x=1; inovexa_session=a.b.c' };
  const env = { NODE_ENV: 'production', AUTH_COOKIE: undefined, AUTH_TOKEN_IN_BODY: undefined, AUTH_COOKIE_DOMAIN: '.exemple.tn' };

  it('même jeton dans le cookie et dans Authorization : le navigateur est prévenu', () => withEnv(env, () => {
    expect(run(same)).toHaveBeenCalledWith(SESSION_COOKIE_HEADER, 'active');
  }));
  it('rien sans cookie (autre site), avec un autre jeton, ou avec la valeur factice', () => withEnv(env, () => {
    expect(run({ authorization: 'Bearer a.b.c' })).not.toHaveBeenCalled();
    expect(run({ authorization: 'Bearer a.b.c', cookie: 'inovexa_session=z.z.z' })).not.toHaveBeenCalled();
    expect(run({ authorization: `Bearer ${COOKIE_SENTINEL}`, cookie: 'inovexa_session=a.b.c' })).not.toHaveBeenCalled();
  }));
  it('jamais sans AUTH_COOKIE_DOMAIN (le serveur de l’assistant ne recevrait pas le cookie), ni quand le jeton n’est plus renvoyé', () => {
    withEnv({ ...env, AUTH_COOKIE_DOMAIN: undefined }, () => { expect(cookieUpgradeAvailable()).toBe(false); expect(run(same)).not.toHaveBeenCalled(); });
    withEnv({ ...env, AUTH_TOKEN_IN_BODY: 'false' }, () => expect(cookieUpgradeAvailable()).toBe(false));
    withEnv({ ...env, AUTH_COOKIE: 'false' }, () => expect(run(same)).not.toHaveBeenCalled());
  });
});
