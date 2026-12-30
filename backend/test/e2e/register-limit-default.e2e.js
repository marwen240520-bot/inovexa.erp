// Tests de bout en bout : SANS réglage (run.sh ne donne aucune variable au serveur pour cette suite), la limite d'inscription reste celle d'avant — 20 par tranche de 10 minutes et par adresse IP
// (POST /auth/register). Lancé par run.sh sans AUTH_REGISTER_LIMIT ni AUTH_REGISTER_WINDOW_SECONDS : prouve que rendre la limite
// réglable (src/modules/auth/register-limit.ts) ne change rien pour une installation qui ne règle rien.
const BASE = process.env.BASE || 'http://127.0.0.1:4101';
let passes = 0, failures = 0;
function check(name, cond, extra) {
  if (cond) { passes++; console.log('  ok  ', name); }
  else { failures++; console.log('  FAIL', name, extra !== undefined ? JSON.stringify(extra).slice(0, 600) : ''); }
}
async function register(email, ip) {
  const res = await fetch(BASE + '/auth/register', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'X-Forwarded-For': ip },
    body: JSON.stringify({ email, password: 'Essai#2026ok', acceptTerms: true }),
  });
  const text = await res.text();
  let body; try { body = JSON.parse(text); } catch { body = text; }
  return { status: res.status, body };
}

(async () => {
  const IP = '10.41.0.1';
  const statuses = [];
  for (let i = 1; i <= 20; i++) statuses.push((await register(`defaut${i}@test.tn`, IP)).status);
  check('les 20 premières inscriptions d’une même adresse passent toutes (201)', statuses.every((s) => s === 201), statuses);
  const r = await register('defaut21@test.tn', IP);
  check('la 21ᵉ inscription de la même adresse dans la tranche est refusée : 429', r.status === 429, r);
  const other = await register('defaut-autre@test.tn', '10.41.0.2');
  check('une autre adresse reste acceptée : 201', other.status === 201, other);
  console.log(`\n${passes} ok, ${failures} échec(s)`);
  process.exit(failures ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
