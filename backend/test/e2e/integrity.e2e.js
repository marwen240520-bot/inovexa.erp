// Phase 2 — intégrité des données et listes :
//  1. on ne supprime plus un client, fournisseur, produit, salarié, compte bancaire ou catégorie ENCORE UTILISÉ : 409 avec le détail
//     chiffré et la marche à suivre ; la suppression redevient possible dès que plus rien ne le référence ;
//  2. archivage des produits (la désactivation par statut existait déjà pour clients, fournisseurs et salariés) ;
//  3. pagination et recherche des listes EN OPTION : sans paramètre la réponse est un tableau comme avant, avec `limit` c'est
//     l'enveloppe { total, limit, offset, items } ;
//  4. une société ne voit ni ne modifie rien de l'autre ;
//  5. chaque requête de comptage du garde d'usage est valide sur le vrai schéma (une colonne mal écrite casserait la suppression).
// Lancé par run.sh sur une base neuve créée par les migrations (avec E2E_RLS=1 : API en rôle ordinaire soumis à la RLS).
const { Client } = require('pg');
const BASE = process.env.BASE || 'http://127.0.0.1:4101';
let passes = 0, failures = 0;
function check(name, cond, extra) {
  if (cond) { passes++; console.log('  ok  ', name); }
  else { failures++; console.log('  FAIL', name, extra !== undefined ? JSON.stringify(extra).slice(0, 700) : ''); }
}
async function call(method, path, opts = {}) {
  const res = await fetch(BASE + path, {
    method,
    headers: { 'Content-Type': 'application/json', ...(opts.token ? { Authorization: `Bearer ${opts.token}` } : {}) },
    body: opts.body !== undefined ? JSON.stringify(opts.body) : undefined,
  });
  const text = await res.text();
  let body; try { body = JSON.parse(text); } catch { body = text; }
  return { status: res.status, body };
}
const PASSWORD = 'Essai#2026ok';
const today = new Date().toISOString().slice(0, 10);
const has = (usage, label) => Array.isArray(usage) && usage.some((u) => u.label === label && u.count >= 1);

