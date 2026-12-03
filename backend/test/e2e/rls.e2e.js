// Row-Level Security : l'API tourne avec un rôle ORDINAIRE (rls_app) et RLS_ENABLED=true (voir run.sh).
//  1. l'API fonctionne comme avant, deux sociétés ne se voient pas ;
//  2. la BASE elle-même refuse l'accès aux lignes d'une autre société, même sans « WHERE userId » (cas d'un oubli dans le code) ;
//  3. REFUS PAR DÉFAUT : sans contexte déclaré, la base ne montre rien ; « * » (contexte système déclaré : migrations, scripts,
//     administrateurs) montre tout ; le contexte « * » n'est jamais celui d'un client authentifié.
const { Client } = require('pg');
const BASE = process.env.BASE || 'http://127.0.0.1:4101';
let passes = 0, failures = 0;
function check(name, cond, extra) {
  if (cond) { passes++; console.log('  ok  ', name); }
  else { failures++; console.log('  FAIL', name, extra !== undefined ? JSON.stringify(extra).slice(0, 600) : ''); }
}
async function call(method, path, opts = {}) {
  const res = await fetch(BASE + path, { method, headers: { 'Content-Type': 'application/json', ...(opts.token ? { Authorization: `Bearer ${opts.token}` } : {}) }, body: opts.body !== undefined ? JSON.stringify(opts.body) : undefined });
  const text = await res.text();
  let body; try { body = JSON.parse(text); } catch { body = text; }
  return { status: res.status, body };
}
const PASSWORD = 'Essai#2026ok';

