#!/usr/bin/env node
/**
 * Mesure des temps de réponse de l'API sur un jeu de données volumineux (Phase 7). Base JETABLE uniquement.
 *
 *   BASE=http://127.0.0.1:4110 node scripts/perf/measure-perf.js setup                      # crée les 2 sociétés mesurées
 *   BASE=http://127.0.0.1:4110 node scripts/perf/measure-perf.js run --label avant --out /tmp/avant.json
 *   PERF_DB_URL=postgres://rls_app:rls_app@127.0.0.1:5433/inovexa_perf node scripts/perf/measure-perf.js explain
 *   node scripts/perf/measure-perf.js compare /tmp/avant.json /tmp/apres.json               # tableau avant / après (Markdown)
 *
 * Chaque appel : 1 passe de chauffe (non comptée) puis 3 mesures, on garde la médiane. Les appels sont séquentiels ; les deux
 * « pages » (tableau de bord, assistant IA) lancent leurs listes en parallèle, comme le fait le navigateur.
 */
const fs = require('fs');
const BASE = process.env.BASE || 'http://127.0.0.1:4110';
const PASSWORD = process.env.PERF_PASSWORD || 'Perf#12345';
const USERS = { grande: 'perf-grande@perf.test', moyenne: 'perf-moyenne@perf.test' };

const LISTS = ['/sales', '/purchases', '/products', '/clients', '/orders', '/invoices', '/employees', '/suppliers', '/categories', '/expenses', '/projects', '/logistics/shipments'];
const AI_PAGE = LISTS; // AiApp.tsx : ces 12 listes COMPLÈTES, en parallèle
const DASHBOARD_PAGE = ['/sales', '/purchases', '/clients', '/products', '/invoices', '/orders', '/employees']; // dashboard/page.tsx

/** [groupe, chemin] — les listes paginées utilisent le même paramètre `limit` que l'interface (50 lignes). */
const ENDPOINTS = [
  ...LISTS.map((p) => ['liste complète', p]),
  ...['/sales', '/purchases', '/products', '/clients', '/orders', '/employees', '/suppliers', '/projects'].map((p) => ['liste paginée (50)', `${p}?limit=50`]),
  ['recherche paginée', '/sales?limit=50&search=Client%2012'],
  ['recherche paginée', '/products?limit=50&search=Produit%20123'],
  ['recherche paginée', '/clients?limit=50&search=Client%2077'],
  ['période', '/sales?period=month'],
  ['période', '/orders?period=week'],
  ...['/sales/stats', '/orders/stats', '/invoices/stats', '/employees/stats', '/suppliers/stats', '/logistics/stats', '/finance/stats'].map((p) => ['statistiques', p]),
  ...['/reports/sales', '/reports/clients', '/reports/inventory', '/reports/employees', '/reports/logistics', '/reports/business/sales', '/reports/business/margins'].map((p) => ['rapports', p]),
  ...['/ia/alerts', '/ia/stats/compare', '/ia/predictions', '/ia/forecast', '/ia/export/analytics'].map((p) => ['IA (serveur)', p]),
  ...['/accounting/trial-balance', '/accounting/income-statement', '/accounting/vat', '/accounting/stock-check', '/accounting/journal'].map((p) => ['comptabilité', p]),
  ...['/documents', '/documents?type=invoice', '/documents/reports/aging?side=client', '/documents/payments'].map((p) => ['documents', p]),
  ...['/stock/levels', '/stock/movements?limit=500', '/stock/valuation', '/stock/alerts', '/stock/rotation'].map((p) => ['stock', p]),
  ['divers', '/sector/dashboard'],
  ['divers', '/workspace-search?q=Client%2012&limit=5'],
  ['divers', '/pos/today'],
];

