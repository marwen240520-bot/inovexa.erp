// Session par cookie ACTIVE PAR DÉFAUT en production, jeton encore renvoyé, et passage automatique au cookie seul
// (AUTH_COOKIE_DOMAIN défini par run.sh) : l'API dit au navigateur quand il peut abandonner sa copie lisible du jeton.
// Lancé par run.sh sur une base neuve.
const BASE = process.env.BASE || 'http://127.0.0.1:4101';
const ORIGIN = 'http://localhost:3000';
let passes = 0, failures = 0;
function check(name, cond, extra) {
  if (cond) { passes++; console.log('  ok  ', name); }
  else { failures++; console.log('  FAIL', name, extra !== undefined ? JSON.stringify(extra).slice(0, 500) : ''); }
}
async function call(method, path, { token, cookie, origin, body } = {}) {
  const headers = { 'Content-Type': 'application/json' };
  if (token) headers.Authorization = `Bearer ${token}`;
  if (cookie) headers.Cookie = cookie;
  if (origin) headers.Origin = origin;
  const res = await fetch(BASE + path, { method, headers, body: body !== undefined ? JSON.stringify(body) : undefined });
  const text = await res.text();
  let json; try { json = JSON.parse(text); } catch { json = text; }
  return { status: res.status, body: json, headers: res.headers };
}

(async () => {
  console.log('— Connexion : jeton renvoyé ET cookie HttpOnly posé, sans aucun réglage');
  let r = await call('POST', '/auth/login', { body: { email: 'owner@test.tn', password: 'Test#12345' } });
  const token = r.body.access_token;
  const setCookie = r.headers.getSetCookie ? r.headers.getSetCookie().join('\n') : String(r.headers.get('set-cookie') || '');
  check('connexion : le jeton est encore renvoyé (les navigateurs sur un autre site en ont besoin)', (r.status === 200 || r.status === 201) && /^[\w-]+\.[\w-]+\.[\w-]+$/.test(token || ''), r.body);
  check('cookie de session posé : HttpOnly, Secure, SameSite=Lax, domaine commun', /inovexa_session=/.test(setCookie) && /HttpOnly/i.test(setCookie) && /Secure/i.test(setCookie) && /SameSite=Lax/i.test(setCookie) && /Domain=\.test\.tn/i.test(setCookie), setCookie);
  const cookie = `inovexa_session=${encodeURIComponent(token)}`;

  console.log('— Le navigateur apprend s’il peut abandonner sa copie du jeton');
  r = await call('GET', '/auth/me', { token, origin: ORIGIN });
  check('jeton seul (API sur un autre site : le cookie n’arrive pas) : pas d’en-tête, la session marche', r.status === 200 && r.headers.get('x-session-cookie') === null, [r.status, r.headers.get('x-session-cookie')]);
  check('l’en-tête est lisible par l’interface (CORS)', /x-session-cookie/i.test(String(r.headers.get('access-control-expose-headers') || '')), r.headers.get('access-control-expose-headers'));
  r = await call('GET', '/auth/me', { token, cookie, origin: ORIGIN });
  check('jeton ET même jeton dans le cookie : « X-Session-Cookie: active »', r.status === 200 && r.headers.get('x-session-cookie') === 'active', [r.status, r.headers.get('x-session-cookie')]);
  r = await call('GET', '/auth/me', { token, cookie: 'inovexa_session=autre.jeton.quelconque', origin: ORIGIN });
  check('cookie d’une autre session : pas d’en-tête', r.headers.get('x-session-cookie') === null, r.headers.get('x-session-cookie'));

  console.log('— Après le passage : valeur factice + cookie');
  r = await call('GET', '/auth/me', { token: 'cookie-session', cookie, origin: ORIGIN });
  check('lecture avec la valeur factice : le cookie authentifie', r.status === 200 && r.body?.email === 'owner@test.tn', [r.status, r.body]);
  r = await call('POST', '/categories', { token: 'cookie-session', cookie, origin: ORIGIN, body: { name: 'Par cookie' } });
  check('écriture depuis le site : acceptée', r.status === 201, r);
  r = await call('POST', '/categories', { token: 'cookie-session', cookie, origin: 'https://evil.example', body: { name: 'Pirate' } });
  check('écriture par cookie depuis un autre site : 403 (anti-CSRF actif par défaut)', r.status === 403 && r.body?.code === 'CSRF_ORIGIN', r);
  r = await call('GET', '/auth/me', { token: 'cookie-session', origin: ORIGIN });
  check('valeur factice sans cookie : 401 (elle ne vaut rien seule)', r.status === 401, r.status);

  console.log(`\n${passes} ok, ${failures} échec(s)`);
  process.exit(failures ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