(async () => {
  const signUp = async (email, companyName) => {
    const r = await call('POST', '/auth/register', { body: { name: 'Sami Trabelsi', companyName, email, phone: '22 535 181', password: PASSWORD, sector: 'commerce', acceptTerms: true } });
    if (r.status !== 201) throw new Error(`inscription ${email} : ${r.status} ${JSON.stringify(r.body)}`);
    return { token: r.body.access_token, id: r.body.user.id };
  };
  const A = await signUp('rls-a@test.tn', 'Société A');
  const B = await signUp('rls-b@test.tn', 'Société B');

  console.log('\n— L’API fonctionne comme avant avec RLS actif —');
  for (const [who, S] of [['A', A], ['B', B]]) {
    let r = await call('POST', '/categories', { token: S.token, body: { name: `Cat ${who}` } });
    check(`${who} : catégorie créée`, r.status === 201, r);
    const categoryId = r.body.id;
    r = await call('POST', '/products', { token: S.token, body: { name: `Produit ${who}`, price: 10, quantity: 5, categoryId } });
    check(`${who} : produit créé dans sa catégorie`, r.status === 201, r);
    r = await call('POST', '/clients', { token: S.token, body: { name: `Client ${who}`, email: `client-${who.toLowerCase()}@x.tn` } });
    check(`${who} : client créé`, r.status === 201, r);
  }
  let r = await call('GET', '/products', { token: A.token });
  const listA = Array.isArray(r.body) ? r.body : r.body.data || r.body.items || [];
  check('A ne voit que ses produits', r.status === 200 && listA.length === 1 && listA[0].name === 'Produit A', r.body);
  r = await call('GET', '/clients', { token: B.token });
  const clB = Array.isArray(r.body) ? r.body : r.body.data || r.body.items || [];
  check('B ne voit que ses clients', r.status === 200 && clB.length === 1 && clB[0].name === 'Client B', r.body);
  const prodA = listA[0].id;
  r = await call('PUT', `/products/${prodA}`, { token: B.token, body: { name: 'Piraté' } });
  check('B ne peut pas modifier le produit de A (404)', r.status === 404, r);
  r = await call('DELETE', `/products/${prodA}`, { token: B.token });
  check('B ne peut pas supprimer le produit de A (404)', r.status === 404, r);
  r = await call('GET', `/products/${prodA}`, { token: A.token });
  check('le produit de A est intact', r.status === 200 && r.body.name === 'Produit A', r.body);

  console.log('\n— Le contexte de société arrive bien dans la base pendant une vraie requête —');
  // Un déclencheur (posé par le super-utilisateur) note la société vue par la base à chaque création de catégorie.
  const sup0 = new Client({ connectionString: process.env.SUPER_DATABASE_URL });
  await sup0.connect();
  await sup0.query(`CREATE TABLE rls_probe (who text); GRANT ALL ON rls_probe TO rls_app;
    CREATE FUNCTION rls_probe_fn() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER AS $$ BEGIN INSERT INTO rls_probe VALUES (coalesce(current_setting('app.user_id', true), 'NULL')); RETURN NEW; END $$;
    CREATE TRIGGER rls_probe_trg BEFORE INSERT ON categories FOR EACH ROW EXECUTE FUNCTION rls_probe_fn();`);
  await call('POST', '/categories', { token: A.token, body: { name: 'Sonde A' } });
  await call('POST', '/categories', { token: B.token, body: { name: 'Sonde B' } });
  await Promise.all(Array.from({ length: 20 }, (_, i) => call('POST', '/categories', { token: i % 2 ? A.token : B.token, body: { name: `Sonde ${i}` } })));
  const seen = (await sup0.query(`SELECT who, count(*)::int AS n FROM rls_probe GROUP BY who ORDER BY who`)).rows;
  const ids = new Set([String(A.id), String(B.id)]);
  check('chaque création de catégorie a été vue par la base avec la société de la requête (jamais NULL, jamais l’autre)', seen.length === 2 && seen.every((x) => ids.has(x.who)) && seen.reduce((a, x) => a + x.n, 0) === 22, seen);
  await sup0.query(`DROP TRIGGER rls_probe_trg ON categories`);
  await sup0.end();

  console.log('\n— La base elle-même refuse (rôle ordinaire, sans « WHERE userId ») —');
  const db = new Client({ connectionString: process.env.APP_DATABASE_URL });
  await db.connect();
  const sup = new Client({ connectionString: process.env.SUPER_DATABASE_URL });
  await sup.connect();
  const as = async (id, fn) => { await db.query(`SELECT set_config('app.user_id', $1, false)`, [id === null ? '' : String(id)]); return fn(); };
  const ALL = '*';
  const count = async (t) => Number((await db.query(`SELECT count(*)::int AS n FROM ${t}`)).rows[0].n);
  const roleInfo = (await db.query(`SELECT rolsuper, rolbypassrls FROM pg_roles WHERE rolname = current_user`)).rows[0];
  check('le rôle de test n’est ni super-utilisateur ni BYPASSRLS (sinon le test ne prouverait rien)', roleInfo.rolsuper === false && roleInfo.rolbypassrls === false, roleInfo);

  const total = async (t) => Number((await sup.query(`SELECT count(*)::int AS n FROM ${t}`)).rows[0].n);
  for (const t of ['products', 'categories', 'clients']) {
    const all = await total(t), mineA = Number((await sup.query(`SELECT count(*)::int AS n FROM ${t} WHERE "userId" = $1`, [A.id])).rows[0].n), mineB = all - mineA;
    check(`${t} : sans contexte déclaré → 0 ligne (refus par défaut)`, (await as(null, () => count(t))) === 0 && all > 0);
    check(`${t} : contexte système déclaré (*) → toutes les lignes`, (await as(ALL, () => count(t))) === all);
    check(`${t} : société A → seulement ses ${mineA} ligne(s)`, (await as(A.id, () => count(t))) === mineA && mineA > 0);
    check(`${t} : société B → seulement ses ${mineB} ligne(s)`, (await as(B.id, () => count(t))) === mineB && mineB > 0);
    check(`${t} : société inconnue → 0 ligne`, (await as(999999, () => count(t))) === 0);
  }
  let rows = (await as(A.id, () => db.query(`SELECT "userId" FROM clients`))).rows;
  check('SELECT sans WHERE sous la société A : uniquement des lignes de A', rows.length === 1 && rows[0].userId === A.id, rows);

  let err = null;
  try { await as(A.id, () => db.query(`INSERT INTO categories ("userId", name) VALUES ($1, 'Intrusion')`, [B.id])); } catch (e) { err = e; }
  check('INSERT d’une ligne au nom d’une autre société : refusé (row-level security)', !!err && /row-level security/i.test(err.message), err && err.message);
  const upd = await as(A.id, () => db.query(`UPDATE products SET name = 'Changé'`));
  check('UPDATE sans WHERE sous A : ne touche que 1 ligne (celle de A)', upd.rowCount === 1, upd.rowCount);
  const del = await as(B.id, () => db.query(`DELETE FROM products WHERE id = $1`, [prodA]));
  check('DELETE du produit de A sous B : 0 ligne supprimée', del.rowCount === 0, del.rowCount);
  check('le produit de B n’a pas été renommé', (await as(ALL, () => db.query(`SELECT name FROM products WHERE "userId" = $1`, [B.id]))).rows[0].name === 'Produit B');
  const blindUpdate = await as(null, () => db.query(`UPDATE products SET name = 'Hors contexte'`));
  check('UPDATE sans contexte déclaré : 0 ligne touchée', blindUpdate.rowCount === 0, blindUpdate.rowCount);
  let errNoCtx = null;
  try { await as(null, () => db.query(`INSERT INTO categories ("userId", name) VALUES ($1, 'Sans contexte')`, [A.id])); } catch (e) { errNoCtx = e; }
  check('INSERT sans contexte déclaré : refusé (row-level security)', !!errNoCtx && /row-level security/i.test(errNoCtx.message), errNoCtx && errNoCtx.message);
  const fresh = new Client({ connectionString: process.env.APP_DATABASE_URL });
  await fresh.connect();
  const neverSet = Number((await fresh.query(`SELECT count(*)::int AS n FROM products`)).rows[0].n);
  await fresh.end();
  check('connexion neuve où rien n’a jamais été posé : 0 ligne', neverSet === 0, neverSet);
  const viaOptions = new Client({ connectionString: process.env.APP_DATABASE_URL, options: '-c app.user_id=*' });
  await viaOptions.connect();
  const allViaOptions = Number((await viaOptions.query(`SELECT count(*)::int AS n FROM products`)).rows[0].n);
  await viaOptions.end();
  check('outil qui déclare * au démarrage (PGOPTIONS, pg_dump, migrations en ligne de commande) : tout est visible', allViaOptions === await total('products'), allViaOptions);
  await as(null, async () => {});
  await db.end();

  console.log('\n— Toutes les tables protégées (lues dans le catalogue PostgreSQL) —');
  const dbs = new Client({ connectionString: process.env.APP_DATABASE_URL });
  await dbs.connect();
  const protectedTables = (await sup.query(`SELECT c.relname AS t, c.relforcerowsecurity AS forced FROM pg_policy p JOIN pg_class c ON c.oid = p.polrelid WHERE p.polname = 'tenant_isolation' AND c.relrowsecurity ORDER BY 1`)).rows;
  check(`${protectedTables.length} tables protégées au total (lots 1 à 3) (FORCE ROW LEVEL SECURITY partout)`, protectedTables.length >= 44 && protectedTables.every((x) => x.forced), protectedTables.map((x) => x.t));
  const hasUserId = new Set((await sup.query(`SELECT table_name FROM information_schema.columns WHERE column_name IN ('userId', 'clientId') AND table_schema = 'public'`)).rows.map((x) => x.table_name));
  const CHILD = ['document_lines', 'document_installments', 'stock_count_lines', 'price_list_items']; // protégées par leur table mère
  check('chaque table protégée a une colonne userId (sauf les 4 tables filles, protégées par leur mère)', protectedTables.every((x) => hasUserId.has(x.t) || CHILD.includes(x.t)) && CHILD.every((c) => !hasUserId.has(c)), protectedTables.filter((x) => !hasUserId.has(x.t)));
  for (const { t } of protectedTables) {
    await dbs.query(`SELECT set_config('app.user_id', '999999', false)`);
    const none = Number((await dbs.query(`SELECT count(*)::int AS n FROM "${t}"`)).rows[0].n);
    await dbs.query(`SELECT set_config('app.user_id', '', false)`);
    const blind = Number((await dbs.query(`SELECT count(*)::int AS n FROM "${t}"`)).rows[0].n);
    await dbs.query(`SELECT set_config('app.user_id', '*', false)`);
    const all = Number((await dbs.query(`SELECT count(*)::int AS n FROM "${t}"`)).rows[0].n);
    const real = Number((await sup.query(`SELECT count(*)::int AS n FROM "${t}"`)).rows[0].n);
    check(`${t} : société inconnue → 0 ; sans contexte → 0 ; système (*) → ${real} ligne(s)`, none === 0 && blind === 0 && all === real, { none, blind, all, real });
  }
  await dbs.end();

  console.log('\n— Plusieurs requêtes en même temps : aucune fuite entre sociétés —');
  const results = await Promise.all(Array.from({ length: 40 }, (_, i) => call('GET', '/products', { token: i % 2 ? A.token : B.token }).then((x) => ({ i, x }))));
  const leak = results.filter(({ i, x }) => { const l = Array.isArray(x.body) ? x.body : x.body.data || x.body.items || []; return x.status !== 200 || l.length !== 1 || l[0].name !== (i % 2 ? 'Changé' : 'Produit B'); });
  check('40 lectures simultanées (A et B mélangées) : chacune ne voit que sa société', leak.length === 0, leak.slice(0, 2));

  await sup.end();
  console.log(`\n${passes} ok, ${failures} échec(s)`);
  process.exit(failures ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
