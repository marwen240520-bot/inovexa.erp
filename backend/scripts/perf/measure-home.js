#!/usr/bin/env node
/**
 * Mesure du tableau de bord unique sur un jeu de données volumineux : `/home/overview`, `/home/charts` (v11), `/home/activity` (5 périodes), la page complète
 * (indicateurs + graphiques + activité + 3 lectures du bloc « métier », en parallèle comme le navigateur) et, pour comparer, l'ANCIENNE page
 * (sept listes complètes en parallèle). Base JETABLE uniquement (celle de `measure-perf.js`, sociétés « grande » et « moyenne » créées par `setup`).
 *
 *   BASE=http://127.0.0.1:4110 node scripts/perf/measure-home.js
 *
 * Chaque appel : 1 passe de chauffe (non comptée) puis 3 mesures, on garde la médiane (ms) ; taille de la réponse en Ko.
 */
const BASE = process.env.BASE || 'http://127.0.0.1:4110';
const PASSWORD = process.env.PERF_PASSWORD || 'Perf#12345';
const USERS = { grande: 'perf-grande@perf.test', moyenne: 'perf-moyenne@perf.test' };
const median = (a) => [...a].sort((x, y) => x - y)[Math.floor(a.length / 2)];

async function http(path, token) {
  const t0 = performance.now();
  const res = await fetch(BASE + path, { headers: { 'content-type': 'application/json', ...(token ? { authorization: `Bearer ${token}` } : {}) } });
  const buf = await res.arrayBuffer();
  return { status: res.status, ms: performance.now() - t0, bytes: buf.byteLength, body: () => JSON.parse(Buffer.from(buf).toString('utf8')) };
}
async function login(email) {
  const res = await fetch(BASE + '/auth/login', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ email, password: PASSWORD }) });
  const j = await res.json();
  const token = j.access_token || j.token;
  if (!token) throw new Error(`connexion de ${email} impossible (${res.status}) : ${JSON.stringify(j).slice(0, 200)}`);
  return token;
}
/** Plusieurs lectures en parallèle : durée totale, octets cumulés, pire statut. */
async function parallel(paths, token) {
  const t0 = performance.now();
  const rs = await Promise.all(paths.map((p) => http(p, token)));
  return { ms: performance.now() - t0, bytes: rs.reduce((s, r) => s + r.bytes, 0), status: Math.max(...rs.map((r) => r.status)) };
}
async function measure(label, fn, n = 3) {
  await fn();
  const times = [];
  let last = { bytes: 0, status: 0 };
  for (let i = 0; i < n; i++) { last = await fn(); times.push(last.ms); }
  return { label, ms: Math.round(median(times)), bytes: last.bytes, status: last.status };
}

(async () => {
  for (const [name, email] of Object.entries(USERS)) {
    const token = await login(email);
    console.log(`\n=== société « ${name} » ===`);
    const rows = [await measure('/home/overview', () => http('/home/overview', token)), await measure('/home/charts', () => http('/home/charts', token))];
    for (const p of ['day', 'week', 'month', 'quarter', 'year']) rows.push(await measure(`/home/activity?period=${p}`, () => http(`/home/activity?period=${p}`, token)));
    rows.push(await measure('NOUVELLE PAGE (indicateurs + graphiques + activité + 3 lectures du métier)', () => parallel(['/home/overview', '/home/charts', '/home/activity?period=month', '/sector/dashboard', '/sector/alerts', '/sector/pack'], token)));
    rows.push(await measure('ANCIENNE PAGE (7 listes complètes en parallèle)', () => parallel(['/sales', '/purchases', '/clients', '/products', '/invoices', '/orders', '/employees'], token)));
    for (const r of rows) console.log(`${String(r.ms).padStart(6)} ms  ${(r.bytes / 1024).toFixed(0).padStart(8)} Ko  HTTP ${r.status}  ${r.label}`);
    const overview = (await http('/home/overview', token)).body();
    console.log(`indicateurs reçus : ${overview.kpis.length}, sans valeur : ${overview.kpis.filter((k) => k.value === null).length}`);
    const charts = (await http('/home/charts', token)).body();
    console.log(`graphiques reçus : ${charts.charts.length}, vides : ${charts.charts.filter((c) => c.empty).length}, indisponibles : ${charts.charts.filter((c) => c.unavailable).length}`);
  }
})().catch((e) => { console.error(e.message || e); process.exit(1); });
