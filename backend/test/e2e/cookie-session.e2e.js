// Session par cookie HttpOnly (AUTH_COOKIE=true, AUTH_TOKEN_IN_BODY=false) : pose du cookie, lecture, anti-CSRF, déconnexion.
// Lancé par run.sh sur une base neuve créée par les migrations.
const BASE = process.env.BASE || 'http://127.0.0.1:4101';
const ORIGIN = 'http://localhost:3000'; // FRONTEND_URL par défaut
let passes = 0, failures = 0;
function check(name, cond, extra) {
  if (cond) { passes++; console.log('  ok  ', name); }
  else { failures++; console.log('  FAIL', name, extra !== undefined ? JSON.stringify(extra).slice(0, 600) : ''); }
}
async function call(method, path, { headers = {}, body } = {}) {
  const res = await fetch(BASE + path, { method, headers: { 'Content-Type': 'application/json', ...headers }, body: body !== undefined ? JSON.stringify(body) : undefined });
  const text = await res.text();
  let json; try { json = JSON.parse(text); } catch { json = text; }
  return { status: res.status, body: json, setCookie: res.headers.getSetCookie ? res.headers.getSetCookie() : [] };
}
const PASSWORD = 'Essai#2026ok';

(async () => {
  console.log('\n— Inscription : cookie de session —');
  let r = await call('POST', '/auth/register', { body: { name: 'Sami Trabelsi', companyName: 'Société Cookie', email: 'cookie@test.tn', phone: '22 535 181', password: PASSWORD, sector: 'commerce', acceptTerms: true } });
  check('inscription : 201', r.status === 201, r);
  const sc = (r.setCookie || []).find((c) => c.startsWith('inovexa_session='));
  check('cookie inovexa_session posé', !!sc, r.setCookie);
  check('… HttpOnly, SameSite=Lax, Secure, Path=/', !!sc && /HttpOnly/i.test(sc) && /SameSite=Lax/i.test(sc) && /Secure/i.test(sc) && /Path=\//.test(sc), sc);
  check('… durée de vie du cookie = durée de la session (≤ 12 h)', !!sc && Number((/Max-Age=(\d+)/.exec(sc) || [])[1]) > 0 && Number((/Max-Age=(\d+)/.exec(sc) || [])[1]) <= 12 * 3600, sc);
  check('le corps de la réponse ne contient PAS le vrai jeton (AUTH_TOKEN_IN_BODY=false)', r.body.access_token === 'cookie-session', r.body.access_token);
  const jwt = decodeURIComponent((sc || '').split(';')[0].split('=').slice(1).join('='));
  const cookie = `inovexa_session=${encodeURIComponent(jwt)}`;

  console.log('\n— Lecture avec le cookie seul —');
  r = await call('GET', '/auth/me', { headers: { Cookie: cookie } });
  check('GET /auth/me avec le cookie : 200', r.status === 200 && r.body.email === 'cookie@test.tn', r);
  r = await call('GET', '/auth/me', { headers: { Cookie: cookie, Authorization: 'Bearer cookie-session' } });
  check('… avec la valeur factice « Bearer cookie-session » : 200 (le cookie fait foi)', r.status === 200, r);
  r = await call('GET', '/auth/me');
  check('sans cookie ni jeton : 401', r.status === 401, r);
  r = await call('GET', '/auth/me', { headers: { Authorization: 'Bearer cookie-session' } });
  check('valeur factice seule : 401', r.status === 401, r);
  r = await call('GET', '/auth/me', { headers: { Cookie: 'inovexa_session=abc.def.ghi' } });
  check('cookie falsifié : 401', r.status === 401, r);

  console.log('\n— Anti-CSRF (requêtes qui modifient des données) —');
  r = await call('POST', '/categories', { headers: { Cookie: cookie }, body: { name: 'Sans origine' } });
  check('POST avec le cookie seul, sans Origin : 403 CSRF_ORIGIN', r.status === 403 && r.body.code === 'CSRF_ORIGIN', r);
  r = await call('POST', '/categories', { headers: { Cookie: cookie, Origin: 'https://evil.example' }, body: { name: 'Pirate' } });
  check('POST depuis un site tiers : 403 CSRF_ORIGIN', r.status === 403 && r.body.code === 'CSRF_ORIGIN', r);
  r = await call('POST', '/categories', { headers: { Cookie: cookie, Referer: 'https://evil.example/page' }, body: { name: 'Pirate 2' } });
  check('POST avec Referer étranger : 403', r.status === 403, r);
  r = await call('POST', '/categories', { headers: { Cookie: cookie, Origin: ORIGIN }, body: { name: 'Légitime' } });
  check('POST depuis le site (Origin autorisée) : 201', r.status === 201, r);
  r = await call('POST', '/categories', { headers: { Cookie: cookie, Referer: ORIGIN + '/dashboard' }, body: { name: 'Via Referer' } });
  check('POST avec Referer du site : 201', r.status === 201, r);
  r = await call('GET', '/categories', { headers: { Cookie: cookie } });
  check('les lectures ne sont jamais bloquées (GET sans Origin : 200)', r.status === 200, r);

  console.log('\n— Le jeton « Bearer » reste accepté —');
  r = await call('POST', '/categories', { headers: { Authorization: `Bearer ${jwt}` }, body: { name: 'Par Bearer' } });
  check('POST avec un vrai jeton Bearer, sans cookie : 201 (hors CSRF)', r.status === 201, r);

  console.log('\n— Connexion —');
  r = await call('POST', '/auth/login', { body: { email: 'cookie@test.tn', password: PASSWORD } });
  check('connexion : cookie posé, jeton absent du corps', r.status === 200 && (r.setCookie || []).some((c) => c.startsWith('inovexa_session=')) && r.body.access_token === 'cookie-session', r);
  r = await call('POST', '/auth/login', { body: { email: 'cookie@test.tn', password: 'mauvais' } });
  check('mauvais mot de passe : 401 et aucun cookie', r.status === 401 && !(r.setCookie || []).some((c) => c.startsWith('inovexa_session=')), r);

  console.log('\n— Déconnexion —');
  r = await call('POST', '/auth/logout', { headers: { Cookie: cookie, Origin: ORIGIN } });
  const out = (r.setCookie || []).find((c) => c.startsWith('inovexa_session='));
  check('logout : 200 et cookie effacé (Max-Age=0, HttpOnly)', r.status === 200 && !!out && /Max-Age=0/.test(out) && /HttpOnly/i.test(out), r);
  r = await call('POST', '/auth/logout');
  check('logout sans session : 200 (sans effet)', r.status === 200, r);

  console.log(`\n${passes} ok, ${failures} échec(s)`);
  process.exit(failures ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
