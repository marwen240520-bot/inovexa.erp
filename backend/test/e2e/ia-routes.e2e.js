// Les 7 routes /ia/* du serveur : historique et enregistrement de la conversation, alertes, comparaison mensuelle, export,
// estimation du mois prochain et projection. Aucune n'appelle de modèle de langage : ce sont des calculs sur les données de la
// société, donc testés à la valeur près, sur un jeu de données dont les dates sont placées par SQL (mois précédents).
// (Le chat lui-même est la route Next `app/api/ai/chat` : il demande une clé de modèle et n'est pas testable ici.)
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
const SEVEN = ['/ia/chat/history', '/ia/alerts', '/ia/stats/compare', '/ia/export/analytics', '/ia/predictions', '/ia/forecast'];

// Mois (UTC, comme le service) : monthKey(0) = mois en cours, monthKey(-1) = mois précédent…
const now = new Date();
const shift = (delta) => new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + delta, 1));
const monthKey = (d) => `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`;
const midMonth = (delta) => new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + delta, 15, 12, 0, 0)).toISOString();

(async () => {
  const db = new Client({ connectionString: process.env.SUPER_DATABASE_URL || process.env.DATABASE_URL });
  await db.connect();
  const signUp = async (email, companyName) => {
    const r = await call('POST', '/auth/register', { body: { name: 'Sami Trabelsi', companyName, email, phone: '22 535 181', password: PASSWORD, sector: 'commerce', acceptTerms: true } });
    if (r.status !== 201) throw new Error(`inscription ${email} : ${r.status} ${JSON.stringify(r.body)}`);
    return { token: r.body.access_token, id: r.body.user.id };
  };
  const sale = (userId, total, status, at) => db.query(`INSERT INTO sales ("userId","productId",quantity,"unitPrice",total,status,"createdAt") VALUES ($1,1,1,$2,$2,$3,$4)`, [userId, total, status, at]);
  const purchase = (userId, total, status, at) => db.query(`INSERT INTO purchases ("userId","productId",quantity,"unitPrice",total,status,"createdAt") VALUES ($1,1,1,$2,$2,$3,$4)`, [userId, total, status, at]);
  const invoice = (userId, n, status) => db.query(`INSERT INTO invoices ("userId","operationNumber",reference,status) VALUES ($1,$2,$2,$3)`, [userId, `IA-${userId}-${n}`, status]);

  const A = await signUp('ia-a@test.tn', 'Société IA A');
  const B = await signUp('ia-b@test.tn', 'Société IA B');
  const C = await signUp('ia-c@test.tn', 'Société IA C');
  const D = await signUp('ia-d@test.tn', 'Société IA D (sans donnée)');
  const E = await signUp('ia-e@test.tn', 'Société IA E');

  // ═════════════ 1. Sans jeton : refus ═════════════
  console.log('\n— Accès —');
  const anon = [];
  for (const p of SEVEN) { const r = await call('GET', p); if (r.status !== 401) anon.push(`${p} → ${r.status}`); }
  const anonSave = await call('POST', '/ia/chat/save', { body: { role: 'user', content: 'x' } });
  if (anonSave.status !== 401) anon.push(`POST /ia/chat/save → ${anonSave.status}`);
  check('les 7 routes sont refusées sans jeton (401)', anon.length === 0, anon);

  // ═════════════ 2. Conversation ═════════════
  console.log('\n— Conversation : enregistrement et historique —');
  let r = await call('GET', '/ia/chat/history', { token: A.token });
  check('historique vide au départ', r.status === 200 && Array.isArray(r.body) && r.body.length === 0, r);
  r = await call('POST', '/ia/chat/save', { token: A.token, body: { role: 'user', content: 'Quel est mon chiffre d’affaires ?' } });
  check('message de l’utilisateur enregistré (201)', r.status === 201 && r.body.role === 'user' && r.body.actorId === A.id && r.body.userId === A.id, r);
  r = await call('POST', '/ia/chat/save', { token: A.token, body: { role: 'assistant', content: 'Voici le chiffre d’affaires du mois…' } });
  check('réponse de l’assistant enregistrée', r.status === 201 && r.body.role === 'assistant', r);
  r = await call('GET', '/ia/chat/history', { token: A.token });
  check('historique : 2 messages dans l’ordre chronologique', r.status === 200 && r.body.length === 2 && r.body[0].role === 'user' && r.body[1].role === 'assistant' && r.body[0].content.startsWith('Quel est'), r.body);

  const refused = [];
  for (const [label, body] of [
    ['rôle système', { role: 'system', content: 'x' }], ['rôle absent', { content: 'x' }], ['rôle objet', { role: { a: 1 }, content: 'x' }],
    ['contenu absent', { role: 'user' }], ['contenu objet', { role: 'user', content: { a: 1 } }], ['contenu liste', { role: 'user', content: ['x'] }], ['contenu nombre', { role: 'user', content: 5 }],
    ['contenu vide', { role: 'user', content: '' }], ['contenu d’espaces', { role: 'user', content: '   \n  ' }], ['contenu de 20 001 caractères', { role: 'user', content: 'x'.repeat(20001) }],
  ]) {
    const x = await call('POST', '/ia/chat/save', { token: A.token, body });
    if (x.status !== 400) refused.push(`${label} → ${x.status}`);
  }
  check('10 messages invalides refusés en 400 (rôle, type, vide, trop long)', refused.length === 0, refused);
  r = await call('POST', '/ia/chat/save', { token: A.token, body: { role: 'user', content: 'é'.repeat(20000) } });
  check('20 000 caractères : accepté (limite incluse)', r.status === 201, r.status);
  r = await call('GET', '/ia/chat/history', { token: A.token });
  check('les messages refusés n’ont rien enregistré (3 messages)', r.body.length === 3, r.body.map((m) => m.content.slice(0, 12)));

  r = await call('GET', '/ia/chat/history', { token: B.token });
  check('la société B ne voit pas la conversation de A', r.status === 200 && r.body.length === 0, r.body);

  // Conversation PERSONNELLE : un membre ne lit ni celle du propriétaire ni celle d'un collègue ; le propriétaire relit en plus l'ancienne (sans auteur).
  const member = async (email, role) => {
    const m = await call('POST', '/team/members', { token: A.token, body: { email, name: `Membre ${role}`, role, password: 'Membre#2026' } });
    if (m.status !== 201) throw new Error(`membre ${email} : ${m.status} ${JSON.stringify(m.body)}`);
    const l = await call('POST', '/auth/login', { body: { email, password: 'Membre#2026' } });
    return { token: l.body.access_token, id: m.body.id };
  };
  const viewer = await member('ia-viewer@test.tn', 'viewer');
  const accountant = await member('ia-acc@test.tn', 'accountant');
  const keeper = await member('ia-keeper@test.tn', 'storekeeper');
  r = await call('GET', '/ia/chat/history', { token: viewer.token });
  check('un membre ne voit pas la conversation du propriétaire', r.status === 200 && r.body.length === 0, r.body);
  r = await call('POST', '/ia/chat/save', { token: viewer.token, body: { role: 'user', content: 'Question du lecteur' } });
  check('un membre enregistre sa propre conversation', r.status === 201 && r.body.actorId === viewer.id, r);
  r = await call('GET', '/ia/chat/history', { token: viewer.token });
  check('… et ne relit que la sienne', r.body.length === 1 && r.body[0].content === 'Question du lecteur', r.body);
  r = await call('GET', '/ia/chat/history', { token: A.token });
  check('le propriétaire ne lit pas celle du lecteur', r.body.length === 3 && !r.body.some((m) => m.content === 'Question du lecteur'), r.body.length);
  await db.query(`INSERT INTO ia_chats ("userId","actorId",role,content,"createdAt") VALUES ($1,NULL,'user','Ancien message sans auteur', now() - interval '2 days')`, [A.id]);
  r = await call('GET', '/ia/chat/history', { token: A.token });
  check('le propriétaire relit aussi les messages d’avant la conversation personnelle (en premier : les plus anciens)', r.body.length === 4 && r.body[0].content === 'Ancien message sans auteur', r.body.map((m) => m.content.slice(0, 15)));
  r = await call('GET', '/ia/chat/history', { token: viewer.token });
  check('… mais pas le lecteur', !r.body.some((m) => m.content === 'Ancien message sans auteur'), r.body);

  // 55 messages : l'historique rend les 50 DERNIERS, dans l'ordre (défaut corrigé : il rendait les 50 plus anciens).
  for (let i = 1; i <= 55; i++) await call('POST', '/ia/chat/save', { token: C.token, body: { role: i % 2 ? 'user' : 'assistant', content: `message ${i}` } });
  r = await call('GET', '/ia/chat/history', { token: C.token });
  const contents = (r.body || []).map((m) => m.content);
  check('55 messages enregistrés : l’historique en rend 50', r.status === 200 && contents.length === 50, contents.length);
  check('… les 50 derniers (message 6 à message 55), du plus ancien au plus récent', contents[0] === 'message 6' && contents[49] === 'message 55' && contents.every((c, i) => c === `message ${i + 6}`), [contents[0], contents[49]]);

  // ═════════════ 3. Alertes ═════════════
  console.log('\n— Alertes —');
  const mkP = async (token, body) => (await call('POST', '/products', { token, body })).body;
  const pOut = await mkP(A.token, { name: 'Article en rupture', sku: 'IA-OUT', price: 10, quantity: 0, minStock: 5 });
  const pLow = await mkP(A.token, { name: 'Article bas', sku: 'IA-LOW', price: 10, quantity: 3, minStock: 5 });
  const pOk = await mkP(A.token, { name: 'Article normal', sku: 'IA-OK', price: 10, quantity: 50, minStock: 5 });
  const pSrv = await mkP(A.token, { name: 'Prestation', sku: 'IA-SRV', price: 50, quantity: 0, isStockable: false });
  check('4 produits créés (rupture, bas, normal, service)', pOut.id && pLow.id && pOk.id && pSrv.id, [pOut, pLow, pOk, pSrv]);
  for (const status of ['pending', 'pending', 'delivered']) {
    r = await call('POST', '/orders', { token: A.token, body: { clientName: 'Client IA', productName: 'Article bas', quantity: 1, unitPrice: 10, status } });
    if (r.status !== 201) throw new Error(`commande : ${r.status} ${JSON.stringify(r.body)}`);
  }
  await invoice(A.id, 1, 'pending'); await invoice(A.id, 2, 'pending'); await invoice(A.id, 3, 'paid');
  await invoice(B.id, 1, 'pending');

  const msgs = (body) => body.map((a) => `${a.type}:${a.message}`);
  r = await call('GET', '/ia/alerts', { token: A.token });
  check('société A : 4 alertes, dans l’ordre, avec les bons nombres (service non compté, facture payée non comptée)',
    r.status === 200 && JSON.stringify(msgs(r.body)) === JSON.stringify(['warning:1 produit(s) en stock faible', 'danger:1 produit(s) en rupture', 'info:2 commande(s) en attente', 'warning:2 facture(s) impayées']), msgs(r.body || []));
  r = await call('GET', '/ia/alerts', { token: B.token });
  check('société B : seulement SA facture impayée (rien de A)', r.status === 200 && JSON.stringify(msgs(r.body)) === JSON.stringify(['warning:1 facture(s) impayées']), msgs(r.body || []));
  r = await call('GET', '/ia/alerts', { token: D.token });
  check('société sans donnée : aucune alerte', r.status === 200 && Array.isArray(r.body) && r.body.length === 0, r.body);
  r = await call('GET', '/ia/alerts', { token: accountant.token });
  check('comptable (pas de droit sur les commandes) : stock et factures, PAS les commandes',
    r.status === 200 && JSON.stringify(msgs(r.body)) === JSON.stringify(['warning:1 produit(s) en stock faible', 'danger:1 produit(s) en rupture', 'warning:2 facture(s) impayées']), msgs(r.body || []));
  r = await call('GET', '/ia/alerts', { token: keeper.token });
  check('magasinier : stock, commandes et factures', r.status === 200 && r.body.length === 4, msgs(r.body || []));
  r = await call('GET', '/ia/alerts', { token: viewer.token });
  check('lecteur : les 4 alertes', r.status === 200 && r.body.length === 4, msgs(r.body || []));
  await db.query(`UPDATE products SET quantity = 0 WHERE id = $1`, [pLow.id]);
  r = await call('GET', '/ia/alerts', { token: A.token });
  check('un produit à zéro passe de « faible » à « rupture » (2 ruptures, plus de stock faible)', JSON.stringify(msgs(r.body)) === JSON.stringify(['danger:2 produit(s) en rupture', 'info:2 commande(s) en attente', 'warning:2 facture(s) impayées']), msgs(r.body || []));

  // ═════════════ 4. Jeu de données chiffré ═════════════
  // A : ventes des 6 mois complets (1000 → 1500, +100 par mois), 2 ventes ce mois-ci (300 + 200), 2 ventes annulées (ignorées).
  const history = [1000, 1100, 1200, 1300, 1400, 1500];
  for (let i = 0; i < 6; i++) await sale(A.id, history[i], 'completed', midMonth(-6 + i));
  await sale(A.id, 777, 'cancelled', midMonth(-1)); await sale(A.id, 555, 'cancelled', midMonth(0));
  await sale(A.id, 300, 'paid', midMonth(0)); await sale(A.id, 200, 'pending', midMonth(0));
  await purchase(A.id, 100, 'received', midMonth(0)); await purchase(A.id, 300, 'received', midMonth(-1)); await purchase(A.id, 888, 'cancelled', midMonth(0));
  for (let i = 1; i <= 3; i++) await call('POST', '/clients', { token: A.token, body: { name: `Client du mois ${i}`, email: `ia-m${i}@client.tn`, phone: '22000000' } });
  for (let i = 1; i <= 2; i++) {
    const c = (await call('POST', '/clients', { token: A.token, body: { name: `Client du mois précédent ${i}`, email: `ia-p${i}@client.tn`, phone: '22000000' } })).body;
    await db.query(`UPDATE clients SET "createdAt" = $2 WHERE id = $1`, [c.id, midMonth(-1)]);
  }
  // B : une seule vente, ce mois-ci (aucun mois précédent).
  await sale(B.id, 400, 'completed', midMonth(0));
  // C : tendance en baisse avec un mois vide : M-4 = 600, M-3 = 0 (une vente annulée de 5000, ignorée), M-2 = 900, M-1 = 0.
  await sale(C.id, 600, 'completed', midMonth(-4)); await sale(C.id, 5000, 'cancelled', midMonth(-3)); await sale(C.id, 900, 'completed', midMonth(-2));
  // E : exactement deux mois complets.
  await sale(E.id, 800, 'completed', midMonth(-2)); await sale(E.id, 1000, 'completed', midMonth(-1));

  console.log('\n— Comparaison mensuelle —');
  r = await call('GET', '/ia/stats/compare', { token: A.token });
  check('mois en cours et mois précédent (clés AAAA-MM, UTC)', r.status === 200 && r.body.period.current === monthKey(shift(0)) && r.body.period.previous === monthKey(shift(-1)), r.body.period);
  check('ventes : 500 contre 1500 (annulées ignorées) = −66,7 %', r.body.salesGrowth === -66.7, r.body);
  check('nouveaux clients : 3 contre 2 = +50 %', r.body.clientGrowth === 50, r.body);
  check('marge brute simple : (500 − 100) contre (1500 − 300) = −66,7 % (achat annulé ignoré)', r.body.profitGrowth === -66.7, r.body);
  check('panier moyen : 250 contre 1500 = −83,3 %', r.body.avgOrderGrowth === -83.3, r.body);
  check('une note explique « null »', typeof r.body.note === 'string' && /null/.test(r.body.note), r.body.note);
  r = await call('GET', '/ia/stats/compare', { token: B.token });
  check('société B sans mois précédent : toutes les évolutions sont null (jamais un chiffre inventé)', r.status === 200 && r.body.salesGrowth === null && r.body.clientGrowth === null && r.body.profitGrowth === null && r.body.avgOrderGrowth === null, r.body);
  r = await call('GET', '/ia/stats/compare', { token: D.token });
  check('société sans donnée : null partout', r.status === 200 && r.body.salesGrowth === null && r.body.avgOrderGrowth === null, r.body);

  console.log('\n— Export des indicateurs —');
  r = await call('GET', '/ia/export/analytics', { token: A.token });
  check('A : 8 ventes pour 8 000 (annulées exclues), 2 achats pour 400, 5 clients, 4 produits',
    r.status === 200 && r.body.sales.count === 8 && r.body.sales.total === 8000 && r.body.purchases.count === 2 && r.body.purchases.total === 400 && r.body.clients === 5 && r.body.products === 4, r.body);
  check('date de génération présente et récente', Math.abs(Date.now() - Date.parse(r.body.generatedAt)) < 5 * 60 * 1000, r.body.generatedAt);
  r = await call('GET', '/ia/export/analytics', { token: B.token });
  check('B : seulement ses chiffres (1 vente de 400, rien d’autre)', r.body.sales.count === 1 && r.body.sales.total === 400 && r.body.purchases.count === 0 && r.body.clients === 0 && r.body.products === 0, r.body);

  console.log('\n— Estimation du mois prochain —');
  r = await call('GET', '/ia/predictions', { token: A.token });
  check('A : moyenne des 3 derniers mois complets (1300, 1400, 1500) = 1400', r.status === 200 && r.body.nextMonthSales === 1400 && r.body.basisMonths === 3 && /3 derniers mois/.test(r.body.method), r.body);
  check('A : évolution contre les 3 mois précédents (1100) = +27,3 %', r.body.growthRate === 27.3, r.body.growthRate);
  check('A : pas d’« indice de confiance » inventé', r.body.confidence === null, r.body.confidence);
  check('A : historique de 6 mois complets, du plus ancien au plus récent, mois en cours exclu',
    r.body.history.length === 6 && r.body.history[0].month === monthKey(shift(-6)) && r.body.history[5].month === monthKey(shift(-1)) && r.body.history.map((h) => h.total).join() === history.join(), r.body.history);
  r = await call('GET', '/ia/predictions', { token: C.token });
  check('C : le mois vide compte pour 0 et la vente annulée est ignorée → (0 + 900 + 0) / 3 = 300, évolution −50 %', r.body.nextMonthSales === 300 && r.body.growthRate === -50 && r.body.basisMonths === 3, r.body);
  r = await call('GET', '/ia/predictions', { token: E.token });
  check('E : 2 mois complets → moyenne 900, pas d’évolution (rien avant)', r.body.nextMonthSales === 900 && r.body.growthRate === null && r.body.basisMonths === 2, r.body);
  r = await call('GET', '/ia/predictions', { token: B.token });
  check('B : aucun mois complet → null, avec la raison', r.status === 200 && r.body.nextMonthSales === null && r.body.basisMonths === 0 && /au moins deux mois/.test(r.body.reason), r.body);
  r = await call('GET', '/ia/predictions', { token: D.token });
  check('société sans donnée → null, avec la raison', r.body.nextMonthSales === null && typeof r.body.reason === 'string', r.body);

  console.log('\n— Projection sur 6 mois —');
  r = await call('GET', '/ia/forecast', { token: A.token });
  check('A, normal : tendance linéaire de +100 par mois → 1600 … 2100', r.status === 200 && r.body.scenario === 'normal' && r.body.period === 'month' && r.body.forecast.join() === '1600,1700,1800,1900,2000,2100' && r.body.monthlyTrend === 100, r.body);
  check('A : méthode et historique indiqués (6 mois complets)', /6 mois complets/.test(r.body.method) && r.body.history.length === 6, [r.body.method, r.body.history.length]);
  r = await call('GET', '/ia/forecast?scenario=optimistic', { token: A.token });
  check('A, optimiste : pente × 1,5 → 1650 … 2400', r.body.forecast.join() === '1650,1800,1950,2100,2250,2400' && r.body.monthlyTrend === 150, r.body);
  r = await call('GET', '/ia/forecast?scenario=pessimistic&period=quarter', { token: A.token });
  check('A, prudent : pente × 0,5 → 1550 … 1800 ; la période demandée est reprise', r.body.forecast.join() === '1550,1600,1650,1700,1750,1800' && r.body.monthlyTrend === 50 && r.body.period === 'quarter', r.body);
  r = await call('GET', '/ia/forecast', { token: C.token });
  check('C, normal : tendance de −90 par mois, projection plafonnée à 0 (jamais négative) → 150, 60, 0, 0, 0, 0', r.body.forecast.join() === '150,60,0,0,0,0' && r.body.monthlyTrend === -90, r.body);
  r = await call('GET', '/ia/forecast?scenario=pessimistic', { token: C.token });
  check('C, prudent : une baisse s’accentue (−180 par mois) → 60, 0, 0, 0, 0, 0', r.body.forecast.join() === '60,0,0,0,0,0' && r.body.monthlyTrend === -180, r.body);
  r = await call('GET', '/ia/forecast?scenario=optimistic', { token: C.token });
  check('C, optimiste : une baisse s’atténue (−60 par mois) → 180, 120, 60, 0, 0, 0', r.body.forecast.join() === '180,120,60,0,0,0' && r.body.monthlyTrend === -60, r.body);
  r = await call('GET', '/ia/forecast', { token: E.token });
  check('E : 2 mois seulement → pas de projection, avec la raison (au moins trois mois)', r.status === 200 && r.body.forecast.length === 0 && r.body.method === null && /au moins trois mois/.test(r.body.reason) && r.body.history.length === 2, r.body);
  r = await call('GET', '/ia/forecast', { token: D.token });
  check('société sans donnée : projection vide, avec la raison', r.status === 200 && r.body.forecast.length === 0 && typeof r.body.reason === 'string', r.body);
  const badQ = [];
  for (const q of ['scenario=zzz', 'scenario=NORMAL', 'scenario[]=x', 'scenario[a]=1', `period=${'x'.repeat(40)}`, 'period[]=x']) {
    const x = await call('GET', `/ia/forecast?${q}`, { token: A.token });
    if (x.status !== 400) badQ.push(`${q} → ${x.status}`);
  }
  check('scénario inconnu, tableau, objet ou période trop longue : 400 (plus d’écho d’un texte libre)', badQ.length === 0, badQ);

  // ═════════════ 5. Droits ═════════════
  console.log('\n— Droits par rôle —');
  const need = [];
  for (const p of ['/ia/stats/compare', '/ia/export/analytics', '/ia/predictions', '/ia/forecast']) {
    const x = await call('GET', p, { token: keeper.token });
    if (x.status !== 403 || !/reports:view/.test(JSON.stringify(x.body))) need.push(`magasinier ${p} → ${x.status}`);
    for (const [who, tok] of [['comptable', accountant.token], ['lecteur', viewer.token]]) {
      const y = await call('GET', p, { token: tok });
      if (y.status !== 200) need.push(`${who} ${p} → ${y.status}`);
    }
  }
  check('les 4 routes de chiffres exigent « rapports : lire » (magasinier 403, comptable et lecteur 200)', need.length === 0, need);
  r = await call('POST', '/ia/chat/save', { token: keeper.token, body: { role: 'user', content: 'Le magasinier discute aussi' } });
  check('la conversation et les alertes restent ouvertes à tout membre connecté', r.status === 201, r);

  // ═════════════ 6. Isolation des chiffres ═════════════
  console.log('\n— Isolation entre sociétés —');
  const leak = [];
  for (const [who, tok] of [['B', B.token], ['D', D.token]]) {
    const cmp = (await call('GET', '/ia/stats/compare', { token: tok })).body;
    const exp = (await call('GET', '/ia/export/analytics', { token: tok })).body;
    const pre = (await call('GET', '/ia/predictions', { token: tok })).body;
    if (cmp.salesGrowth !== null) leak.push(`${who} compare ${cmp.salesGrowth}`);
    if (exp.sales.total === 8000 || exp.clients === 5 || exp.products === 4) leak.push(`${who} export ${JSON.stringify(exp)}`);
    if (pre.nextMonthSales === 1400) leak.push(`${who} predictions`);
  }
  check('les chiffres de A n’apparaissent ni chez B ni chez D', leak.length === 0, leak);

  await db.end();
  console.log(`\n${passes} ok, ${failures} échec(s)`);
  process.exit(failures ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(2); });
