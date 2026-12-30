// Tests de bout en bout de la limite d'inscription RÉGLABLE (POST /auth/register) — voir src/modules/auth/register-limit.ts.
// Lancé par run.sh avec AUTH_REGISTER_LIMIT=3 et AUTH_REGISTER_WINDOW_SECONDS=10 donnés au serveur (réglage d'un atelier : tout le monde
// sur une même adresse). Prouve, sur un vrai serveur : la limite réglée remplace bien les 20 inscriptions par défaut, elle compte par adresse IP,
// elle renvoie 429 sans créer de compte, et la tranche réglée se renouvelle (10 secondes au lieu de 10 minutes).
// L'adresse du visiteur est simulée par X-Forwarded-For (le serveur lit l'en-tête derrière UN relais).
const { Client } = require('pg');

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
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
// Mêmes valeurs que celles que run.sh donne au SERVEUR (AUTH_REGISTER_LIMIT, AUTH_REGISTER_WINDOW_SECONDS) pour cette suite.
const LIMIT = 3;
const WINDOW_S = 10;

(async () => {
  const db = new Client({ connectionString: process.env.SUPER_DATABASE_URL || process.env.DATABASE_URL });
  await db.connect();
  const count = async (like) => Number((await db.query('SELECT count(*)::int AS n FROM users WHERE email LIKE $1', [like])).rows[0].n);

  console.log('\n— La limite réglée remplace la limite par défaut (3 au lieu de 20) —');
  const IP_A = '10.40.0.1';
  for (let i = 1; i <= LIMIT; i++) {
    const r = await register(`atelier${i}@test.tn`, IP_A);
    check(`inscription ${i}/${LIMIT} depuis la même adresse : 201`, r.status === 201 && !!r.body.access_token, r);
  }
  let r = await register('atelier4@test.tn', IP_A);
  check(`inscription ${LIMIT + 1} depuis la même adresse dans la tranche : 429 (et non 201 comme avec la limite par défaut de 20)`, r.status === 429, r);
  check('le refus 429 ne crée aucun compte', (await count('atelier4@%')) === 0);
  check('les 3 premières inscriptions ont bien créé leur compte', (await count('atelier_@test.tn')) === 3);

  console.log('\n— La limite compte par adresse IP —');
  r = await register('autre.adresse@test.tn', '10.40.0.2');
  check('une AUTRE adresse n’est pas bloquée : 201', r.status === 201 && !!r.body.access_token, r);

  console.log(`\n— La tranche réglée se renouvelle (${WINDOW_S} s, pas 10 minutes) —`);
  await wait((WINDOW_S + 2) * 1000);
  r = await register('atelier5@test.tn', IP_A);
  check('après la tranche, la même adresse peut de nouveau s’inscrire : 201', r.status === 201 && !!r.body.access_token, r);

  await db.end();
  console.log(`\n${passes} ok, ${failures} échec(s)`);
  process.exit(failures ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
