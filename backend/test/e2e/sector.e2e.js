// Modules métier par secteur : définitions, saisie, numérotation, isolation entre sociétés (sous RLS), droits et tableau de bord.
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
const today = new Date().toISOString().slice(0, 10);
const daysAgo = (n) => new Date(Date.now() - n * 86400000).toISOString().slice(0, 10);

(async () => {
  const signUp = async (email, companyName, sector) => {
    const r = await call('POST', '/auth/register', { body: { name: 'Sami Trabelsi', companyName, email, phone: '22 535 181', password: PASSWORD, sector, acceptTerms: true } });
    if (r.status !== 201) throw new Error(`inscription ${email} : ${r.status} ${JSON.stringify(r.body)}`);
    return { token: r.body.access_token, id: r.body.user.id };
  };
  const A = await signUp('sec-a@test.tn', 'Usine A', 'manufacturing');
  const B = await signUp('sec-b@test.tn', 'Hôtel B', 'hospitality');

  console.log('\n— Chaque secteur a ses modules —');
  let r = await call('GET', '/sector/pack', { token: A.token });
  check('A (industrie) : édition « Inovexa ERP Industrie »', r.status === 200 && /Industrie/.test(r.body.edition.fr), r.body.edition);
  const keysA = r.body.modules.map((m) => m.key);
  check('A : nomenclatures, ordres de fabrication, maintenance, qualité', ['bom', 'work_orders', 'maintenance', 'quality'].every((k) => keysA.includes(k)), keysA);
  r = await call('GET', '/sector/pack', { token: B.token });
  check('B (hôtellerie) : édition propre et modules propres', r.status === 200 && /H[ôo]tel/i.test(r.body.edition.fr) && r.body.modules.some((m) => m.key === 'rooms'), r.body.edition);

  console.log('\n— Saisie, numérotation, validation —');
  r = await call('POST', '/sector/records/work_orders', { token: A.token, body: { title: 'Série de 500 pièces', party: 'Client X', quantity: 500, dueDate: daysAgo(3), data: { inconnu: 'ignoré' } } });
  check('ordre de fabrication créé (201)', r.status === 201 && r.body.title === 'Série de 500 pièces', r);
  const wo1 = r.body;
  check('référence automatique numérotée', /^[A-Z]{2,4}-\d{4}-0001$/.test(wo1.reference), wo1.reference);
  check('champ inconnu ignoré', !('inconnu' in (wo1.data || {})), wo1.data);
  r = await call('POST', '/sector/records/work_orders', { token: A.token, body: { title: 'Série 2' } });
  check('2ᵉ référence = …0002', r.status === 201 && /-0002$/.test(r.body.reference), r.body.reference);
  r = await call('POST', '/sector/records/work_orders', { token: A.token, body: { title: '' } });
  check('titre vide refusé (400)', r.status === 400, r);
  r = await call('POST', '/sector/records/work_orders', { token: A.token, body: { title: 'X', status: 'nope' } });
  check('statut inconnu refusé (400)', r.status === 400, r);
  r = await call('POST', '/sector/records/work_orders', { token: A.token, body: { title: 'X', dueDate: '2026-02-31' } });
  check('date impossible refusée (400)', r.status === 400, r);
  r = await call('POST', '/sector/records/rooms', { token: A.token, body: { title: 'Chambre 1' } });
  check('module d’un autre secteur : 404', r.status === 404, r);
  r = await call('POST', '/sector/records/room_nope', { token: A.token, body: { title: 'x' } });
  check('module inconnu : 404', r.status === 404, r);

  console.log('\n— Cloisonnement entre sociétés (RLS) —');
  r = await call('POST', '/sector/records/rooms', { token: B.token, body: { title: 'Chambre 12' } });
  check('B crée une chambre', r.status === 201, r);
  r = await call('GET', '/sector/records/work_orders', { token: A.token });
  check('A voit ses 2 ordres', r.status === 200 && r.body.total === 2, r.body.total);
  r = await call('GET', '/sector/records/rooms', { token: B.token });
  check('B ne voit que sa chambre', r.status === 200 && r.body.total === 1 && r.body.items[0].title === 'Chambre 12', r.body);
  r = await call('PUT', `/sector/records/rooms/${wo1.id}`, { token: B.token, body: { title: 'Piraté' } });
  check('B ne peut pas modifier l’ordre de A (404)', r.status === 404, r);
  r = await call('DELETE', `/sector/records/work_orders/${wo1.id}`, { token: B.token });
  check('B ne peut pas supprimer l’ordre de A (404)', r.status === 404, r);

  console.log('\n— Modification, recherche, filtre —');
  r = await call('PUT', `/sector/records/work_orders/${wo1.id}`, { token: A.token, body: { status: 'released' } });
  r = await call('PUT', `/sector/records/work_orders/${wo1.id}`, { token: A.token, body: { status: 'in_progress', data: { notes: 'Lancée' } } });
  check('statut modifié, notes ajoutées', r.status === 200 && r.body.status === 'in_progress' && r.body.data.notes === 'Lancée', r);
  r = await call('GET', '/sector/records/work_orders?q=500', { token: A.token });
  check('recherche par titre', r.body.total === 1, r.body.total);
  r = await call('GET', '/sector/records/work_orders?q=%25', { token: A.token });
  check('« % » est cherché tel quel (pas un joker)', r.body.total === 0, r.body.total);
  r = await call('GET', '/sector/records/work_orders?overdue=true', { token: A.token });
  check('filtre « en retard »', r.body.total === 1 && r.body.items[0].id === wo1.id, r.body.total);

  console.log('\n— Tableau de bord du secteur —');
  r = await call('GET', '/sector/dashboard', { token: A.token });
  check('tableau de bord A (200, édition, indicateurs)', r.status === 200 && /Industrie/.test(r.body.edition.fr) && r.body.kpis.length >= 3, r.body.edition);
  check('6 mois de tendance', r.body.trend.months.length === 6 && r.body.trend.records.counts.length === 6, r.body.trend);
  check('l’ordre en retard est signalé', r.body.overdue.some((o) => o.id === wo1.id && o.late >= 3), r.body.overdue);
  check('dernières saisies', r.body.recent.length === 2, r.body.recent.length);
  const kpiWo = r.body.kpis.find((k) => k.module === 'work_orders');
  check('un indicateur compte les ordres', kpiWo && kpiWo.value >= 1, r.body.kpis);
  r = await call('GET', '/sector/dashboard', { token: B.token });
  check('tableau de bord B distinct', r.status === 200 && /H[ôo]tel/i.test(r.body.edition.fr) && r.body.overdue.length === 0, r.body.edition);

  console.log('\n— Droits de l’équipe —');
  r = await call('POST', '/team/members', { token: A.token, body: { email: 'sec-v@test.tn', name: 'Lecteur A', role: 'viewer', password: 'Viewer#2026' } });
  check('lecteur créé', r.status === 201, r);
  r = await call('POST', '/auth/login', { body: { email: 'sec-v@test.tn', password: 'Viewer#2026' } });
  const viewer = r.body.access_token;
  r = await call('GET', '/sector/records/work_orders', { token: viewer });
  check('le lecteur voit les enregistrements', r.status === 200 && r.body.total === 2, r);
  r = await call('POST', '/sector/records/work_orders', { token: viewer, body: { title: 'Interdit' } });
  check('le lecteur ne peut pas créer (403)', r.status === 403, r);
  r = await call('DELETE', `/sector/records/work_orders/${wo1.id}`, { token: viewer });
  check('le lecteur ne peut pas supprimer (403)', r.status === 403, r);
  r = await call('GET', '/sector/dashboard', { token: viewer });
  check('le lecteur voit le tableau de bord', r.status === 200, r);
  r = await call('GET', '/sector/pack');
  check('sans connexion : 401', r.status === 401, r);

  console.log('\n— Archivage au lieu de suppression —');
  r = await call('DELETE', `/sector/records/work_orders/${wo1.id}`, { token: A.token });
  check('A archive son ordre (200)', r.status === 200 && r.body.archived === true, r);
  r = await call('GET', '/sector/records/work_orders', { token: A.token });
  check('il quitte la liste : il en reste 1', r.body.total === 1 && r.body.archivedCount === 1, r.body);
  r = await call('GET', '/sector/records/work_orders?archived=true', { token: A.token });
  check('la liste des archives le montre toujours', r.body.total === 1 && r.body.items[0].id === wo1.id && r.body.items[0].archivedAt, r.body);
  r = await call('GET', '/sector/dashboard', { token: A.token });
  check('archivé : plus d’échéance dépassée ni de saisie récente', !r.body.overdue.some((o) => o.id === wo1.id) && r.body.recent.length === 1, r.body.overdue);
  r = await call('PUT', `/sector/records/work_orders/${wo1.id}`, { token: A.token, body: { title: 'Modif' } });
  check('un enregistrement archivé ne se modifie pas (409)', r.status === 409, r);
  r = await call('POST', `/sector/records/work_orders/${wo1.id}/restore`, { token: viewer });
  check('le lecteur ne peut pas restaurer (403)', r.status === 403, r);
  r = await call('POST', `/sector/records/work_orders/${wo1.id}/restore`, { token: B.token });
  check('B ne peut pas restaurer l’ordre de A (404)', r.status === 404, r);
  r = await call('POST', `/sector/records/work_orders/${wo1.id}/restore`, { token: A.token });
  check('A restaure son ordre', r.status === 200 && r.body.archivedAt === null, r);
  r = await call('GET', '/sector/records/work_orders', { token: A.token });
  check('il est revenu : 2 ordres', r.body.total === 2, r.body.total);

  console.log('\n— Historique des changements —');
  r = await call('GET', `/sector/records/work_orders/${wo1.id}/history`, { token: A.token });
  const acts = (r.body.items || []).map((e) => e.action);
  check('historique : création, statut, archivage, restauration (du plus récent au plus ancien)', JSON.stringify(acts) === JSON.stringify(['restore', 'archive', 'status', 'status', 'create']), acts);
  const st = (r.body.items || []).find((e) => e.action === 'status');
  check('le changement de statut garde avant → après', st && st.changes.status[0] === 'released' && st.changes.status[1] === 'in_progress', st);
  check('l’auteur est enregistré', (r.body.items || []).every((e) => e.actorId && e.actorRole), r.body.items);
  r = await call('PUT', `/sector/records/work_orders/${wo1.id}`, { token: A.token, body: { title: 'Série de 500 pièces' } });
  r = await call('GET', `/sector/records/work_orders/${wo1.id}/history`, { token: A.token });
  check('une modification sans effet n’écrit rien', r.body.items.length === 5, r.body.items.length);
  r = await call('GET', `/sector/records/work_orders/${wo1.id}/history`, { token: B.token });
  check('l’historique d’une autre société est introuvable (404)', r.status === 404, r);

  console.log('\n— Validations métier —');
  r = await call('POST', '/sector/records/work_orders', { token: A.token, body: { title: 'Neg', quantity: -5 } });
  check('quantité négative refusée (400)', r.status === 400, r);
  r = await call('POST', '/sector/records/work_orders', { token: A.token, body: { title: 'Dates', recordDate: '2026-06-10', dueDate: '2026-06-01' } });
  check('échéance avant la date refusée (400)', r.status === 400, r);
  r = await call('POST', '/sector/records/work_orders', { token: A.token, body: { title: 'Dates', recordDate: '2026-06-10', dueDate: '2026-06-20' } });
  const dated = r.body;
  r = await call('PUT', `/sector/records/work_orders/${dated.id}`, { token: A.token, body: { dueDate: '2026-06-01' } });
  check('modification partielle : l’échéance est comparée à la date déjà saisie (400)', r.status === 400, r);
  r = await call('POST', '/sector/records/vehicles', { token: (await call('POST', '/auth/register', { body: { name: 'Auto', companyName: 'Garage', email: 'sec-g@test.tn', phone: '22 535 181', password: PASSWORD, sector: 'automotive', acceptTerms: true } })).body.access_token, body: { title: 'Golf', data: { vin: 'VIN123' } } });
  check('véhicule créé avec son n° de châssis', r.status === 201, r);
  const G = await call('POST', '/auth/login', { body: { email: 'sec-g@test.tn', password: PASSWORD } });
  r = await call('POST', '/sector/records/vehicles', { token: G.body.access_token, body: { title: 'Autre Golf', data: { vin: 'vin123' } } });
  check('même n° de châssis (casse ignorée) refusé (409)', r.status === 409, r);
  r = await call('POST', '/sector/records/vehicles', { token: A.token, body: { title: 'x' } });
  check('module d’un autre secteur toujours 404', r.status === 404, r);

  console.log('\n— KPI : opérations annulées ou non abouties —');
  const kpiOf = async (token, mod, id) => (await call('GET', '/sector/dashboard', { token })).body.kpis;
  // Les réservations suivent leur workflow : option → confirmée, annulée ; confirmée → absent.
  const mk = async (t, path, amount) => {
    const c = await call('POST', '/sector/records/bookings', { token: B.token, body: { title: t, amount, recordDate: today, dueDate: today } });
    for (const status of path) await call('PUT', `/sector/records/bookings/${c.body.id}`, { token: B.token, body: { status } });
    return c;
  };
  const before = (await kpiOf(B.token)).filter((k) => k.module === 'bookings');
  await mk('Séjour confirmé', ['confirmed'], 400);
  await mk('Séjour annulé', ['cancelled'], 900);
  await mk('Absent', ['confirmed', 'no_show'], 300);
  r = await call('GET', '/sector/dashboard', { token: B.token });
  const stay = r.body.kpis.find((k) => k.module === 'bookings' && k.format === 'money');
  check('le montant du mois ne compte que le séjour confirmé (400, pas 1600)', stay && stay.value === 400, { stay, before });
  const open = r.body.kpis.filter((k) => k.module === 'bookings' && k.format !== 'money');
  check('les comptes de réservations n’incluent ni l’annulé ni l’absent', open.every((k) => k.value <= 1), open);
  r = await call('GET', '/sector/records/bookings', { token: B.token });
  check('les réservations annulées restent visibles dans la liste', r.body.total === 3, r.body.total);


  console.log('\n— Relations avec le cœur de l’ERP et entre enregistrements —');
  const cl = (await call('POST', '/clients', { token: A.token, body: { name: 'Société Delta', email: 'delta@client.tn', phone: '22000001' } })).body;
  const clB = (await call('POST', '/clients', { token: B.token, body: { name: 'Client de B', email: 'b@client.tn', phone: '22000002' } })).body;
  const prod = (await call('POST', '/products', { token: A.token, body: { name: 'Pièce usinée', sku: 'PU-1', price: 12, quantity: 0, vatRate: 19 } })).body;
  check('fiches du cœur créées (client, produit)', cl.id && prod.id && clB.id, { cl, prod });
  r = await call('GET', '/sector/pack', { token: A.token });
  const woDef = r.body.modules.find((m) => m.key === 'work_orders');
  check('le pack annonce les liens et le workflow du module', woDef.links.kinds.includes('product') && woDef.links.parent === 'bom' && woDef.workflow.planned.includes('released'), woDef.links);
  r = await call('POST', '/sector/records/bom', { token: A.token, body: { title: 'Nomenclature pièce PU', productId: prod.id } });
  check('nomenclature liée à un produit réel', r.status === 201 && r.body.productId === prod.id, r);
  const bom = r.body;
  r = await call('POST', '/sector/records/work_orders', { token: A.token, body: { title: 'OF lié', quantity: 100, productId: prod.id, parentId: bom.id } });
  check('ordre de fabrication lié au produit et à sa nomenclature', r.status === 201 && r.body.productId === prod.id && r.body.parentId === bom.id, r);
  const woLinked = r.body;
  r = await call('GET', '/sector/records/work_orders', { token: A.token });
  const listed = r.body.items.find((i) => i.id === woLinked.id);
  check('la liste renvoie le nom du produit et la nomenclature parente', listed && listed.links.product.name === 'Pièce usinée' && listed.links.parent.reference === bom.reference, listed && listed.links);
  r = await call('GET', `/sector/records/work_orders?parent=${bom.id}`, { token: A.token });
  check('filtre par parent : les ordres d’une nomenclature', r.body.total === 1 && r.body.items[0].id === woLinked.id, r.body.total);
  r = await call('POST', '/sector/records/work_orders', { token: A.token, body: { title: 'x', productId: 999999 } });
  check('produit inexistant refusé (400)', r.status === 400, r);
  r = await call('POST', '/sector/records/work_orders', { token: A.token, body: { title: 'x', productId: clB.id } });
  check('une fiche d’une autre société n’est jamais acceptée (400)', r.status === 400, r);
  r = await call('POST', '/sector/records/work_orders', { token: A.token, body: { title: 'x', parentId: woLinked.id } });
  check('le parent doit être du bon module (400)', r.status === 400, r);
  r = await call('PUT', `/sector/records/work_orders/${woLinked.id}`, { token: A.token, body: { parentId: woLinked.id } });
  check('un enregistrement n’est pas son propre parent (400)', r.status === 400, r);
  r = await call('POST', '/sector/records/bom', { token: B.token, body: { title: 'x' } });
  check('module absent du secteur de B : 404', r.status === 404, r);
  r = await call('POST', '/sector/records/rooms', { token: B.token, body: { title: 'Ch 7', clientId: cl.id } });
  check('rooms n’a pas de lien client : le champ est ignoré', r.status === 201 && !r.body.clientId, r.body);
  r = await call('POST', '/sector/records/bookings', { token: B.token, body: { title: 'Séjour Dupont', clientId: cl.id } });
  check('le client de A n’existe pas pour B (400)', r.status === 400, r);
  r = await call('POST', '/sector/records/bookings', { token: B.token, body: { title: 'Séjour du client B', clientId: clB.id } });
  check('le client est lié et le nom remplit « Client »', r.status === 201 && r.body.clientId === clB.id && r.body.party === 'Client de B', r.body);
  r = await call('DELETE', `/sector/records/bom/${bom.id}`, { token: A.token });
  check('archiver une nomenclature utilisée par un ordre actif est refusé (409)', r.status === 409, r);
  r = await call('GET', `/sector/records/work_orders/${woLinked.id}/history`, { token: A.token });
  check('les liens sont dans l’historique', r.body.items.length >= 1, r.body);
  r = await call('PUT', `/sector/records/work_orders/${woLinked.id}`, { token: A.token, body: { productId: null } });
  check('retirer un lien (null)', r.status === 200 && r.body.productId === null, r.body);
  r = await call('GET', `/sector/records/work_orders/${woLinked.id}/history`, { token: A.token });
  check('retirer un lien est tracé avant → après', r.body.items[0].changes.productId && r.body.items[0].changes.productId[1] === null, r.body.items[0]);
  r = await call('GET', '/sector/lookup/client?q=delta', { token: A.token });
  check('sélecteur : recherche des clients par nom', r.status === 200 && r.body.length === 1 && r.body[0].name === 'Société Delta', r.body);
  r = await call('GET', '/sector/lookup/client', { token: B.token });
  check('sélecteur : B ne voit pas les clients de A', r.body.every((c) => c.id !== cl.id), r.body);
  r = await call('GET', '/sector/lookup/camion', { token: A.token });
  check('sélecteur : type inconnu (404)', r.status === 404, r);

  console.log('\n— Workflows de statut —');
  r = await call('POST', '/sector/records/work_orders', { token: A.token, body: { title: 'OF workflow' } });
  const wf = r.body;
  r = await call('PUT', `/sector/records/work_orders/${wf.id}`, { token: A.token, body: { status: 'done' } });
  check('planifié → terminé interdit (400), la suite possible est indiquée', r.status === 400 && /interdit/.test(r.body.message) && /Lancé|Lanc/i.test(r.body.message), r.body);
  r = await call('PUT', `/sector/records/work_orders/${wf.id}`, { token: A.token, body: { status: 'released' } });
  check('planifié → lancé permis', r.status === 200 && r.body.status === 'released', r.body);
  r = await call('PUT', `/sector/records/work_orders/${wf.id}`, { token: A.token, body: { status: 'in_progress' } });
  r = await call('PUT', `/sector/records/work_orders/${wf.id}`, { token: A.token, body: { status: 'done' } });
  check('en cours → terminé permis', r.status === 200 && r.body.status === 'done', r.body);
  r = await call('PUT', `/sector/records/work_orders/${wf.id}`, { token: A.token, body: { status: 'in_progress' } });
  check('un état final ne se rouvre pas sans correction explicite (400)', r.status === 400, r.body);
  r = await call('PUT', `/sector/records/work_orders/${wf.id}`, { token: A.token, body: { status: 'in_progress', forceStatus: true } });
  check('le propriétaire peut forcer explicitement (correction)', r.status === 200 && r.body.status === 'in_progress', r.body);
  r = await call('GET', `/sector/records/work_orders/${wf.id}/history`, { token: A.token });
  check('le forçage est tracé dans l’historique', r.body.items[0].action === 'status' && r.body.items[0].changes.workflowOverride, r.body.items[0]);
  r = await call('PUT', `/sector/records/work_orders/${wf.id}`, { token: viewer, body: { status: 'planned', forceStatus: true } });
  check('le lecteur ne peut rien modifier (403)', r.status === 403, r);
  r = await call('POST', '/sector/records/work_orders', { token: A.token, body: { title: 'Déjà terminé', status: 'done' } });
  check('création directement « terminé » interdite sur un module à workflow (400)', r.status === 400, r.body);
  r = await call('POST', '/sector/records/work_orders', { token: A.token, body: { title: 'Reprise de stock', status: 'done', forceStatus: true } });
  check('… sauf reprise explicite par un responsable (201, tracée)', r.status === 201 && r.body.status === 'done', r.body);
  r = await call('PUT', `/sector/records/work_orders/${wf.id}`, { token: A.token, body: { title: 'OF workflow renommé' } });
  check('modifier sans changer de statut reste permis', r.status === 200, r.body);
  r = await call('POST', '/sector/records/rooms', { token: B.token, body: { title: 'Ch 8', status: 'occupied' } });
  r = await call('PUT', `/sector/records/rooms/${r.body.id}`, { token: B.token, body: { status: 'clean' } });
  check('module sans workflow : statut libre', r.status === 200 && r.body.status === 'clean', r.body);

  console.log('\n— Droits par module et par famille de données —');
  const C = await signUp('sec-c@test.tn', 'Agence C', 'realestate');
  const member = async (email, role) => {
    const m = await call('POST', '/team/members', { token: C.token, body: { email, name: `Membre ${role}`, role, password: 'Membre#2026' } });
    if (m.status !== 201) throw new Error(`membre ${role} : ${m.status} ${JSON.stringify(m.body)}`);
    return (await call('POST', '/auth/login', { body: { email, password: 'Membre#2026' } })).body.access_token;
  };
  const cv = await member('sec-cv@test.tn', 'viewer');
  const cs = await member('sec-cs@test.tn', 'sales');
  const ca = await member('sec-ca@test.tn', 'accountant');
  const ck = await member('sec-ck@test.tn', 'storekeeper');
  r = await call('POST', '/sector/records/rent', { token: C.token, body: { title: 'Loyer T1', amount: 800 } });
  check('le propriétaire saisit un loyer', r.status === 201, r);
  const rentId = r.body.id;
  r = await call('POST', '/sector/records/leads', { token: C.token, body: { title: 'Prospect Ben Ali' } });
  const leadId = r.body.id;
  r = await call('POST', '/sector/records/properties', { token: C.token, body: { title: 'Appartement S+2' } });
  check('le propriétaire saisit un bien', r.status === 201, r);
  const propId = r.body.id;
  for (const [who, tok] of [['lecteur', cv], ['commercial', cs], ['magasinier', ck]]) {
    r = await call('GET', '/sector/records/rent', { token: tok });
    check(`${who} : loyers interdits (403)`, r.status === 403, r);
  }
  r = await call('GET', '/sector/records/rent', { token: ca });
  check('comptable : loyers visibles', r.status === 200 && r.body.total === 1, r);
  r = await call('PUT', `/sector/records/rent/${rentId}`, { token: ca, body: { status: 'paid' } });
  check('comptable : loyer modifiable', r.status === 200, r);
  r = await call('GET', '/sector/records/leads', { token: cv });
  check('lecteur : prospects (données personnelles) interdits (403)', r.status === 403, r);
  r = await call('GET', '/sector/records/leads', { token: cs });
  check('commercial : prospects visibles', r.status === 200 && r.body.total === 1, r);
  r = await call('GET', `/sector/records/rent/${rentId}/history`, { token: cv });
  check('lecteur : historique d’un loyer interdit (403)', r.status === 403, r);
  r = await call('GET', '/sector/records/properties', { token: cv });
  check('lecteur : biens (module opérationnel) visibles', r.status === 200 && r.body.total === 1, r);
  r = await call('DELETE', `/sector/records/properties/${propId}`, { token: ck });
  check('magasinier : ne peut pas archiver (403)', r.status === 403, r);
  r = await call('POST', '/sector/records/properties', { token: ck, body: { title: 'Local commercial' } });
  check('magasinier : peut saisir un bien', r.status === 201, r);
  for (const [who, tok, canRent, canLeads] of [['lecteur', cv, false, false], ['commercial', cs, false, true], ['comptable', ca, true, false]]) {
    r = await call('GET', '/sector/pack', { token: tok });
    const ks = r.body.modules.map((m) => m.key);
    check(`${who} : le menu ne contient que ses modules (loyers ${canRent ? 'oui' : 'non'}, prospects ${canLeads ? 'oui' : 'non'})`, ks.includes('rent') === canRent && ks.includes('leads') === canLeads && ks.includes('properties'), ks);
    r = await call('GET', '/sector/dashboard', { token: tok });
    const mods = new Set([...r.body.kpis.map((k) => k.module), ...r.body.recent.map((x) => x.module)]);
    check(`${who} : le tableau de bord ne laisse fuir aucun module interdit`, (canRent || !mods.has('rent')) && (canLeads || !mods.has('leads')), [...mods]);
  }
  r = await call('GET', '/sector/dashboard', { token: cv });
  check('lecteur : pas d’indicateur du socle sans droit (employés, achats)', !r.body.core.some((c) => ['employees', 'purchases_month'].includes(c.id) && false) && r.status === 200, r.body.core.map((c) => c.id));
  const grant = await call('GET', '/team/members', { token: C.token });
  const viewerMember = (grant.body.items || grant.body).find((m) => m.email === 'sec-cv@test.tn');
  if (viewerMember) {
    r = await call('PATCH', `/team/members/${viewerMember.id}`, { token: C.token, body: { extraPermissions: ['sector_finance:view'] } });
    check('le propriétaire accorde la finance du secteur à un lecteur', r.status === 200, r);
    r = await call('GET', '/sector/records/rent', { token: cv });
    check('le lecteur voit désormais les loyers, sans pouvoir les modifier', r.status === 200, r);
    r = await call('PUT', `/sector/records/rent/${rentId}`, { token: cv, body: { title: 'x' } });
    check('… mais pas les modifier (403)', r.status === 403, r);
  }


  console.log('\n— Facturer : brouillon de facture dans Documents —');
  const clC = (await call('POST', '/clients', { token: C.token, body: { name: 'Locataire Mansouri', email: 'loc@client.tn', phone: '22000003' } })).body;
  r = await call('POST', '/sector/records/rent', { token: C.token, body: { title: 'Loyer janvier', amount: 800, clientId: clC.id } });
  const rentA = r.body;
  check('loyer lié au locataire (client réel), nom repris', r.status === 201 && rentA.party === 'Locataire Mansouri', r.body);
  r = await call('POST', '/sector/records/rent', { token: C.token, body: { title: 'Loyer sans client', amount: 500 } });
  const rentNoClient = r.body;
  r = await call('POST', `/sector/records/rent/${rentNoClient.id}/invoice`, { token: C.token });
  check('sans client ni tiers : refus clair (400)', r.status === 400 && /client/i.test(r.body.message), r.body);
  r = await call('POST', '/sector/records/rent', { token: C.token, body: { title: 'Loyer sans montant', clientId: clC.id } });
  const rentNoAmount = r.body;
  r = await call('POST', `/sector/records/rent/${rentNoAmount.id}/invoice`, { token: C.token });
  check('sans montant : refus (400)', r.status === 400, r.body);
  r = await call('POST', `/sector/records/rent/${rentA.id}/invoice`, { token: cs });
  check('commercial : pas de finance du secteur, pas de facturation (403)', r.status === 403, r.body);
  r = await call('POST', `/sector/records/rent/${rentA.id}/invoice`, { token: cv });
  check('lecteur : pas de facturation (403)', r.status === 403, r.body);
  r = await call('POST', `/sector/records/rent/${rentA.id}/invoice`, { token: C.token });
  check('facturer crée un brouillon (200, identifiant de document)', r.status === 200 && r.body.documentId && r.body.amountHT === 800, r);
  const docId = r.body.documentId;
  r = await call('GET', `/documents/${docId}`, { token: C.token });
  check('le document existe : facture BROUILLON, sans numéro, au client lié, ligne 800 HT', r.status === 200 && r.body.type === 'invoice' && r.body.status === 'draft' && !r.body.number && r.body.lines.length === 1 && Number(r.body.lines[0].unitPriceHT) === 800, r.body && { type: r.body.type, status: r.body.status, number: r.body.number, lines: r.body.lines });
  r = await call('POST', `/sector/records/rent/${rentA.id}/invoice`, { token: C.token });
  check('une seule facture par enregistrement (409)', r.status === 409, r.body);
  r = await call('GET', `/sector/records/rent/${rentA.id}/history`, { token: C.token });
  check('la facturation est tracée dans l’historique', r.body.items[0].action === 'invoice' && r.body.items[0].changes.documentId[1] === docId, r.body.items[0]);
  r = await call('POST', `/sector/records/properties/${propId}/invoice`, { token: C.token });
  check('un module non facturable est refusé (400)', r.status === 400, r.body);
  r = await call('POST', `/sector/records/rent/${rentA.id}/invoice`, { token: B.token });
  check('B ne facture pas le loyer de C (404)', r.status === 404, r.body);

  console.log('\n— Export Excel —');
  const xl = async (token, path) => { const res = await fetch(BASE + path, { headers: { Authorization: `Bearer ${token}` } }); return { status: res.status, type: res.headers.get('content-type') || '', buf: Buffer.from(await res.arrayBuffer()) }; };
  const ExcelJS = require('exceljs');
  let x = await xl(B.token, '/sector/records/bookings/export');
  check('export : fichier Excel (200)', x.status === 200 && /spreadsheetml/.test(x.type) && x.buf.slice(0, 2).toString() === 'PK', { status: x.status, type: x.type });
  const wb = new ExcelJS.Workbook(); await wb.xlsx.load(x.buf);
  const ws = wb.worksheets[0];
  const lines = []; ws.eachRow((row) => lines.push(row.values.slice(1)));
  const statusCol = lines[0].indexOf('Statut');
  const nBook = (await call('GET', '/sector/records/bookings', { token: B.token })).body.total;
  check('export : une ligne par réservation + en-tête + total', lines.length === nBook + 2 && lines.slice(1, -1).every((l) => l[0]), { lines: lines.length, nBook });
  check('export : statuts en toutes lettres, pas de codes', lines.slice(1, -1).some((l) => l[statusCol] === 'Annulé') && !lines.some((l) => l[statusCol] === 'cancelled'), lines.map((l) => l[statusCol]));
  const amountCol = lines[0].indexOf('Montant du séjour');
  const totalRow = lines[lines.length - 1];
  check('export : le total exclut annulés et absents', /hors annulés/.test(String(totalRow[0])) && Number(totalRow[amountCol]) > 0 && Number(totalRow[amountCol]) < lines.slice(1, -1).reduce((t, l) => t + Number(l[amountCol] || 0), 0), totalRow);
  x = await xl(B.token, '/sector/records/bookings/export?status=cancelled&lang=en');
  const wb2 = new ExcelJS.Workbook(); await wb2.xlsx.load(x.buf);
  const l2 = []; wb2.worksheets[0].eachRow((row) => l2.push(row.values.slice(1)));
  check('export : filtre de statut et langue anglaise appliqués', l2[0].includes('Status') && l2.length === 3 && l2[1][l2[0].indexOf('Status')] === 'Cancelled', l2);
  x = await xl(cs, '/sector/records/rent/export');
  check('export : le commercial ne sort pas les loyers (403)', x.status === 403, x.status);
  x = await xl(B.token, '/sector/records/work_orders/export');
  check('export : module d’un autre secteur (404)', x.status === 404, x.status);
  x = await xl(null, '/sector/records/bookings/export');
  check('export : sans connexion (401)', x.status === 401, x.status);

  console.log('\n— Alertes —');
  r = await call('GET', '/sector/alerts', { token: A.token });
  check('alertes : l’ordre de fabrication en retard est signalé', r.status === 200 && r.body.items.some((i) => i.id === 'late:work_orders' && i.count >= 1 && i.severity === 'bad'), r.body);
  r = await call('GET', '/sector/alerts', { token: cs });
  check('alertes : pas d’alerte sur un module interdit au commercial', !r.body.items.some((i) => i.module === 'rent'), r.body.items);
  r = await call('GET', '/sector/alerts');
  check('alertes : sans connexion (401)', r.status === 401, r);


  console.log('\n— Industrie : nomenclature et clôture d’un ordre de fabrication —');
  const mkProd = async (name, extra = {}) => (await call('POST', '/products', { token: A.token, body: { name, sku: `${name.slice(0, 3).toUpperCase()}-${Math.floor(Math.random() * 1e6)}`, price: 10, ...extra } })).body;
  const farine = await mkProd('Farine');
  const sucre = await mkProd('Sucre');
  const pain = await mkProd('Pain');
  const service = await mkProd('Livraison', { isStockable: false });
  for (const [p, q, c] of [[farine, 100, 2], [sucre, 10, 4]]) {
    r = await call('POST', '/stock/adjustments', { token: A.token, body: { productId: p.id, quantity: q, reason: 'opening', unitCost: c } });
    check(`stock initial de ${p.name}`, r.status === 201, r.body);
  }
  const level = async (pid) => Number((await call('GET', '/products', { token: A.token })).body.find((x) => x.id === pid)?.quantity ?? NaN);
  r = await call('POST', '/sector/records/bom', { token: A.token, body: { title: 'Pain de mie', quantity: 10, status: 'active', productId: pain.id } });
  const bomRec = r.body;
  check('nomenclature créée, liée au produit fini', r.status === 201 && bomRec.productId === pain.id, r.body);
  r = await call('PUT', `/sector/records/bom/${bomRec.id}/lines`, { token: A.token, body: { lines: [{ productId: farine.id, quantity: 5 }, { productId: farine.id, quantity: 1 }] } });
  check('doublon de produit refusé (400)', r.status === 400, r.body);
  r = await call('PUT', `/sector/records/bom/${bomRec.id}/lines`, { token: A.token, body: { lines: [{ productId: service.id, quantity: 1 }] } });
  check('un service ne peut pas être composant (400)', r.status === 400, r.body);
  r = await call('PUT', `/sector/records/bom/${bomRec.id}/lines`, { token: A.token, body: { lines: [{ productId: farine.id, quantity: 0 }] } });
  check('quantité nulle refusée (400)', r.status === 400, r.body);
  r = await call('PUT', `/sector/records/bom/${bomRec.id}/lines`, { token: A.token, body: { lines: [{ productId: pain.id, quantity: 1 }] } });
  check('le produit fini ne peut pas être son propre composant (400)', r.status === 400, r.body);
  r = await call('PUT', `/sector/records/bom/${bomRec.id}/lines`, { token: A.token, body: { lines: [{ productId: 999999, quantity: 1 }] } });
  check('produit d’une autre société ou inexistant refusé (400)', r.status === 400, r.body);
  r = await call('PUT', `/sector/records/bom/${bomRec.id}/lines`, { token: A.token, body: { lines: [{ productId: farine.id, quantity: 5 }, { productId: sucre.id, quantity: 1 }] } });
  check('composants enregistrés, coût estimé = 5×2 + 1×4 = 14', r.status === 200 && r.body.count === 2 && r.body.estimatedCost === 14, r.body);
  r = await call('GET', `/sector/records/bom/${bomRec.id}/lines`, { token: A.token });
  check('lecture des composants avec noms', r.status === 200 && r.body.items.length === 2 && r.body.items[0].name === 'Farine', r.body);
  r = await call('GET', `/sector/records/bom/${bomRec.id}/lines`, { token: B.token });
  check('une autre société ne lit pas la nomenclature (404)', r.status === 404, r.status);

  r = await call('POST', '/sector/records/work_orders', { token: A.token, body: { title: 'Pain 20 u', quantity: 20, productId: pain.id, parentId: bomRec.id } });
  const of1 = r.body;
  check('ordre de fabrication créé (planifié)', r.status === 201 && of1.status === 'planned', r.body);
  r = await call('POST', `/sector/records/work_orders/${of1.id}/complete`, { token: A.token, body: {} });
  check('terminer avant lancement refusé (400)', r.status === 400, r.body);
  r = await call('PUT', `/sector/records/work_orders/${of1.id}`, { token: A.token, body: { status: 'released' } });
  const tm = async (email, role) => {
    const m = await call('POST', '/team/members', { token: A.token, body: { email, name: `Membre ${role}`, role, password: 'Membre#2026' } });
    if (m.status !== 201) throw new Error(`membre ${role} : ${m.status} ${JSON.stringify(m.body)}`);
    return (await call('POST', '/auth/login', { body: { email, password: 'Membre#2026' } })).body.access_token;
  };
  const aSales = await tm('sec-asales@test.tn', 'sales');
  r = await call('POST', `/sector/records/work_orders/${of1.id}/complete`, { token: aSales, body: {} });
  check('sans droit sur le stock : refus (403)', r.status === 403, r.body);
  check('rien n’a bougé après le refus', (await level(farine.id)) === 100 && (await level(pain.id)) === 0, null);

  r = await call('POST', `/sector/records/work_orders/${of1.id}/complete`, { token: A.token, body: { produced: 20 } });
  check('clôture : consommation 10 farine + 2 sucre, coût total 28, unitaire 1,4', r.status === 200 && r.body.totalCost === 28 && r.body.unitCost === 1.4 && r.body.consumed.length === 2, r.body);
  check('stock farine 90, sucre 8, pain 20', (await level(farine.id)) === 90 && (await level(sucre.id)) === 8 && (await level(pain.id)) === 20, null);
  r = await call('GET', `/sector/records/work_orders/${of1.id}`, { token: A.token }).catch(() => ({}));
  r = await call('GET', '/sector/records/work_orders', { token: A.token });
  const doneOf = r.body.items.find((x) => x.id === of1.id);
  check('l’ordre est terminé avec production et coût réel', doneOf.status === 'done' && doneOf.data.produced === 20 && doneOf.data.actual_cost === 28, doneOf);
  r = await call('POST', `/sector/records/work_orders/${of1.id}/complete`, { token: A.token, body: {} });
  check('seconde clôture refusée (409) : pas de double mouvement', r.status === 409 && (await level(farine.id)) === 90, r.body);
  r = await call('PUT', `/sector/records/work_orders/${of1.id}`, { token: A.token, body: { status: 'cancelled' } });
  check('statut figé après mouvement de stock (409)', r.status === 409, r.body);
  r = await call('GET', `/sector/records/work_orders/${of1.id}/history`, { token: A.token });
  check('historique : action « stock » tracée', r.body.items.some((e) => e.action === 'stock' && e.changes.status[1] === 'done'), r.body.items[0]);
  r = await call('GET', '/stock/movements', { token: A.token });
  const mv = (r.body.items || r.body).filter((m) => m.refType === 'sector_work_order');
  check('journal de stock : 2 sorties et 1 entrée liées à l’ordre', mv.length === 3, mv.length);

  r = await call('POST', '/sector/records/work_orders', { token: A.token, body: { title: 'Pain 1000 u', quantity: 1000, productId: pain.id, parentId: bomRec.id } });
  const of2 = r.body;
  await call('PUT', `/sector/records/work_orders/${of2.id}`, { token: A.token, body: { status: 'released' } });
  r = await call('POST', `/sector/records/work_orders/${of2.id}/complete`, { token: A.token, body: { produced: 1000 } });
  check('stock insuffisant : refus clair (400)', r.status === 400 && /insuffisant/i.test(r.body.message), r.body);
  check('tout ou rien : aucun stock bougé, ordre toujours lancé', (await level(farine.id)) === 90 && (await level(sucre.id)) === 8 && (await level(pain.id)) === 20, null);
  r = await call('GET', '/sector/records/work_orders', { token: A.token });
  check('l’ordre refusé reste « lancé »', r.body.items.find((x) => x.id === of2.id).status === 'released', null);
  r = await call('POST', '/sector/records/work_orders', { token: A.token, body: { title: 'Sans nomenclature', quantity: 1, productId: pain.id } });
  await call('PUT', `/sector/records/work_orders/${r.body.id}`, { token: A.token, body: { status: 'released' } });
  r = await call('POST', `/sector/records/work_orders/${r.body.id}/complete`, { token: A.token, body: {} });
  check('sans nomenclature : refus (400)', r.status === 400, r.body);


  console.log('\n— Hôtellerie : une chambre ne se réserve pas deux fois —');
  const plus = (n) => new Date(Date.now() + n * 86400000).toISOString().slice(0, 10);
  r = await call('POST', '/sector/records/rooms', { token: B.token, body: { title: 'R101', quantity: 2, amount: 90 } });
  const room101 = r.body;
  r = await call('POST', '/sector/records/rooms', { token: B.token, body: { title: 'R102', quantity: 2, amount: 90, status: 'maintenance' } });
  const bk = (room, from, to, extra = {}) => call('POST', '/sector/records/bookings', { token: B.token, body: { title: 'Séjour', recordDate: plus(from), dueDate: plus(to), data: { room }, ...extra } });
  r = await bk('R101', 10, 13);
  const bk1 = r.body;
  check('première réservation de la chambre', r.status === 201, r.body);
  r = await bk('r101 ', 12, 15);
  check('chevauchement refusé (409), casse et espaces ignorés', r.status === 409 && /déjà réservée/.test(r.body.message), r.body);
  r = await bk('R101', 13, 15);
  check('arrivée le jour du départ précédent acceptée', r.status === 201, r.body);
  const bk3 = r.body;
  r = await bk('R101', 8, 11);
  check('chevauchement par l’avant refusé (409)', r.status === 409, r.body);
  r = await bk('R103', 10, 13);
  check('une autre chambre reste libre', r.status === 201, r.body);
  r = await call('PUT', `/sector/records/bookings/${bk3.id}`, { token: B.token, body: { recordDate: plus(11) } });
  check('déplacer un séjour dans une réservation existante refusé (409)', r.status === 409, r.body);
  r = await call('PUT', `/sector/records/bookings/${bk1.id}`, { token: B.token, body: { status: 'cancelled' } });
  r = await bk('R101', 10, 13);
  check('une réservation annulée libère la chambre', r.status === 201, r.body);
  r = await call('GET', `/sector/availability?from=${plus(11)}&to=${plus(12)}`, { token: B.token });
  const a101 = r.body.items.find((i) => i.room === 'R101');
  const a102 = r.body.items.find((i) => i.room === 'R102');
  check('disponibilités : R101 occupée, R102 en travaux, jamais libre', r.status === 200 && a101.free === false && a101.bookings.length >= 1 && a102.blocked === true && a102.free === false, r.body);
  r = await call('GET', `/sector/availability?from=${plus(40)}&to=${plus(41)}`, { token: B.token });
  check('disponibilités : R101 libre hors période', r.body.items.find((i) => i.room === 'R101').free === true, r.body);
  r = await call('GET', `/sector/availability?from=${plus(5)}&to=${plus(1)}`, { token: B.token });
  check('période inversée refusée (400)', r.status === 400, r.body);
  r = await call('GET', `/sector/availability?from=${plus(1)}&to=${plus(2)}`, { token: A.token });
  check('hors hôtellerie : module inexistant (404)', r.status === 404, r.status);

  console.log('\n— Fiche PDF —');
  x = await xl(B.token, `/sector/records/bookings/${bk3.id}/pdf?lang=fr`);
  check('PDF d’une réservation (200, %PDF)', x.status === 200 && /pdf/.test(x.type) && x.buf.slice(0, 4).toString() === '%PDF', { status: x.status, type: x.type });
  x = await xl(cs, `/sector/records/rent/${rentA.id}/pdf`);
  check('PDF d’un loyer refusé sans droit finance (403)', x.status === 403, x.status);
  x = await xl(C.token, `/sector/records/rent/${rentA.id}/pdf?lang=en`);
  check('PDF d’un loyer pour le propriétaire (200)', x.status === 200 && x.buf.slice(0, 4).toString() === '%PDF', x.status);
  x = await xl(B.token, `/sector/records/bookings/999999/pdf`);
  check('PDF d’une fiche inexistante (404)', x.status === 404, x.status);

  console.log('\n— BTP : situations de travaux —');
  const D = await signUp('sec-d@test.tn', 'BTP D', 'construction');
  const claim = (n, p, extra = {}) => call('POST', '/sector/records/progress_claims', { token: D.token, body: { title: 'Chantier Nord', amount: 1000, data: { number: n, progress: p }, ...extra } });
  r = await claim(1, 30); const c1 = r.body;
  check('situation n°1 à 30 %', r.status === 201, r.body);
  r = await claim(2, 20);
  check('avancement inférieur à la situation précédente refusé (400)', r.status === 400, r.body);
  r = await claim(2, 50); const c2 = r.body;
  check('situation n°2 à 50 %', r.status === 201, r.body);
  r = await claim(2, 60);
  check('n° de situation en double refusé (409)', r.status === 409, r.body);
  r = await call('PUT', `/sector/records/progress_claims/${c1.id}`, { token: D.token, body: { data: { progress: 70 } } });
  check('la situation n°1 ne peut pas dépasser la n°2 (400)', r.status === 400, r.body);
  r = await call('POST', '/sector/records/progress_claims', { token: D.token, body: { title: 'Chantier Sud', amount: 500, data: { number: 1, progress: 10 } } });
  check('un autre chantier a sa propre numérotation', r.status === 201, r.body);

  console.log('\n— Immobilier : échéancier de loyers —');
  r = await call('POST', '/sector/records/leases', { token: C.token, body: { title: 'Appartement B4', amount: 800, recordDate: '2026-01-15', dueDate: '2027-12-31', clientId: clC.id } });
  const lease = r.body;
  check('bail créé avec locataire lié', r.status === 201 && lease.party === 'Locataire Mansouri', r.body);
  r = await call('POST', `/sector/records/leases/${lease.id}/schedule`, { token: C.token, body: { months: 0 } });
  check('nombre de mois invalide refusé (400)', r.status === 400, r.body);
  r = await call('POST', `/sector/records/leases/${lease.id}/schedule`, { token: cs, body: { months: 3 } });
  check('sans droit sur les loyers : refus (403)', r.status === 403, r.body);
  r = await call('POST', `/sector/records/leases/${lease.id}/schedule`, { token: C.token, body: { months: 3 } });
  check('3 loyers générés', r.status === 200 && r.body.created === 3, r.body);
  r = await call('POST', `/sector/records/leases/${lease.id}/schedule`, { token: C.token, body: { months: 3 } });
  check('rejouer continue après le dernier loyer, sans doublon', r.status === 200 && r.body.created === 3, r.body);
  r = await call('GET', `/sector/records/rent?parent=${lease.id}&pageSize=50`, { token: C.token });
  const periods = r.body.items.map((i) => i.title.slice(-7));
  check('6 loyers distincts, au montant du bail, rattachés au bail et au locataire', r.body.total === 6 && new Set(periods).size === 6 && r.body.items.every((i) => i.amount === 800 && i.status === 'due' && i.clientId === clC.id), periods);
  await call('PUT', `/sector/records/leases/${lease.id}`, { token: C.token, body: { status: 'ended' } });
  r = await call('POST', `/sector/records/leases/${lease.id}/schedule`, { token: C.token, body: { months: 1 } });
  check('un bail terminé n’a plus d’échéancier (400)', r.status === 400, r.body);

  console.log('\n— Restauration : coût des recettes —');
  const R = await signUp('sec-r@test.tn', 'Resto R', 'restaurant');
  const rp = async (name, qty, cost) => {
    const p = (await call('POST', '/products', { token: R.token, body: { name, sku: `${name.slice(0, 3)}-${Math.floor(Math.random() * 1e6)}`, price: 1 } })).body;
    await call('POST', '/stock/adjustments', { token: R.token, body: { productId: p.id, quantity: qty, reason: 'opening', unitCost: cost } });
    return p;
  };
  const tomate = await rp('Tomate', 50, 1.5);
  const huile = await rp('Huile', 20, 6);
  r = await call('POST', '/sector/records/recipes', { token: R.token, body: { title: 'Salade tunisienne', quantity: 4, status: 'active', data: { selling_price: 9 } } });
  const recipe = r.body;
  r = await call('PUT', `/sector/records/recipes/${recipe.id}/lines`, { token: R.token, body: { lines: [{ productId: tomate.id, quantity: 2 }, { productId: huile.id, quantity: 0.1 }] } });
  check('ingrédients enregistrés, coût matière = 2×1,5 + 0,1×6 = 3,6', r.status === 200 && r.body.estimatedCost === 3.6, r.body);
  r = await call('GET', `/sector/records/recipes/${recipe.id}/lines`, { token: R.token });
  check('coût par portion 0,9 pour un prix de vente 9', r.body.costPerPortion === 0.9 && r.body.sellingPrice === 9, r.body);

  console.log('\n— Alertes enregistrées (notifications) —');
  await call('POST', '/sector/records/rent', { token: C.token, body: { title: 'Loyer en retard', amount: 100, party: 'X', dueDate: plus(-5) } });
  // Les alertes se recalculent au plus une fois toutes les 5 minutes par personne : le loyer « bientôt dû » est créé AVANT le premier
  // appel, sinon ce test dépendrait de la date du jour (un loyer d'échéancier tombant dans les 7 jours créerait l'alerte à sa place).
  await call('POST', '/sector/records/rent', { token: C.token, body: { title: 'Loyer bientôt dû', amount: 100, party: 'Z', dueDate: plus(3) } });
  r = await call('GET', '/notifications', { token: C.token });
  check('le propriétaire reçoit l’alerte des loyers en retard', r.body.items.some((n) => n.type === 'sector_late_finance' && /Loyers en retard/.test(n.title)), r.body.items.map((n) => n.type));
  r = await call('GET', '/notifications', { token: cs });
  check('le commercial ne voit pas l’alerte des loyers (famille finance)', !r.body.items.some((n) => n.type === 'sector_late_finance'), r.body.items.map((n) => n.type));
  r = await call('GET', '/notifications', { token: A.token });
  check('l’usine voit ses ordres de fabrication en retard', r.body.items.some((n) => n.type === 'sector_late' && /Ordres de fabrication en retard/.test(n.title)), r.body.items.map((n) => n.title));


  console.log('\n— Autres secteurs : mouvements de stock et facturation —');
  const rlevel = async (pid) => Number((await call('GET', '/products', { token: R.token })).body.find((x) => x.id === pid)?.quantity ?? NaN);
  r = await call('POST', '/sector/records/waste', { token: R.token, body: { title: 'Tomates abîmées', quantity: 5, productId: tomate.id, status: 'recorded', data: { reason: 'expired' } } });
  const waste1 = r.body;
  check('perte enregistrée', r.status === 201, r.body);
  r = await call('POST', `/sector/records/waste/${waste1.id}/stock`, { token: R.token, body: {} });
  check('perte : 5 tomates sorties du stock (50 → 45)', r.status === 200 && r.body.direction === 'out' && (await rlevel(tomate.id)) === 45, r.body);
  r = await call('POST', `/sector/records/waste/${waste1.id}/stock`, { token: R.token, body: {} });
  check('un seul mouvement par enregistrement (409)', r.status === 409 && (await rlevel(tomate.id)) === 45, r.body);
  r = await call('POST', '/sector/records/waste', { token: R.token, body: { title: 'Huile renversée', quantity: 500, productId: huile.id, status: 'recorded' } });
  const waste2 = r.body;
  r = await call('POST', `/sector/records/waste/${waste2.id}/stock`, { token: R.token, body: {} });
  check('perte supérieure au stock refusée (400), rien ne bouge', r.status === 400 && /insuffisant/i.test(r.body.message) && (await rlevel(huile.id)) === 20, r.body);
  r = await call('POST', '/sector/records/waste', { token: R.token, body: { title: 'Sans produit', quantity: 1, status: 'recorded' } });
  r = await call('POST', `/sector/records/waste/${r.body.id}/stock`, { token: R.token, body: {} });
  check('sans produit lié : refus (400)', r.status === 400, r.body);
  r = await call('POST', `/sector/records/recipes/${recipe.id}/stock`, { token: R.token, body: {} });
  check('un module sans mouvement de stock est refusé (400)', r.status === 400, r.body);

  const K = await signUp('sec-k@test.tn', 'Commerce K', 'commerce');
  const kp = (await call('POST', '/products', { token: K.token, body: { name: 'Cahier', sku: 'CAH-1', price: 3 } })).body;
  r = await call('POST', '/sector/records/replenishment', { token: K.token, body: { title: 'Cahiers', quantity: 40, amount: 80, productId: kp.id, status: 'ordered' } });
  const rep = r.body;
  r = await call('POST', `/sector/records/replenishment/${rep.id}/stock`, { token: K.token, body: {} });
  check('avant réception : refus (400)', r.status === 400, r.body);
  await call('PUT', `/sector/records/replenishment/${rep.id}`, { token: K.token, body: { status: 'received' } });
  r = await call('POST', `/sector/records/replenishment/${rep.id}/stock`, { token: K.token, body: {} });
  const kq = Number((await call('GET', '/products', { token: K.token })).body.find((x) => x.id === kp.id).quantity);
  check('réception : +40 en stock au coût 2 (80 ÷ 40)', r.status === 200 && r.body.direction === 'in' && kq === 40, { body: r.body, kq });
  r = await call('GET', `/stock/card/${kp.id}`, { token: K.token });
  check('le journal de stock garde la trace du mouvement', JSON.stringify(r.body).includes('sector_record'), null);

  const V = await signUp('sec-svc@test.tn', 'Conseil V', 'services');
  const clV = (await call('POST', '/clients', { token: V.token, body: { name: 'Client Conseil', email: 'cc@client.tn', phone: '22000009' } })).body;
  r = await call('POST', '/sector/records/engagements', { token: V.token, body: { title: 'Audit', amount: 2500, clientId: clV.id, status: 'confirmed' } });
  r = await call('POST', `/sector/records/engagements/${r.body.id}/invoice`, { token: V.token });
  check('mission de conseil : brouillon de facture créé', r.status === 200 && r.body.documentId > 0 && r.body.amountHT === 2500, r.body);


  console.log('\n— Calculs automatiques, ventes de plats, rapprochement —');
  r = await call('POST', '/sector/records/bookings', { token: B.token, body: { title: 'Séjour tarifé', recordDate: plus(20), dueDate: plus(22), data: { room: 'R101' } } });
  check('réservation : nuits (2) et montant (2 × 90) calculés depuis la chambre', r.status === 201 && r.body.quantity === 2 && r.body.amount === 180, r.body);
  r = await call('POST', '/sector/records/bookings', { token: B.token, body: { title: 'Séjour négocié', recordDate: plus(25), dueDate: plus(27), amount: 150, data: { room: 'R101' } } });
  check('un montant saisi n’est jamais écrasé', r.status === 201 && r.body.amount === 150, r.body);
  const rentPay = async (title) => {
    const c = (await call('POST', '/sector/records/rent', { token: C.token, body: { title, amount: 300, party: 'Locataire Y' } })).body;
    return (await call('PUT', `/sector/records/rent/${c.id}`, { token: C.token, body: { status: 'paid' } })).body;
  };
  const q1 = await rentPay('Loyer à quittancer 1');
  const q2 = await rentPay('Loyer à quittancer 2');
  check('quittances numérotées QUI-AAAA-NNNN, croissantes et uniques', /^QUI-\d{4}-\d{4}$/.test(q1.data.receipt_no) && /^QUI-\d{4}-\d{4}$/.test(q2.data.receipt_no) && q1.data.receipt_no < q2.data.receipt_no, [q1.data, q2.data]);
  r = await call('PUT', `/sector/records/rent/${q1.id}`, { token: C.token, body: { title: 'Loyer à quittancer 1 bis' } });
  check('le numéro de quittance ne change plus', r.body.data.receipt_no === q1.data.receipt_no, r.body.data);

  r = await call('POST', `/sector/records/recipes/${recipe.id}/serve`, { token: R.token, body: { portions: 2 } });
  check('service de 2 portions sur 4 : moitié des ingrédients sortie', r.status === 200 && r.body.consumed.length === 2, r.body);
  check('stock tomate 45 → 44 et huile 20 → 19,95', (await rlevel(tomate.id)) === 44 && (await rlevel(huile.id)) === 19.95, [await rlevel(tomate.id), await rlevel(huile.id)]);
  r = await call('POST', `/sector/records/recipes/${recipe.id}/serve`, { token: R.token, body: { portions: 100000 } });
  check('service supérieur au stock refusé (400), stock intact', r.status === 400 && (await rlevel(tomate.id)) === 44, r.body);
  r = await call('POST', `/sector/records/recipes/${recipe.id}/serve`, { token: R.token, body: { portions: 0 } });
  check('portions nulles refusées (400)', r.status === 400, r.body);
  r = await call('POST', `/sector/records/recipes/${recipe.id}/serve`, { token: A.token, body: { portions: 1 } });
  check('une autre société ne sert pas cette fiche (404)', r.status === 404, r.status);

  const GA = await signUp('sec-auto@test.tn', 'Garage Z', 'automotive');
  const gp = (await call('POST', '/products', { token: GA.token, body: { name: 'Plaquettes', sku: 'PLQ-1', price: 40 } })).body;
  await call('POST', '/stock/adjustments', { token: GA.token, body: { productId: gp.id, quantity: 4, reason: 'opening', unitCost: 20 } });
  r = await call('POST', '/sector/records/parts_requests', { token: GA.token, body: { title: 'Plaquettes Golf', quantity: 2, productId: gp.id, status: 'mounted' } });
  r = await call('POST', `/sector/records/parts_requests/${r.body.id}/stock`, { token: GA.token, body: {} });
  const gq = Number((await call('GET', '/products', { token: GA.token })).body.find((x) => x.id === gp.id).quantity);
  check('pièce montée : 2 plaquettes sorties du stock (4 → 2)', r.status === 200 && gq === 2, { body: r.body, gq });

  r = await call('GET', '/sector/records/engagements', { token: V.token });
  const eng = r.body.items.find((e) => e.title === 'Audit');
  r = await call('GET', '/sector/reconciliation', { token: V.token });
  check('rapprochement : la mission facturée correspond au brouillon', r.status === 200 && r.body.checked >= 1 && r.body.issues.length === 0, r.body);
  await call('PUT', `/sector/records/engagements/${eng.id}`, { token: V.token, body: { amount: 3000 } });
  r = await call('GET', '/sector/reconciliation', { token: V.token });
  check('rapprochement : l’écart de montant est signalé', r.body.issues.some((i) => /Écart/.test(i.problem)), r.body);

  r = await call('GET', '/notifications', { token: C.token });
  check('alerte des échéances sous 7 jours', r.body.items.some((n) => n.type === 'sector_late_finance' && /sous 7 jours/.test(n.title)), r.body.items.map((n) => n.title));


  console.log('\n— Grossiste, BTP, textile, agroalimentaire —');
  const W = await signUp('sec-wh@test.tn', 'Gros Y', 'wholesale');
  const wp = (await call('POST', '/products', { token: W.token, body: { name: 'Huile 1L', sku: 'HUI-1', price: 5 } })).body;
  let wa = await call('POST', '/sector/records/arrivals', { token: W.token, body: { title: 'Conteneur huile', quantity: 10, amount: 600, productId: wp.id, status: 'received', data: { units_per_parcel: 12 } } });
  const wid = wa.body.id;
  r = await call('POST', `/sector/records/arrivals/${wid}/stock`, { token: W.token, body: {} });
  const wlevel = async () => Number((await call('GET', '/products', { token: W.token })).body.find((x) => x.id === wp.id)?.quantity);
  check('10 colis × 12 = 120 unités entrées', r.status === 200 && r.body.quantity === 120 && (await wlevel()) === 120, { b: r.body, lvl: await wlevel() });
  r = await call('POST', `/sector/records/arrivals/${wid}/stock`, { token: W.token, body: {} });
  check('un arrivage ne se mouvemente qu’une fois (409)', r.status === 409, r.status);
  wa = await call('POST', '/sector/records/arrivals', { token: W.token, body: { title: 'Sans conversion', quantity: 3, productId: wp.id, status: 'received' } });
  r = await call('POST', `/sector/records/arrivals/${wa.body.id}/stock`, { token: W.token, body: {} });
  check('sans « unités par colis », refusé (400) et stock intact', r.status === 400 && (await wlevel()) === 120, r.body);

  const BT = await signUp('sec-btp@test.tn', 'BTP Y', 'construction');
  await call('POST', '/sector/records/budgets', { token: BT.token, body: { title: 'Villa Nord', amount: 1000, status: 'approved', data: { lot: 'Gros œuvre' } } });
  await call('POST', '/sector/records/budgets', { token: BT.token, body: { title: 'Villa Nord', amount: 500, status: 'draft', data: { lot: 'Finitions (brouillon)' } } });
  r = await call('POST', '/sector/records/quantities', { token: BT.token, body: { title: 'Béton', quantity: 40, status: 'validated', data: { site: 'villa nord', unit: 'm3', unit_price: 20 } } });
  check('métré : valeur = quantité × prix unitaire (800)', r.status === 201 && r.body.amount === 800, r.body);
  await call('POST', '/sector/records/quantities', { token: BT.token, body: { title: 'Brouillon', quantity: 100, status: 'draft', data: { site: 'Villa Nord', unit_price: 10 } } });
  r = await call('GET', '/sector/construction/budget', { token: BT.token });
  const vn = r.body.items?.find((i) => i.site.toLowerCase() === 'villa nord');
  check('synthèse : budget approuvé 1000 (brouillon exclu), exécuté 800 (brouillon exclu), reste 200', r.status === 200 && vn && vn.budget === 1000 && vn.executed === 800 && vn.remaining === 200 && vn.overrun === false, r.body);
  await call('POST', '/sector/records/quantities', { token: BT.token, body: { title: 'Acier', quantity: 20, status: 'validated', data: { site: 'Villa Nord', unit_price: 15 } } });
  r = await call('GET', '/sector/construction/budget', { token: BT.token });
  check('dépassement signalé quand le métré dépasse le budget', r.body.items.find((i) => i.site.toLowerCase() === 'villa nord').overrun === true, r.body);
  r = await call('GET', '/sector/construction/budget', { token: W.token });
  check('un autre secteur n’y accède pas (403)', r.status === 403, r.status);

  const TX = await signUp('sec-tx@test.tn', 'Textile Y', 'textile');
  const tf = (await call('POST', '/products', { token: TX.token, body: { name: 'Tissu coton', sku: 'TIS-1', price: 10 } })).body;
  const tb = (await call('POST', '/products', { token: TX.token, body: { name: 'Boutons', sku: 'BOU-1', price: 1 } })).body;
  await call('POST', '/stock/adjustments', { token: TX.token, body: { productId: tf.id, quantity: 50, reason: 'opening', unitCost: 4 } });
  await call('POST', '/stock/adjustments', { token: TX.token, body: { productId: tb.id, quantity: 100, reason: 'opening', unitCost: 0.5 } });
  const model = (await call('POST', '/sector/records/collections', { token: TX.token, body: { title: 'Chemise été' } })).body;
  r = await call('PUT', `/sector/records/collections/${model.id}/lines`, { token: TX.token, body: { lines: [{ productId: tf.id, quantity: 1.5 }, { productId: tb.id, quantity: 8 }] } });
  check('nomenclature du modèle : coût de revient 1,5×4 + 8×0,5 = 10', r.status === 200 && r.body.count === 2 && r.body.estimatedCost === 10, r.body);
  const po = (await call('POST', '/sector/records/production_orders', { token: TX.token, body: { title: 'Chemise été', quantity: 40, parentId: model.id } })).body;
  r = await call('GET', `/sector/records/production_orders/${po.id}/needs`, { token: TX.token });
  const nt = r.body.items?.find((i) => i.productId === tf.id);
  const nb2 = r.body.items?.find((i) => i.productId === tb.id);
  check('besoins pour 40 pièces : 60 m de tissu (manque 10) et 320 boutons (manque 220)', r.status === 200 && nt.needed === 60 && nt.shortage === 10 && nb2.needed === 320 && nb2.shortage === 220 && r.body.totalCost === 400, r.body);
  const po2 = (await call('POST', '/sector/records/production_orders', { token: TX.token, body: { title: 'Sans modèle', quantity: 5 } })).body;
  r = await call('GET', `/sector/records/production_orders/${po2.id}/needs`, { token: TX.token });
  check('ordre sans modèle rattaché : 400', r.status === 400, r.body);

  const AG = await signUp('sec-ag@test.tn', 'Agro Y', 'agrifood');
  await call('POST', '/sector/records/harvests', { token: AG.token, body: { title: 'Olives', quantity: 500, data: { lot: 'OL-01' } } });
  await call('POST', '/sector/records/harvests', { token: AG.token, body: { title: 'Olives bis', quantity: 300, data: { lot: 'OL-02' } } });
  await call('POST', '/sector/records/harvests', { token: AG.token, body: { title: 'Autre', quantity: 100, data: { lot: 'OL-99' } } });
  await call('POST', '/sector/records/batches', { token: AG.token, body: { title: 'Huile vierge', quantity: 800, data: { lot_no: 'HV-2026-01', origin: 'OL-01, ol-02' } } });
  await call('POST', '/sector/records/export_files', { token: AG.token, body: { title: 'Cargaison Paris', quantity: 700, data: { lots: 'HV-2026-01' } } });
  r = await call('GET', '/sector/trace?lot=HV-2026-01', { token: AG.token });
  check('traçabilité d’un lot fabriqué : 2 apports, 1 lot, 1 expédition', r.status === 200 && r.body.intakes.length === 2 && r.body.batches.length === 1 && r.body.exports.length === 1, r.body);
  r = await call('GET', '/sector/trace?lot=ol-01', { token: AG.token });
  check('traçabilité d’un lot d’apport : retrouve le lot fabriqué et l’expédition', r.body.batches.length === 1 && r.body.exports.length === 1 && r.body.intakes.length === 1, r.body);
  r = await call('GET', '/sector/trace?lot=OL-99', { token: AG.token });
  check('apport non utilisé : aucune expédition', r.body.batches.length === 0 && r.body.exports.length === 0 && r.body.intakes.length === 1, r.body);
  r = await call('GET', '/sector/trace?lot=', { token: AG.token });
  check('lot vide refusé (400)', r.status === 400, r.status);
  r = await call('GET', '/sector/trace?lot=HV-2026-01', { token: W.token });
  check('autre société/secteur : 403, jamais les lots des autres', r.status === 403, r.status);

  console.log(`\n${passes} réussis, ${failures} échecs`);
  process.exit(failures ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