const median = (a) => [...a].sort((x, y) => x - y)[Math.floor(a.length / 2)];
async function http(method, path, { token, body } = {}) {
  const res = await fetch(BASE + path, {
    method, headers: { 'content-type': 'application/json', ...(token ? { authorization: `Bearer ${token}` } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  const buf = await res.arrayBuffer();
  return { status: res.status, bytes: buf.byteLength, enc: res.headers.get('content-encoding') || '', text: () => Buffer.from(buf).toString('utf8') };
}
async function login(email) {
  const r = await http('POST', '/auth/login', { body: { email, password: PASSWORD } });
  if (r.status !== 200 && r.status !== 201) throw new Error(`login ${email} : ${r.status} ${r.text().slice(0, 200)}`);
  const j = JSON.parse(r.text());
  return { token: j.access_token || j.token || j.accessToken, id: j.user?.id };
}

async function setup() {
  const out = {};
  for (const [label, email] of Object.entries(USERS)) {
    let r = await http('POST', '/auth/register', { body: { name: `Perf ${label}`, companyName: `Société ${label}`, email, phone: '22 535 181', password: PASSWORD, sector: 'commerce', acceptTerms: true } });
    if (r.status !== 201 && r.status !== 409) throw new Error(`register ${email} : ${r.status} ${r.text().slice(0, 300)}`);
    const l = await login(email);
    out[label] = l.id;
    // Déclenche la création du plan comptable et de l'entrepôt par défaut avant le remplissage.
    await http('GET', '/accounting/chart', { token: l.token });
    await http('GET', '/stock/warehouses', { token: l.token });
  }
  console.log(JSON.stringify({ PERF_BIG_USER: out.grande, PERF_SMALL_USER: out.moyenne }));
}

async function timed(path, token, runs = 3) {
  await http('GET', path, { token }); // chauffe
  const times = []; let last;
  for (let i = 0; i < runs; i++) { const t = performance.now(); last = await http('GET', path, { token }); times.push(performance.now() - t); }
  return { status: last.status, ms: Math.round(median(times)), kb: Math.round(last.bytes / 1024), enc: last.enc };
}
async function page(paths, token, runs = 3) {
  const go = () => Promise.all(paths.map((p) => http('GET', p, { token })));
  await go();
  const times = []; let last;
  for (let i = 0; i < runs; i++) { const t = performance.now(); last = await go(); times.push(performance.now() - t); }
  return { status: last.every((r) => r.status === 200) ? 200 : last.map((r) => r.status).join('/'), ms: Math.round(median(times)), kb: Math.round(last.reduce((s, r) => s + r.bytes, 0) / 1024), enc: last[0].enc };
}

async function run(label, outFile) {
  const result = { label, base: BASE, at: new Date().toISOString(), tenants: {} };
  for (const [name, email] of Object.entries(USERS)) {
    const { token } = await login(email);
    const rows = {};
    console.log(`\n── société ${name} ──`);
    for (const [group, path] of ENDPOINTS) {
      const r = await timed(path, token);
      rows[path] = { group, ...r };
      console.log(`${String(r.status).padEnd(4)} ${String(r.ms).padStart(7)} ms ${String(r.kb).padStart(8)} Ko ${r.enc.padEnd(5)} ${path}`);
    }
    rows['PAGE tableau de bord (7 listes)'] = { group: 'pages', ...(await page(DASHBOARD_PAGE, token)) };
    rows['PAGE assistant IA (12 listes)'] = { group: 'pages', ...(await page(AI_PAGE, token)) };
    for (const k of ['PAGE tableau de bord (7 listes)', 'PAGE assistant IA (12 listes)']) console.log(`${String(rows[k].status).padEnd(4)} ${String(rows[k].ms).padStart(7)} ms ${String(rows[k].kb).padStart(8)} Ko ${rows[k].enc.padEnd(5)} ${k}`);
    result.tenants[name] = rows;
  }
  if (outFile) fs.writeFileSync(outFile, JSON.stringify(result, null, 1));
}

function compare(a, b) {
  const A = JSON.parse(fs.readFileSync(a, 'utf8')), B = JSON.parse(fs.readFileSync(b, 'utf8'));
  for (const tenant of Object.keys(A.tenants)) {
    console.log(`\n### Société ${tenant}\n\n| Appel | ${A.label} (ms) | ${B.label} (ms) | Gain | Taille |\n|---|--:|--:|--:|--:|`);
    for (const path of Object.keys(A.tenants[tenant])) {
      const x = A.tenants[tenant][path], y = B.tenants[tenant]?.[path];
      if (!y) continue;
      const gain = x.ms > 0 && y.ms > 0 ? (x.ms / y.ms >= 1.15 ? `×${(x.ms / y.ms).toFixed(1)}` : x.ms / y.ms <= 0.87 ? `×${(x.ms / y.ms).toFixed(2)}` : '≈') : '';
      const state = x.status !== 200 || y.status !== 200 ? ` (HTTP ${x.status}/${y.status})` : '';
      console.log(`| \`${path}\`${state} | ${x.ms} | ${y.ms} | ${gain} | ${y.kb} Ko |`);
    }
  }
}

async function explain() {
  const { Client } = require('pg');
  const url = process.env.PERF_DB_URL;
  if (!url) throw new Error('PERF_DB_URL requis (compte ordinaire, pas super-utilisateur : la sécurité par lignes doit s\'appliquer).');
  const db = new Client({ connectionString: url }); await db.connect();
  const uid = Number(process.env.PERF_BIG_USER || (await db.query(`SELECT 0`)).rows[0]['?column?']);
  if (!uid) throw new Error('PERF_BIG_USER requis');
  const Q = [
    ['ventes : liste complète', `SELECT * FROM sales WHERE "userId" = $1 ORDER BY "createdAt" DESC`],
    ['ventes : page de 50', `SELECT * FROM sales WHERE "userId" = $1 ORDER BY "createdAt" DESC, id DESC LIMIT 50`],
    ['ventes : total de la page', `SELECT count(*) FROM sales WHERE "userId" = $1`],
    ['ventes : du mois', `SELECT * FROM sales WHERE "userId" = $1 AND "createdAt" BETWEEN now() - interval '1 month' AND now() ORDER BY "createdAt" DESC`],
    ['clients : page de 50', `SELECT * FROM clients WHERE "userId" = $1 ORDER BY "createdAt" DESC, id DESC LIMIT 50`],
    ['produits actifs : page de 50', `SELECT * FROM products WHERE "userId" = $1 AND "isActive" = true ORDER BY "createdAt" DESC, id DESC LIMIT 50`],
    ['dépenses : liste', `SELECT * FROM expenses WHERE "userId" = $1 ORDER BY date DESC`],
    ['ventes : recherche', `SELECT * FROM sales WHERE "userId" = $1 AND ("clientName" ILIKE '%Client 12%' OR "productName" ILIKE '%Client 12%') ORDER BY "createdAt" DESC, id DESC LIMIT 50`],
    ['expéditions : liste du client', `SELECT s.* FROM shipments s JOIN clients c ON c.id = s."clientId" WHERE c."userId" = $1 ORDER BY s."createdAt" DESC`],
  ];
  for (const [label, sql] of Q) {
    await db.query('BEGIN');
    await db.query(`SELECT set_config('app.user_id', $1::text, true)`, [String(uid)]);
    const r = await db.query(`EXPLAIN (ANALYZE, BUFFERS) ${sql}`, [uid]);
    await db.query('ROLLBACK');
    const lines = r.rows.map((x) => x['QUERY PLAN']);
    const scans = lines.filter((l) => /Scan|Sort|Limit/.test(l)).map((l) => l.replace(/\s*\(cost=[^)]*\)/, '').replace(/\s*\(actual[^)]*\)/, '').trim()).slice(0, 4).join(' ▸ ');
    const exec = (lines.find((l) => /Execution Time/.test(l)) || '').replace('Execution Time: ', '').trim();
    const buf = (lines.find((l) => /^Buffers:/.test(l.trim())) || '').trim();
    console.log(`${label.padEnd(34)} ${exec.padStart(12)}  ${scans}  ${buf}`);
  }
  await db.end();
}

(async () => {
  const [cmd, ...rest] = process.argv.slice(2);
  const flag = (n) => { const i = rest.indexOf(n); return i >= 0 ? rest[i + 1] : undefined; };
  if (cmd === 'setup') return setup();
  if (cmd === 'run') return run(flag('--label') || 'mesure', flag('--out'));
  if (cmd === 'compare') return compare(rest[0], rest[1]);
  if (cmd === 'explain') return explain();
  console.log('Usage : setup | run --label X --out f.json | compare a.json b.json | explain');
})().catch((e) => { console.error(e); process.exit(1); });
