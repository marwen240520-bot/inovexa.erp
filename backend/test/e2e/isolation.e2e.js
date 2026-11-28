// Tests de bout en bout des cloisonnements corrigés lors de l'audit de sécurité :
//  1. un produit ne peut pas pointer vers la catégorie d'une AUTRE société (ni à la création, ni à la modification), et la
//     valorisation du stock ne montre jamais le nom d'une catégorie étrangère ;
//  2. le profil ne renvoie aucun champ dérivé d'un secret ;
//  3. la recherche globale respecte les droits du membre d'équipe ;
//  4. les limites de débit des routes ouvertes (mot de passe oublié…) restent par adresse IP même avec un jeton valide.
// Lancé par run.sh sur une base neuve créée par les migrations (DATABASE_URL, BASE), sans serveur d'emails.
const BASE = process.env.BASE || 'http://127.0.0.1:4101';
let passes = 0, failures = 0;
function check(name, cond, extra) {
  if (cond) { passes++; console.log('  ok  ', name); }
  else { failures++; console.log('  FAIL', name, extra !== undefined ? JSON.stringify(extra).slice(0, 600) : ''); }
}
async function call(method, path, opts = {}) {
  const res = await fetch(BASE + path, {
    method,
    headers: { 'Content-Type': 'application/json', ...(opts.token ? { Authorization: `Bearer ${opts.token}` } : {}), ...(opts.headers || {}) },
    body: opts.body !== undefined ? JSON.stringify(opts.body) : undefined,
  });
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
  const A = await signUp('iso-a@test.tn', 'Société A');
  const B = await signUp('iso-b@test.tn', 'Société B');

  console.log('\n— Catégorie d’une autre société —');
  let r = await call('POST', '/categories', { token: A.token, body: { name: 'Secret-Fournisseurs-A' } });
  const catA = r.body?.id;
  check('société A : catégorie créée', r.status === 201 && Number.isInteger(catA), r);
  r = await call('POST', '/categories', { token: B.token, body: { name: 'Catégorie B' } });
  const catB = r.body?.id;
  r = await call('POST', '/products', { token: B.token, body: { name: 'Sonde', price: 1, quantity: 1, categoryId: catA } });
  check('société B : produit refusé dans la catégorie de A (400)', r.status === 400, r);
  const foreign = r;
  r = await call('POST', '/products', { token: B.token, body: { name: 'Sonde', price: 1, quantity: 1, categoryId: 987654 } });
  check('même réponse pour une catégorie qui n’existe pas (on ne peut pas deviner les identifiants des autres)', r.status === 400 && JSON.stringify(r.body) === JSON.stringify(foreign.body), r);
  r = await call('POST', '/products', { token: B.token, body: { name: 'Produit B', price: 10, quantity: 5, categoryId: catB } });
  const prodB = r.body?.id;
  check('société B : produit accepté dans SA catégorie', r.status === 201 && r.body.categoryId === catB, r);
  r = await call('PUT', `/products/${prodB}`, { token: B.token, body: { categoryId: catA } });
  check('société B : déplacement vers la catégorie de A refusé (400)', r.status === 400, r);
  r = await call('PUT', `/products/${prodB}`, { token: B.token, body: { categoryId: null } });
  check('retirer la catégorie reste possible', r.status === 200 && r.body.categoryId === null, r);
  r = await call('PUT', `/products/${prodB}`, { token: B.token, body: { categoryId: catB } });
  check('remettre sa propre catégorie reste possible', r.status === 200 && r.body.categoryId === catB, r);
  r = await call('GET', '/stock/valuation', { token: B.token });
  check('valorisation du stock de B : aucun nom de catégorie de A', r.status === 200 && !JSON.stringify(r.body).includes('Secret-Fournisseurs-A'), r.body);
  r = await call('DELETE', `/categories/${catA}`, { token: A.token });
  check('société A peut toujours supprimer sa catégorie (aucun produit étranger ne la retient)', r.status === 200, r);

  console.log('\n— Profil —');
  r = await call('GET', '/users/profile', { token: A.token });
  const keys = Object.keys(r.body || {});
  const secret = ['password', 'twoFactorSecret', 'passwordResetHash', 'emailCodeHash', 'emailCodeExpires', 'emailCodeAttempts', 'emailCodeSentAt', 'appleSub', 'googleSub', 'paddleCustomerId', 'tokenVersion'];
  check('le profil ne renvoie aucun champ interne ou dérivé d’un secret', r.status === 200 && secret.every((k) => !keys.includes(k)) && r.body.email === 'iso-a@test.tn', keys.filter((k) => secret.includes(k)));

  console.log('\n— Recherche globale et droits du membre d’équipe —');
  await call('POST', '/suppliers', { token: A.token, body: { name: 'Zeta Fournisseur', email: 'zeta-f@test.tn', phone: '71 000 000' } });
  await call('POST', '/clients', { token: A.token, body: { name: 'Zeta Client', email: 'zeta-c@test.tn', phone: '71 000 001' } });
  r = await call('GET', '/workspace-search?q=zeta&limit=10', { token: A.token });
  const ownerTypes = new Set((r.body.results || []).map((x) => x.type));
  check('le propriétaire trouve le client et le fournisseur', r.status === 200 && ownerTypes.has('clients') && ownerTypes.has('suppliers'), [...ownerTypes]);
  r = await call('POST', '/team/members', { token: A.token, body: { email: 'iso-vendeur@test.tn', name: 'Vendeur A', role: 'sales', password: 'Vendeur#2026' } });
  check('membre d’équipe « vendeur » créé', r.status === 201, r);
  r = await call('POST', '/auth/login', { body: { email: 'iso-vendeur@test.tn', password: 'Vendeur#2026' } });
  const seller = r.body.access_token;
  r = await call('GET', '/suppliers', { token: seller });
  const sellerSeesSuppliers = r.status === 200;
  r = await call('GET', '/workspace-search?q=zeta&limit=10', { token: seller });
  const sellerTypes = new Set((r.body.results || []).map((x) => x.type));
  check('le vendeur trouve le client', r.status === 200 && sellerTypes.has('clients'), [...sellerTypes]);
  check('la recherche ne montre au vendeur que ce que la page Fournisseurs lui montre', sellerTypes.has('suppliers') === sellerSeesSuppliers, { search: [...sellerTypes], page: sellerSeesSuppliers });
  r = await call('GET', '/workspace-search?q=zeta', { token: B.token });
  check('une autre société ne trouve rien', r.status === 200 && r.body.total === 0, r.body);

  console.log('\n— Limite de débit des routes ouvertes —');
  // Même machine, deux comptes : sans la correction, chaque jeton avait son propre compteur (5 par minute chacun).
  const ip = { 'X-Forwarded-For': '203.0.113.77' };
  const statuses = [];
  for (let i = 0; i < 8; i++) {
    r = await call('POST', '/auth/forgot-password', { token: i % 2 ? A.token : B.token, headers: ip, body: { email: `personne-${i}@test.tn` } });
    statuses.push(r.status);
  }
  check('mot de passe oublié : la limite par adresse IP s’applique même avec des jetons valides différents', statuses.includes(429) && statuses.indexOf(429) <= 6, statuses);

  console.log(`\n${passes} ok, ${failures} échec(s)`);
  process.exit(failures ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
