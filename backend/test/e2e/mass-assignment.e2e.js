// Liste blanche des champs : un client ne peut écrire en base QUE les champs déclarés dans le DTO de la route.
// Les champs techniques ou calculés qu'il ajoute (id, userId, total, séance de caisse, ticket, document, dates…) sont ignorés.
// Lancé par run.sh sur une base neuve.
const { Client } = require('pg');
const { api, check, setToken, summary } = require('./lib');

(async () => {
  let r = await api('POST', '/auth/login', { email: 'owner@test.tn', password: 'Test#12345' });
  check('login', r.status === 200 || r.status === 201, r);
  setToken(r.body.access_token || r.body.token);
  const me = r.body.user.id;

  r = await api('POST', '/products', { name: 'Ciment 50 kg', sku: 'CIM-50', price: 25, quantity: 0 });
  check('produit créé', r.status === 201, r);
  const productId = r.body.id;

  console.log('— Achat : champs calculés ou rattachés par le serveur');
  r = await api('POST', '/purchases', {
    productId, quantity: 4, unitPrice: 18.5, supplierName: 'Matériaux du Sud', status: 'pending',
    // champs qu'un client ne doit pas pouvoir fixer :
    id: 1, userId: 999999, total: 0.01, productName: 'Faux nom', posSessionId: 4242, ticketNumber: 'PIRATE-1', documentId: 77, createdAt: '2000-01-01T00:00:00Z',
  });
  check('achat créé', r.status === 201, r);
  const p = r.body;
  check('total calculé par le serveur (4 × 18,5), pas celui envoyé', Number(p.total) === 74, p.total);
  check('nom du produit repris du catalogue', p.productName === 'Ciment 50 kg', p.productName);
  check('ni séance de caisse, ni ticket, ni document venus du client', p.posSessionId == null && p.ticketNumber == null && p.documentId == null, p);
  check('rattaché à la société connectée', p.userId === me, p.userId);
  check('date de création posée par le serveur', new Date(p.createdAt).getFullYear() >= 2026, p.createdAt);

  r = await api('PATCH', `/purchases/${p.id}/status`, { status: 'piraté' });
  check('statut inconnu : 400', r.status === 400, r);
  r = await api('PATCH', `/purchases/${p.id}/status`, { status: 'delivered', total: 1, userId: 999999 });
  check('statut connu : accepté, rien d’autre ne change', r.status === 200 && r.body.status === 'delivered' && Number(r.body.total) === 74 && r.body.userId === me, r.body);

  console.log('— Catégorie : identité et société');
  r = await api('POST', '/categories', { name: 'Gros œuvre', description: 'Ciment, sable', id: 1, userId: 999999, createdAt: '2000-01-01' });
  check('catégorie créée pour la société connectée', r.status === 201 && r.body.userId === me && r.body.name === 'Gros œuvre', r.body);
  const catId = r.body.id;
  r = await api('PUT', `/categories/${catId}`, { name: 'Gros œuvre et maçonnerie', userId: 999999, id: 123456 });
  check('modification : le nom change, ni l’id ni la société', r.status === 200 && r.body.id === catId && r.body.userId === me && r.body.name === 'Gros œuvre et maçonnerie', r.body);
  r = await api('POST', '/categories', { name: 'X'.repeat(300) });
  check('nom trop long : 400 lisible', r.status === 400 && /255/.test(JSON.stringify(r.body)), r.body);

  console.log('— Client (DTO existant) : un champ inconnu n’atteint jamais la base');
  r = await api('POST', '/clients', { name: 'Hôtel Les Palmiers', email: 'achats@palmiers.tn', userId: 999999, ownerId: 5, id: 1, secretFlag: 'x' });
  check('client créé pour la société connectée', r.status === 201 && r.body.userId === me, r.body);
  check('champ inconnu retiré avant le service', r.body.secretFlag === undefined, r.body);

  // Vérification directe en base : aucune ligne n'a été rattachée à la société 999999.
  const db = new Client({ connectionString: process.env.SUPER_DATABASE_URL || process.env.DATABASE_URL });
  await db.connect();
  const stray = (await db.query(`SELECT (SELECT count(*) FROM purchases WHERE "userId" = 999999) + (SELECT count(*) FROM categories WHERE "userId" = 999999) + (SELECT count(*) FROM clients WHERE "userId" = 999999) AS n`)).rows[0].n;
  check('en base : aucune ligne au nom d’une autre société', Number(stray) === 0, stray);
  await db.end();

  summary();
})().catch((e) => { console.error(e); process.exit(1); });