(async () => {
  const signUp = async (email, companyName) => {
    const r = await call('POST', '/auth/register', { body: { name: 'Sami Trabelsi', companyName, email, phone: '22 535 181', password: PASSWORD, sector: 'commerce', acceptTerms: true } });
    if (r.status !== 201) throw new Error(`inscription ${email} : ${r.status} ${JSON.stringify(r.body)}`);
    return { token: r.body.access_token, id: r.body.user.id };
  };
  const A = await signUp('integrite-a@test.tn', 'Société A');
  const B = await signUp('integrite-b@test.tn', 'Société B');
  const a = (m, p, body) => call(m, p, { token: A.token, body });
  const b = (m, p, body) => call(m, p, { token: B.token, body });
  let r;

  r = await a('PUT', '/company', { legalName: 'Société A SARL', legalForm: 'SARL', taxId: '1234567X/A/M/000', tradeRegister: 'B1234562020', address: '12 rue de Carthage', city: 'Tunis', postalCode: '1000', bankName: 'BIAT', bankAccount: '08 006 0123456789012 34', shareCapital: 10000, phone: '71000000', email: 'contact@a.tn' });
  check('société A : fiche légale renseignée (nécessaire pour valider un document)', r.status === 200, r);

  // ═════════════════════════════════ CLIENTS ═════════════════════════════════
  console.log('\n— Clients : suppression refusée tant qu’ils sont utilisés —');
  const newClient = async (name) => (await a('POST', '/clients', { name, email: `${name.toLowerCase().replace(/\W+/g, '')}@x.tn` })).body;
  const c1 = await newClient('Client Libre');
  r = await a('DELETE', `/clients/${c1.id}`);
  check('client sans aucun usage : suppression acceptée (comportement conservé)', r.status === 200 && r.body.success === true, r);
  r = await a('GET', `/clients/${c1.id}`);
  check('… et il a bien disparu (404)', r.status === 404, r);

  const c2 = await newClient('Client Facture');
  r = await a('POST', '/documents', { type: 'invoice', partyId: c2.id, lines: [{ description: 'Prestation', quantity: 1, unitPriceHT: 100, vatRate: 19 }] });
  const draftInvoice = r.body;
  check('document brouillon créé pour ce client', r.status === 201 && draftInvoice.partyId === c2.id, r);
  r = await a('DELETE', `/clients/${c2.id}`);
  check('client lié à un document : suppression REFUSÉE (409)', r.status === 409, r);
  check('… code stable IN_USE pour l’interface', r.body.code === 'IN_USE', r.body);
  check('… détail chiffré : 1 document', has(r.body.usage, 'document'), r.body.usage);
  check('… message lisible : « document » et marche à suivre « inactif »', /Impossible de supprimer ce client/.test(r.body.message) && /1 document/.test(r.body.message) && /inactif/.test(r.body.message), r.body.message);
  r = await a('GET', `/clients/${c2.id}`);
  check('… le client existe toujours (rien n’a été supprimé)', r.status === 200 && r.body.id === c2.id, r);
  r = await a('GET', `/documents/${draftInvoice.id}`);
  check('… et le document garde son lien vers le client', r.status === 200 && r.body.partyId === c2.id, r.body);
  r = await a('PATCH', `/clients/${c2.id}/status`, { status: 'inactive' });
  check('désactivation par statut « inactif » : fonctionne (alternative proposée)', r.status === 200 && r.body.status === 'inactive', r);
  r = await a('DELETE', `/documents/${draftInvoice.id}`);
  check('suppression du brouillon : toujours possible', r.status === 200, r);
  r = await a('DELETE', `/clients/${c2.id}`);
  check('client dé-référencé : suppression acceptée', r.status === 200, r);

  const c3 = await newClient('Client Projet');
  r = await a('POST', '/projects', { name: 'Chantier Nord', clientId: c3.id });
  const project = r.body;
  check('projet lié au client créé', (r.status === 201 || r.status === 200) && project.clientId === c3.id, r);
  r = await a('DELETE', `/clients/${c3.id}`);
  check('client lié à un projet : 409 « 1 projet »', r.status === 409 && has(r.body.usage, 'projet') && /1 projet/.test(r.body.message), r.body);
  r = await a('DELETE', `/projects/${project.id}`);
  check('projet supprimé', r.status === 200, r);
  r = await a('DELETE', `/clients/${c3.id}`);
  check('client libéré : suppression acceptée', r.status === 200, r);

  const c4 = await newClient('Client Multi');
  await a('POST', '/documents', { type: 'quote', partyId: c4.id, lines: [{ description: 'Devis 1', quantity: 1, unitPriceHT: 10, vatRate: 19 }] });
  await a('POST', '/documents', { type: 'quote', partyId: c4.id, lines: [{ description: 'Devis 2', quantity: 1, unitPriceHT: 20, vatRate: 19 }] });
  await a('POST', '/projects', { name: 'Projet Multi', clientId: c4.id });
  r = await a('DELETE', `/clients/${c4.id}`);
  check('plusieurs usages : tous comptés (2 documents + 1 projet)', r.status === 409 && r.body.usage.some((u) => u.label === 'documents' && u.count === 2) && has(r.body.usage, 'projet'), r.body.usage);
  check('… phrase au pluriel et « et » final', /2 documents et 1 projet/.test(r.body.message), r.body.message);

  console.log('\n— Une société ne supprime pas (et ne devine pas) les clients de l’autre —');
  r = await b('DELETE', `/clients/${c4.id}`);
  check('société B : suppression d’un client de A → 404 (pas 409 : on ne révèle rien)', r.status === 404, r);

  // ═══════════════════════════════ FOURNISSEURS ═══════════════════════════════
  console.log('\n— Fournisseurs —');
  const s1 = (await a('POST', '/suppliers', { name: 'Fournisseur Libre' })).body;
  r = await a('DELETE', `/suppliers/${s1.id}`);
  check('fournisseur sans usage : supprimé', r.status === 200, r);
  const s2 = (await a('POST', '/suppliers', { name: 'Fournisseur Commande' })).body;
  r = await a('POST', '/documents', { type: 'purchase_order', partyId: s2.id, lines: [{ description: 'Matière', quantity: 2, unitPriceHT: 50, vatRate: 19 }] });
  const po = r.body;
  check('bon de commande fournisseur créé', r.status === 201 && po.partyId === s2.id, r);
  r = await a('DELETE', `/suppliers/${s2.id}`);
  check('fournisseur lié à un document : 409 « document »', r.status === 409 && has(r.body.usage, 'document') && /ce fournisseur/.test(r.body.message) && /inactif/.test(r.body.message), r.body);
  r = await a('PATCH', `/suppliers/${s2.id}/status`, { status: 'inactive' });
  check('désactivation par statut possible', r.status === 200 && r.body.status === 'inactive', r);
  await a('DELETE', `/documents/${po.id}`);
  r = await a('DELETE', `/suppliers/${s2.id}`);
  check('fournisseur dé-référencé : supprimé', r.status === 200, r);

  // ═════════════════════════════════ PRODUITS ═════════════════════════════════
  console.log('\n— Produits : suppression refusée, archivage proposé —');
  const newProduct = async (token, name, extra = {}) => (await call('POST', '/products', { token, body: { name, sku: name.slice(0, 6).toUpperCase(), price: 10, quantity: 0, ...extra } })).body;

  // Produit créé par erreur (avec son stock initial) : reste supprimable, sans laisser de ligne orpheline.
  const p1 = await newProduct(A.token, 'Produit Erreur', { quantity: 5 });
  r = await a('GET', `/stock/movements?productId=${p1.id}`);
  const openingRows = (Array.isArray(r.body) ? r.body : r.body.items || []).filter((m) => m.productId === p1.id);
  check('produit avec stock initial : le journal contient son mouvement « opening »', openingRows.length >= 1 && openingRows.every((m) => m.type === 'opening'), openingRows);
  r = await a('DELETE', `/products/${p1.id}`);
  check('produit sans historique (stock initial seul) : suppression acceptée', r.status === 200, r);
  r = await a('GET', '/stock/movements');
  const left = (Array.isArray(r.body) ? r.body : r.body.items || []).filter((m) => m.productId === p1.id);
  check('… et son stock initial est retiré avec lui (aucune ligne orpheline dans le journal)', left.length === 0, left);
  r = await a('GET', '/stock/levels');
  const lv = (Array.isArray(r.body) ? r.body : r.body.items || r.body.levels || []).filter((l) => l.productId === p1.id);
  check('… ni dans les niveaux de stock', lv.length === 0, lv);

  // Produit utilisé par un document.
  const p2 = await newProduct(A.token, 'Produit Document', { quantity: 10 });
  const cli = await newClient('Client Pour Produit');
  r = await a('POST', '/documents', { type: 'invoice', partyId: cli.id, lines: [{ productId: p2.id, quantity: 2 }] });
  const inv2 = r.body;
  check('brouillon de facture avec une ligne produit', r.status === 201, r);
  r = await a('DELETE', `/products/${p2.id}`);
  check('produit présent sur un document : 409 « ligne de document »', r.status === 409 && has(r.body.usage, 'ligne de document'), r.body);
  check('… message : « Archivez-le »', /Impossible de supprimer ce produit/.test(r.body.message) && /Archivez-le/.test(r.body.message), r.body.message);
  r = await a('GET', `/products/${p2.id}`);
  check('… le produit et son stock sont intacts', r.status === 200 && Number(r.body.quantity) === 10, r.body);

  console.log('\n— Archivage —');
  r = await a('PATCH', `/products/${p2.id}/archive`);
  check('archivage : 200 et isActive=false', r.status === 200 && r.body.isActive === false, r);
  r = await a('GET', '/products');
  check('liste par défaut : le produit archivé n’y est plus', Array.isArray(r.body) && !r.body.some((p) => p.id === p2.id), r.body.length);
  r = await a('GET', '/products?archived=true');
  check('?archived=true : seulement les archivés', Array.isArray(r.body) && r.body.length === 1 && r.body[0].id === p2.id, r.body);
  r = await a('GET', '/products?archived=all');
  check('?archived=all : tous', Array.isArray(r.body) && r.body.some((p) => p.id === p2.id), r.body.length);
  r = await a('GET', `/products/${p2.id}`);
  check('fiche d’un produit archivé : toujours consultable', r.status === 200 && r.body.isActive === false, r);
  r = await a('GET', `/documents/${inv2.id}`);
  check('le document garde sa ligne produit après archivage', r.status === 200 && r.body.lines.some((l) => l.productId === p2.id), r.body.lines);
  r = await a('GET', '/stock/levels');
  const archivedLevels = (Array.isArray(r.body) ? r.body : r.body.items || r.body.levels || []).filter((l) => l.productId === p2.id);
  check('le stock d’un produit archivé reste suivi (niveaux de stock intacts : 10 en stock)', archivedLevels.length >= 1 && archivedLevels.reduce((s, l) => s + Number(l.quantity), 0) === 10, archivedLevels);
  r = await a('PATCH', `/products/${p2.id}/restore`);
  check('restauration : 200 et isActive=true', r.status === 200 && r.body.isActive === true, r);
  r = await a('GET', '/products');
  check('… de retour dans la liste par défaut', r.body.some((p) => p.id === p2.id), r.body.length);
  r = await a('PUT', `/products/${p2.id}`, { isActive: false, name: 'Produit Document' });
  check('PUT ne peut PAS archiver (champ non autorisé retiré) : l’archivage passe par sa route dédiée', r.status === 200 && r.body.isActive === true, r.body);
  r = await b('PATCH', `/products/${p2.id}/archive`);
  check('société B : archivage d’un produit de A refusé (404)', r.status === 404, r);
  r = await b('DELETE', `/products/${p2.id}`);
  check('société B : suppression d’un produit de A refusée (404)', r.status === 404, r);

  // Autres usages d'un produit.
  const p3 = await newProduct(A.token, 'Produit Vendu', { quantity: 20 });
  r = await a('POST', '/sales', { productId: p3.id, quantity: 2, unitPrice: 10, clientName: 'Passage' });
  check('vente enregistrée', r.status === 201, r);
  r = await a('DELETE', `/products/${p3.id}`);
  check('produit vendu : 409 « vente » (et mouvements de stock)', r.status === 409 && has(r.body.usage, 'vente') && has(r.body.usage, 'mouvement de stock'), r.body.usage);

  const p4 = await newProduct(A.token, 'Produit Acheté', { quantity: 1 });
  r = await a('POST', '/purchases', { productId: p4.id, quantity: 3, unitPrice: 5, supplierName: 'Fournisseur Passage' });
  check('achat enregistré', r.status === 201, r);
  r = await a('DELETE', `/products/${p4.id}`);
  check('produit acheté : 409 avec le détail « achat » (message précis, pas seulement la contrainte de base)', r.status === 409 && has(r.body.usage, 'achat') && /Impossible de supprimer ce produit/.test(r.body.message), r.body);

  const p5 = await newProduct(A.token, 'Produit Ajusté', { quantity: 0 });
  r = await a('POST', '/stock/adjustments', { productId: p5.id, quantity: 4, reason: 'found', note: 'retrouvé' });
  check('ajustement de stock (+4)', r.status === 201, r);
  r = await a('DELETE', `/products/${p5.id}`);
  check('produit avec mouvement de stock : 409 « mouvement de stock »', r.status === 409 && has(r.body.usage, 'mouvement de stock'), r.body);

  // ═════════════════════════════════ SALARIÉS ═════════════════════════════════
  console.log('\n— Salariés —');
  const e1 = (await a('POST', '/employees', { name: 'Salarié Libre', email: 'libre@x.tn', salary: 900, status: 'active' })).body;
  r = await a('DELETE', `/employees/${e1.id}`);
  check('salarié sans usage : supprimé', r.status === 200, r);
  const e2 = (await a('POST', '/employees', { name: 'Salarié Payé', email: 'paye@x.tn', salary: 1200, status: 'active', createdAt: '2026-01-01' })).body;
  r = await a('POST', '/hr/payroll/generate', { year: 2026, month: 3 });
  check('paie générée', r.status === 201 || r.status === 200, r);
  r = await a('DELETE', `/employees/${e2.id}`);
  check('salarié avec bulletin de paie : 409 « bulletin de paie »', r.status === 409 && has(r.body.usage, 'bulletin de paie') && /Impossible de supprimer ce salarié/.test(r.body.message), r.body);
  r = await a('PATCH', `/employees/${e2.id}/status`, { status: 'inactive' });
  check('désactivation par statut possible', r.status === 200 && r.body.status === 'inactive', r);

  // ═══════════════════════════ COMPTES BANCAIRES ═══════════════════════════
  console.log('\n— Comptes bancaires —');
  const bk1 = (await a('POST', '/finance/accounts', { name: 'Compte libre', type: 'checking', balance: 0 })).body;
  r = await a('DELETE', `/finance/accounts/${bk1.id}`);
  check('compte sans usage : supprimé', r.status === 200, r);
  const bk2 = (await a('POST', '/finance/accounts', { name: 'BIAT courant', type: 'checking', balance: 0 })).body;
  const payer = await newClient('Client Payeur');
  r = await a('POST', '/documents', { type: 'invoice', partyId: payer.id, lines: [{ description: 'Service', quantity: 1, unitPriceHT: 100, vatRate: 19 }] });
  const inv3 = r.body;
  r = await a('POST', `/documents/${inv3.id}/validate`);
  check('facture validée', r.status === 200 || r.status === 201, r);
  r = await a('POST', `/documents/${inv3.id}/payments`, { amount: 50, method: 'transfer', reference: 'VIR-INT-1', bankAccountId: bk2.id });
  check('règlement rattaché au compte bancaire', r.status === 201 || r.status === 200, r);
  r = await a('DELETE', `/finance/accounts/${bk2.id}`);
  check('compte utilisé par un règlement : 409 « règlement »', r.status === 409 && has(r.body.usage, 'règlement') && /ce compte bancaire/.test(r.body.message), r.body);
  r = await a('GET', '/finance/accounts');
  check('… le compte est toujours là', Array.isArray(r.body) && r.body.some((x) => x.id === bk2.id), r.body);

  // ═══════════════════════════════ CATÉGORIES ═══════════════════════════════
  console.log('\n— Catégories —');
  const k1 = (await a('POST', '/categories', { name: 'Catégorie vide' })).body;
  r = await a('DELETE', `/categories/${k1.id}`);
  check('catégorie sans produit : supprimée', r.status === 200, r);
  const k2 = (await a('POST', '/categories', { name: 'Catégorie pleine' })).body;
  const pk = await newProduct(A.token, 'Produit Rangé', { categoryId: k2.id });
  r = await a('DELETE', `/categories/${k2.id}`);
  check('catégorie contenant un produit : 409 « produit » (message précis)', r.status === 409 && has(r.body.usage, 'produit') && /cette catégorie/.test(r.body.message) && /elle est utilisée/.test(r.body.message), r.body);
  await a('PUT', `/products/${pk.id}`, { categoryId: null });
  r = await a('DELETE', `/categories/${k2.id}`);
  check('produit déplacé : catégorie supprimée', r.status === 200, r);

  // ═════════════ Les requêtes de comptage sont valides sur le vrai schéma ═════════════
  console.log('\n— Garde d’usage : chaque requête de comptage est valide sur le vrai schéma —');
  const { USAGE_RULES } = require('../../dist/common/integrity/usage');
  const pg = new Client({ connectionString: process.env.SUPER_DATABASE_URL || process.env.DATABASE_URL });
  await pg.connect();
  let ruleCount = 0, badRules = [];
  for (const [kind, rules] of Object.entries(USAGE_RULES)) {
    for (const rule of rules) {
      ruleCount++;
      try { await pg.query(rule.sql, [A.id, 0]); } catch (e) { badRules.push(`${kind} / ${rule.label[0]} : ${e.message}`); }
    }
  }
  await pg.end();
  check(`${ruleCount} requêtes de comptage exécutées sans erreur`, ruleCount >= 25 && badRules.length === 0, badRules);

  // ═══════════════════════ PAGINATION ET RECHERCHE (en option) ═══════════════════════
  console.log('\n— Pagination et recherche : sans paramètre, la réponse est celle d’avant —');
  for (let i = 1; i <= 5; i++) await a('POST', '/clients', { name: `Pagine ${i}`, email: `pagine${i}@x.tn` });
  await a('POST', '/clients', { name: 'Promo 50% remise', email: 'promo@x.tn' });
  r = await a('GET', '/clients');
  const allClients = r.body;
  check('GET /clients (sans paramètre) : un tableau, comme avant', r.status === 200 && Array.isArray(allClients) && allClients.length >= 6, r.body);
  check('… avec le total dépensé calculé comme avant', allClients.every((c) => 'totalSpent' in c));
  r = await a('GET', '/clients?limit=2');
  check('?limit=2 : enveloppe { total, limit, offset, items }', r.status === 200 && r.body.limit === 2 && r.body.offset === 0 && r.body.total === allClients.length && r.body.items.length === 2, r.body);
  check('… les éléments de la page ont aussi le total dépensé', r.body.items.every((c) => 'totalSpent' in c), r.body.items[0]);
  const seen = new Set();
  for (let off = 0; off < allClients.length; off += 2) {
    const pageR = await a('GET', `/clients?limit=2&offset=${off}`);
    pageR.body.items.forEach((c) => seen.add(c.id));
  }
  check('parcourir toutes les pages ramène chaque client une seule fois (ordre stable)', seen.size === allClients.length, [seen.size, allClients.length]);
  r = await a('GET', '/clients?search=PAGINE%203');
  check('?search= sans limit : tableau filtré, insensible à la casse', Array.isArray(r.body) && r.body.length === 1 && r.body[0].name === 'Pagine 3', r.body);
  r = await a('GET', '/clients?limit=10&search=pagine');
  check('?limit + ?search : total = nombre de correspondances', r.body.total === 5 && r.body.items.length === 5, r.body.total);
  r = await a('GET', '/clients?search=50%25');
  check('le « % » de la recherche est littéral, pas un joker', Array.isArray(r.body) && r.body.length === 1 && r.body[0].name === 'Promo 50% remise', r.body.map && r.body.map((c) => c.name));
  r = await a('GET', '/clients?limit=0');
  check('limit=0 refusé (400)', r.status === 400, r);
  r = await a('GET', '/clients?limit=1000');
  check('limit=1000 refusé (400) : plafond de 200', r.status === 400, r);
  r = await a('GET', '/clients?limit=abc');
  check('limit=abc refusé (400)', r.status === 400, r);
  r = await a('GET', '/clients?offset=-1&limit=5');
  check('offset négatif refusé (400)', r.status === 400, r);
  r = await b('GET', '/clients?limit=50&search=Pagine');
  check('société B : ne voit aucun client de A, même par la recherche', r.status === 200 && r.body.total === 0 && r.body.items.length === 0, r.body);

  console.log('\n— Même règle sur les autres listes —');
  await newProduct(A.token, 'Page Produit 1'); await newProduct(A.token, 'Page Produit 2');
  await a('POST', '/suppliers', { name: 'Page Fournisseur' });
  await a('POST', '/employees', { name: 'Page Salarié', email: 'ps@x.tn', salary: 800 });
  await a('POST', '/finance/expenses', { amount: 119, amountHT: 100, taxRate: 19, category: 'Fournitures', description: 'Papier page', date: today, paymentMethod: 'cash', vendor: 'Papeterie' });
  const lists = ['/clients', '/suppliers', '/products', '/employees', '/sales', '/purchases', '/orders', '/projects', '/finance/expenses'];
  for (const path of lists) {
    const plain = await a('GET', path);
    check(`${path} sans paramètre : tableau`, plain.status === 200 && Array.isArray(plain.body), plain.body);
    const paged = await a('GET', `${path}?limit=1`);
    check(`${path}?limit=1 : enveloppe`, paged.status === 200 && Array.isArray(paged.body.items) && paged.body.limit === 1 && paged.body.offset === 0 && paged.body.total === plain.body.length && paged.body.items.length === Math.min(1, plain.body.length), paged.body);
  }
  r = await a('GET', '/products?limit=10&search=page%20produit');
  check('/products : recherche par nom', r.body.total === 2, r.body.total);
  r = await a('GET', '/finance/expenses?search=papier');
  check('/finance/expenses : recherche dans la description', Array.isArray(r.body) && r.body.length === 1, r.body);
  r = await a('GET', `/finance/expenses?year=${new Date().getFullYear()}&limit=5`);
  check('/finance/expenses : le filtre année continue de fonctionner avec la pagination', r.status === 200 && r.body.total >= 1, r.body);
  r = await a('GET', `/finance/expenses?year=1999`);
  check('/finance/expenses : année hors bornes refusée (400)', r.status === 400, r);
  for (const period of ['week', 'month', 'year', 'nimporte']) {
    r = await a('GET', `/sales?period=${period}`);
    check(`/sales?period=${period} : toujours un tableau (filtre de période inchangé)`, r.status === 200 && Array.isArray(r.body), r.body);
  }
  r = await a('GET', '/sales?period=week&limit=5');
  check('/sales : période + pagination ensemble', r.status === 200 && r.body.total >= 1 && r.body.items.length >= 1, r.body);
  r = await a('GET', '/purchases?period=month&limit=5');
  check('/purchases : période + pagination ensemble (avec la relation produit)', r.status === 200 && r.body.total >= 1, r.body);

  console.log(`\n${passes} ok, ${failures} échec(s)`);
  process.exit(failures ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
