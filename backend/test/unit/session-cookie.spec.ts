/* eslint-disable @typescript-eslint/no-explicit-any -- doublures de test (faux DataSource, faux requêtes) */
import { COOKIE_SENTINEL, csrfGuard, extractToken, readCookie } from '../../src/common/security/session-cookie';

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
  it('désactivé sans AUTH_COOKIE', () => withEnv({ ...base, AUTH_COOKIE: undefined }, () => {
    expect(run({ method: 'POST', headers: { cookie: 'inovexa_session=a.b.c' } }).next).toHaveBeenCalled();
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
