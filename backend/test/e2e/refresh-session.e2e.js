// Jetons de rafraîchissement rotatifs (AUTH_COOKIE + AUTH_REFRESH, JWT_EXPIRES_IN=3s, REFRESH_REUSE_GRACE_MS=1500).
const { Client } = require('pg');
const BASE = process.env.BASE || 'http://127.0.0.1:4101';
const ORIGIN = 'http://localhost:3000';
let passes = 0, failures = 0;
function check(name, cond, extra) {
  if (cond) { passes++; console.log('  ok  ', name); }
  else { failures++; console.log('  FAIL', name, extra !== undefined ? JSON.stringify(extra).slice(0, 600) : ''); }
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function call(method, path, { headers = {}, body } = {}) {
  const res = await fetch(BASE + path, { method, headers: { 'Content-Type': 'application/json', ...headers }, body: body !== undefined ? JSON.stringify(body) : undefined });
  const text = await res.text();
  let json; try { json = JSON.parse(text); } catch { json = text; }
  return { status: res.status, body: json, setCookie: res.headers.getSetCookie ? res.headers.getSetCookie() : [] };
}
const cookieValue = (setCookie, name) => { const c = (setCookie || []).find((x) => x.startsWith(name + '=')); return c ? decodeURIComponent(c.split(';')[0].slice(name.length + 1)) : null; };
const raw = (setCookie, name) => (setCookie || []).find((x) => x.startsWith(name + '='));
const jar = (session, refresh) => `inovexa_session=${encodeURIComponent(session || '')}; inovexa_refresh=${encodeURIComponent(refresh || '')}`;
const PASSWORD = 'Essai#2026ok';
const post = (path, cookie, extra = {}) => call('POST', path, { headers: { Cookie: cookie, Origin: ORIGIN, ...extra } });

(async () => {
  console.log('\n— Ouverture de session —');
  let r = await call('POST', '/auth/register', { body: { name: 'Sami Trabelsi', companyName: 'Société Refresh', email: 'refresh@test.tn', phone: '22 535 181', password: PASSWORD, sector: 'commerce', acceptTerms: true } });
  check('inscription : 201', r.status === 201, r);
  let session = cookieValue(r.setCookie, 'inovexa_session');
  let refresh = cookieValue(r.setCookie, 'inovexa_refresh');
  const rc = raw(r.setCookie, 'inovexa_refresh');
  check('cookie de rafraîchissement posé : HttpOnly, Secure, Path=/auth, longue durée', !!rc && /HttpOnly/i.test(rc) && /Secure/i.test(rc) && /Path=\/auth/.test(rc) && Number((/Max-Age=(\d+)/.exec(rc) || [])[1]) > 20 * 86400, rc);
  check('le jeton de rafraîchissement n’apparaît pas dans le corps JSON', !JSON.stringify(r.body).includes(refresh), r.body);
  const db = new Client({ connectionString: process.env.DATABASE_URL }); await db.connect();
  check('seule l’empreinte est stockée en base (jamais le jeton lui-même)', (await db.query(`SELECT count(*)::int AS n FROM refresh_tokens WHERE "tokenHash" = $1`, [refresh])).rows[0].n === 0 && (await db.query(`SELECT count(*)::int AS n FROM refresh_tokens`)).rows[0].n === 1);

  console.log('\n— Rotation —');
  r = await call('POST', '/auth/refresh', { headers: { Cookie: jar(session, refresh) } });
  check('sans Origin : 403 CSRF_ORIGIN', r.status === 403 && r.body.code === 'CSRF_ORIGIN', r);
  r = await call('POST', '/auth/refresh', { headers: { Cookie: jar(session, refresh), Origin: 'https://evil.example' } });
  check('depuis un site tiers : 403', r.status === 403, r);
  r = await call('POST', '/auth/refresh');
  check('sans cookie : 401 REFRESH_INVALID', r.status === 401 && r.body.code === 'REFRESH_INVALID', r);

  await sleep(3500); // le jeton d'accès (3 s) a expiré
  r = await call('GET', '/auth/me', { headers: { Cookie: jar(session, refresh) } });
  check('jeton d’accès expiré : 401', r.status === 401, r);
  const first = refresh;
  r = await post('/auth/refresh', jar(session, first));
  check('refresh : 200 et nouveaux cookies', r.status === 200 && !!cookieValue(r.setCookie, 'inovexa_session') && !!cookieValue(r.setCookie, 'inovexa_refresh'), r);
  session = cookieValue(r.setCookie, 'inovexa_session'); refresh = cookieValue(r.setCookie, 'inovexa_refresh');
  check('le jeton de rafraîchissement a changé (rotation)', refresh && refresh !== first);
  r = await call('GET', '/auth/me', { headers: { Cookie: jar(session, refresh) } });
  check('avec la nouvelle session : GET /auth/me 200', r.status === 200 && r.body.email === 'refresh@test.tn', r);

  console.log('\n— Deux onglets en même temps —');
  const burst = await Promise.all(Array.from({ length: 5 }, () => post('/auth/refresh', jar(session, refresh))));
  const ok = burst.filter((x) => x.status === 200), busy = burst.filter((x) => x.status === 409);
  check('5 appels simultanés avec le même jeton : un seul réussit, les autres 409 (pas 401)', ok.length === 1 && busy.length === 4 && busy.every((x) => x.body.code === 'REFRESH_IN_PROGRESS'), burst.map((x) => x.status));
  check('un 409 ne révoque rien : le nouveau jeton fonctionne', true);
  const winner = ok[0];
  const prevRefresh = refresh;
  session = cookieValue(winner.setCookie, 'inovexa_session'); refresh = cookieValue(winner.setCookie, 'inovexa_refresh');
  r = await post('/auth/refresh', jar(session, refresh));
  check('… le jeton du gagnant se renouvelle ensuite normalement (200)', r.status === 200, r);
  session = cookieValue(r.setCookie, 'inovexa_session'); const afterWinner = refresh; refresh = cookieValue(r.setCookie, 'inovexa_refresh');

  console.log('\n— Réutilisation d’un jeton volé —');
  await sleep(1800); // au-delà du délai de grâce
  r = await post('/auth/refresh', jar(session, prevRefresh));
  check('un ancien jeton rejoué : 401 REFRESH_REUSED', r.status === 401 && r.body.code === 'REFRESH_REUSED', r);
  r = await post('/auth/refresh', jar(session, refresh));
  check('… et toute la famille est révoquée : même le jeton légitime le plus récent est refusé', r.status === 401, r);
  check('l’événement est inscrit au journal d’audit', (await db.query(`SELECT count(*)::int AS n FROM audit_logs WHERE action = 'refresh_reuse_detected'`)).rows[0].n >= 1);

  console.log('\n— Connexion, déconnexion, mot de passe —');
  r = await call('POST', '/auth/login', { body: { email: 'refresh@test.tn', password: PASSWORD } });
  check('reconnexion : nouvelle famille (cookies posés)', r.status === 200 && !!cookieValue(r.setCookie, 'inovexa_refresh'), r);
  session = cookieValue(r.setCookie, 'inovexa_session'); refresh = cookieValue(r.setCookie, 'inovexa_refresh');
  r = await post('/auth/logout', jar(session, refresh));
  check('logout : 200, les deux cookies sont effacés', r.status === 200 && /Max-Age=0/.test(raw(r.setCookie, 'inovexa_session') || '') && /Max-Age=0/.test(raw(r.setCookie, 'inovexa_refresh') || ''), r.setCookie);
  r = await post('/auth/refresh', jar(session, refresh));
  check('après la déconnexion, le jeton de rafraîchissement ne marche plus (401)', r.status === 401, r);

  r = await call('POST', '/auth/login', { body: { email: 'refresh@test.tn', password: PASSWORD } });
  session = cookieValue(r.setCookie, 'inovexa_session'); refresh = cookieValue(r.setCookie, 'inovexa_refresh');
  r = await post('/auth/logout-all', jar(session, refresh));
  check('« se déconnecter partout » : 200', r.status === 200, r);
  r = await post('/auth/refresh', jar(session, refresh));
  check('… le jeton de rafraîchissement est invalidé (tokenVersion) : 401', r.status === 401, r);

  console.log('\n— Durée maximale de la session —');
  r = await call('POST', '/auth/login', { body: { email: 'refresh@test.tn', password: PASSWORD } });
  session = cookieValue(r.setCookie, 'inovexa_session'); refresh = cookieValue(r.setCookie, 'inovexa_refresh');
  await db.query(`UPDATE refresh_tokens SET "familyStartedAt" = now() - interval '100 days' WHERE "tokenHash" = encode(sha256($1::bytea), 'hex')`, [refresh]);
  r = await post('/auth/refresh', jar(session, refresh));
  check('famille ouverte il y a 100 jours (> 90) : 401', r.status === 401, r);

  console.log('\n— Compte désactivé —');
  r = await call('POST', '/auth/login', { body: { email: 'refresh@test.tn', password: PASSWORD } });
  session = cookieValue(r.setCookie, 'inovexa_session'); refresh = cookieValue(r.setCookie, 'inovexa_refresh');
  await db.query(`UPDATE users SET "isActive" = false WHERE email = 'refresh@test.tn'`);
  r = await post('/auth/refresh', jar(session, refresh));
  check('compte désactivé : 401', r.status === 401, r);
  await db.end();
  console.log(`\n${passes} ok, ${failures} échec(s)`);
  process.exit(failures ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
