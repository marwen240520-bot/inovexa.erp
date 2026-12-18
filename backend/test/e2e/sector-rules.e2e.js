// Phase 4 — modules de secteur montés au niveau 2 (workflow) et au niveau 3 (règle métier exécutée par le serveur).
// Chaque module relevé est exercé PAR L'API, sous RLS : valeurs calculées par le serveur, refus avec message, étapes sautées refusées,
// parcours légal accepté, et protection des enregistrements anciens (devenus incohérents avant la règle) qui restent modifiables.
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
const near = (a, b, eps = 0.0006) => Math.abs(Number(a) - Number(b)) <= eps;

(async () => {
  const db = new Client({ connectionString: process.env.SUPER_DATABASE_URL || process.env.DATABASE_URL });
  await db.connect();
  const signUp = async (sector) => {
    const r = await call('POST', '/auth/register', { body: { name: 'Sami Trabelsi', companyName: `Société ${sector}`, email: `rules-${sector}@test.tn`, phone: '22 535 181', password: PASSWORD, sector, acceptTerms: true } });
    if (r.status !== 201) throw new Error(`inscription ${sector} : ${r.status} ${JSON.stringify(r.body)}`);
    const token = r.body.access_token;
    return {
      id: r.body.user.id,
      create: (mod, body) => call('POST', `/sector/records/${mod}`, { token, body }),
      put: (mod, id, body) => call('PUT', `/sector/records/${mod}/${id}`, { token, body }),
    };
  };
  /** Parcours de statuts : chaque saut interdit est refusé (400, « interdit »), chaque étape légale est acceptée. */
  const walk = async (S, mod, label, start, illegal, legal, extra = {}) => {
    const r = await S.create(mod, { title: `${label} — parcours`, ...extra });
    check(`${mod} : un nouvel enregistrement démarre à « ${start} »`, r.status === 201 && r.body.status === start, r);
    if (illegal.length) {
      const direct = await S.create(mod, { title: `${label} — départ forcé`, status: illegal[0][1], ...extra });
      check(`${mod} : créer directement à « ${illegal[0][1]} » est refusé (400)`, direct.status === 400, direct);
    }
    for (const [, to] of illegal) {
      const x = await S.put(mod, r.body.id, { status: to });
      check(`${mod} : « ${start} » → « ${to} » refusé (400, interdit)`, x.status === 400 && /interdit/.test(JSON.stringify(x.body)), x);
    }
    let last = r;
    for (const to of legal) {
      last = await S.put(mod, r.body.id, { status: to });
      check(`${mod} : → « ${to} » accepté`, last.status === 200 && last.body.status === to, last);
    }
    return r.body;
  };

  const sectors = ['commerce', 'wholesale', 'healthcare', 'energy', 'beauty', 'textile', 'education', 'nonprofit', 'ecommerce', 'construction', 'automotive', 'manufacturing', 'restaurant', 'services', 'logistics', 'other'];
  const S = {};
  for (const s of sectors) S[s] = await signUp(s);

  // ═════════════════════════ NIVEAU 3 : règles de calcul et de refus ═════════════════════════
  console.log('\n— Commerce : écart de caisse, promotions —');
  let r = await S.commerce.create('cash_audit', { title: 'Caisse 1', amount: 999, data: { expected: 500, counted: 470.5 } });
  check('écart = compté − attendu : −29,5 (le 999 saisi est ignoré)', r.status === 201 && near(r.body.amount, -29.5), r.body);
  const audit = r.body;
  r = await S.commerce.put('cash_audit', audit.id, { status: 'justified' });
  check('justifier un écart sans explication : refusé (400)', r.status === 400 && /explication/.test(JSON.stringify(r.body)), r);
  r = await S.commerce.put('cash_audit', audit.id, { status: 'justified', data: { explanation: 'monnaie rendue en trop' } });
  check('avec l’explication : accepté', r.status === 200 && r.body.status === 'justified' && near(r.body.amount, -29.5), r);
  r = await S.commerce.create('cash_audit', { title: 'Caisse 2', data: { expected: 100, counted: 100 } });
  r = await S.commerce.put('cash_audit', r.body.id, { status: 'justified' });
  check('un écart nul se « justifie » sans explication', r.status === 200, r);
  r = await S.commerce.create('promotions', { title: 'Soldes', data: { kind: 'percent', value: 150 } });
  check('remise de 150 % refusée (400)', r.status === 400 && /100 %/.test(JSON.stringify(r.body)), r);
  r = await S.commerce.create('promotions', { title: 'Ramadan', data: { kind: 'percent', value: 0 } });
  check('promotion planifiée sans valeur : acceptée', r.status === 201, r);
  const promo = r.body;
  r = await S.commerce.put('promotions', promo.id, { status: 'active' });
  check('l’activer sans valeur positive : refusé (400)', r.status === 400 && /positive/.test(JSON.stringify(r.body)), r);
  r = await S.commerce.put('promotions', promo.id, { status: 'active', data: { value: 20 } });
  check('avec 20 % : accepté', r.status === 200 && r.body.status === 'active', r);

  console.log('\n— Négoce de gros : remises de fin d’année, limites de crédit, tournées —');
  r = await S.wholesale.create('rebates', { title: 'Remise Client A', data: { turnover: 12500, rate: 2.5 } });
  check('remise = 12 500 × 2,5 % = 312,50 (calculée par le serveur)', r.status === 201 && near(r.body.amount, 312.5) && r.body.status === 'to_compute', r.body);
  const rb = r.body;
  r = await S.wholesale.put('rebates', rb.id, { status: 'paid' });
  check('payer sans approuver : refusé (workflow)', r.status === 400 && /interdit/.test(JSON.stringify(r.body)), r);
  r = await S.wholesale.put('rebates', rb.id, { status: 'approved' });
  check('approuver : accepté', r.status === 200 && r.body.status === 'approved', r);
  r = await S.wholesale.put('rebates', rb.id, { status: 'paid' });
  check('puis payer : accepté', r.status === 200 && r.body.status === 'paid', r);
  r = await S.wholesale.create('rebates', { title: 'Remise Client B', data: { turnover: 0, rate: 3 } });
  r = await S.wholesale.put('rebates', r.body.id, { status: 'approved' });
  check('approuver une remise à 0 : refusé (règle)', r.status === 400 && /positive/.test(JSON.stringify(r.body)), r);
  r = await S.wholesale.create('credit_limits', { title: 'Client C', amount: 10000, status: 'approved', data: { outstanding: 12000 } });
  check('encours 12 000 > limite 10 000 : le dossier passe « À réviser »', r.status === 201 && r.body.status === 'under_review', r.body);
  r = await S.wholesale.create('credit_limits', { title: 'Client D', amount: 10000, status: 'approved', data: { outstanding: 9000 } });
  check('encours sous la limite : reste approuvé', r.status === 201 && r.body.status === 'approved', r.body);
  const round1 = await walk(S.wholesale, 'rounds', 'Tournée Sfax', 'planned', [['planned', 'delivered'], ['planned', 'on_route']], ['loaded', 'on_route', 'delivered']);
  r = await S.wholesale.put('rounds', round1.id, { status: 'planned' });
  check('une tournée livrée ne redémarre pas (état final)', r.status === 400, r);
  r = await S.wholesale.put('rounds', round1.id, { status: 'planned', forceStatus: true });
  check('correction explicite par le propriétaire (forceStatus) : acceptée', r.status === 200 && r.body.status === 'planned', r);

  console.log('\n— Santé : chaîne du froid, tiers-payant, commandes répartiteur —');
  r = await S.healthcare.create('cold_chain', { title: 'Frigo vaccins', quantity: 12, data: { min: 2, max: 8 } });
  check('12 °C hors plage 2–8 °C : classé « alerte » automatiquement', r.status === 201 && r.body.status === 'alert', r.body);
  const cold = r.body;
  r = await S.healthcare.put('cold_chain', cold.id, { status: 'ok' });
  check('le repasser « conforme » sans action corrective : refusé (400)', r.status === 400 && /action corrective/.test(JSON.stringify(r.body)), r);
  r = await S.healthcare.put('cold_chain', cold.id, { status: 'ok', data: { action: 'porte refermée, produits contrôlés' } });
  check('avec l’action corrective : accepté', r.status === 200 && r.body.status === 'ok', r);
  r = await S.healthcare.create('cold_chain', { title: 'Frigo ok', quantity: 5, data: { min: 2, max: 8 } });
  check('5 °C dans la plage : « conforme »', r.status === 201 && r.body.status === 'ok', r.body);
  r = await S.healthcare.create('cold_chain', { title: 'Congélateur', quantity: -10, data: { min: -25, max: -15 } });
  check('congélateur à −10 °C (plage −25…−15) : alerte', r.status === 201 && r.body.status === 'alert', r.body);
  r = await S.healthcare.create('cold_chain', { title: 'Plage inversée', quantity: 4, data: { min: 8, max: 2 } });
  check('plage inversée (min > max) refusée (400)', r.status === 400 && /Plage invalide/.test(JSON.stringify(r.body)), r);
  await walk(S.healthcare, 'insurance_claims', 'Dossier CNAM', 'to_file', [['to_file', 'paid']], ['submitted', 'paid']);
  const claim = (await S.healthcare.create('insurance_claims', { title: 'Dossier refusé' })).body;
  await S.healthcare.put('insurance_claims', claim.id, { status: 'submitted' });
  r = await S.healthcare.put('insurance_claims', claim.id, { status: 'rejected' });
  check('dossier déposé puis refusé par la caisse : accepté', r.status === 200 && r.body.status === 'rejected', r);
  r = await S.healthcare.put('insurance_claims', claim.id, { status: 'to_file' });
  check('un dossier refusé est final (400)', r.status === 400, r);
  await walk(S.healthcare, 'wholesaler_orders', 'Commande répartiteur', 'draft', [['draft', 'received']], ['ordered', 'received']);

  console.log('\n— Énergie : relevés, installations, subventions —');
  r = await S.energy.create('meter_readings', { title: 'Compteur 12', quantity: 999, data: { meter_no: 'M12', previous: 1200, current: 1475.5 } });
  check('consommation = 1 475,5 − 1 200 = 275,5 kWh (le 999 saisi est ignoré)', r.status === 201 && near(r.body.quantity, 275.5), r.body);
  const meter = r.body;
  r = await S.energy.create('meter_readings', { title: 'Compteur 13', data: { meter_no: 'M13', previous: 1200, current: 1100 } });
  check('index qui recule refusé (400)', r.status === 400 && /recul/.test(JSON.stringify(r.body)), r);
  r = await S.energy.create('meter_readings', { title: 'Compteur remplacé', quantity: 300, data: { meter_no: 'M14' } });
  check('sans index (compteur remplacé) : consommation saisie conservée', r.status === 201 && near(r.body.quantity, 300), r.body);
  await db.query(`UPDATE "sector_records" SET "data" = "data" || '{"current": 1100}'::jsonb WHERE "id" = $1`, [meter.id]);
  r = await S.energy.put('meter_readings', meter.id, { title: 'Compteur 12 (renommé)' });
  check('ANCIEN enregistrement devenu incohérent : une modification sans rapport reste permise (200)', r.status === 200, r);
  r = await S.energy.put('meter_readings', meter.id, { data: { current: 1090 } });
  check('… mais retoucher l’index fautif est refusé (400)', r.status === 400 && /recul/.test(JSON.stringify(r.body)), r);
  await walk(S.energy, 'installations', 'Installation PV', 'survey', [['survey', 'commissioned'], ['survey', 'installing']], ['quote', 'installing', 'commissioned']);
  await walk(S.energy, 'subsidies', 'Dossier PROSOL', 'preparing', [['preparing', 'approved'], ['preparing', 'paid']], ['submitted', 'approved', 'paid']);

  console.log('\n— Beauté : cartes cadeaux, forfaits, commissions —');
  r = await S.beauty.create('gift_cards', { title: 'Carte Amel', amount: 100, status: 'active' });
  check('une carte neuve a son solde plein (100)', r.status === 201 && near(r.body.data.balance, 100), r.body);
  const card = r.body;
  r = await S.beauty.put('gift_cards', card.id, { data: { balance: 120 } });
  check('solde > valeur refusé (400)', r.status === 400 && /dépasse/.test(JSON.stringify(r.body)), r);
  r = await S.beauty.put('gift_cards', card.id, { status: 'redeemed' });
  check('« utilisée » avec 100 de solde : refusé (400)', r.status === 400 && /solde nul/.test(JSON.stringify(r.body)), r);
  r = await S.beauty.put('gift_cards', card.id, { data: { balance: 0 } });
  check('solde à 0 : la carte passe « utilisée » toute seule', r.status === 200 && r.body.status === 'redeemed', r.body);
  r = await S.beauty.create('memberships', { title: 'Forfait 10 séances', data: { total_sessions: 10 } });
  check('un forfait neuf démarre plein : 10 séances', r.status === 201 && near(r.body.quantity, 10), r.body);
  const pass = r.body;
  r = await S.beauty.put('memberships', pass.id, { quantity: 12 });
  check('12 séances restantes sur 10 achetées : refusé (400)', r.status === 400 && /pour 10 achetées/.test(JSON.stringify(r.body)), r);
  r = await S.beauty.put('memberships', pass.id, { quantity: 0 });
  check('plus aucune séance : le forfait passe « utilisé »', r.status === 200 && r.body.status === 'used', r.body);
  r = await S.beauty.create('commissions', { title: 'Praticienne A', data: { revenue: 8000, rate: 15 } });
  check('commission = 8 000 × 15 % = 1 200', r.status === 201 && near(r.body.amount, 1200), r.body);
  r = await S.beauty.put('commissions', r.body.id, { status: 'paid' });
  check('payée : accepté (à payer → payée)', r.status === 200 && r.body.status === 'paid', r);
  r = await S.beauty.create('commissions', { title: 'Praticienne B', data: { revenue: 0, rate: 15 } });
  r = await S.beauty.put('commissions', r.body.id, { status: 'paid' });
  check('payer une commission à 0 : refusé (400)', r.status === 400 && /positive/.test(JSON.stringify(r.body)), r);

  console.log('\n— Textile : façonniers, contrôle qualité —');
  r = await S.textile.create('subcontracting', { title: 'Façon chemises', quantity: 100, data: { returned: 120 } });
  check('120 pièces rendues pour 100 envoyées : refusé (400)', r.status === 400 && /120 pièces rendues pour 100/.test(JSON.stringify(r.body)), r);
  r = await S.textile.create('subcontracting', { title: 'Façon pantalons', quantity: 100 });
  const sub = r.body;
  r = await S.textile.put('subcontracting', sub.id, { status: 'returned' });
  check('« rendu » sans nombre de pièces rendues : refusé (400)', r.status === 400 && /pièces rendues/.test(JSON.stringify(r.body)), r);
  r = await S.textile.put('subcontracting', sub.id, { status: 'returned', data: { returned: 96 } });
  check('retour partiel (96 sur 100) : accepté', r.status === 200 && r.body.status === 'returned', r);
  r = await S.textile.create('quality', { title: 'Lot 7', quantity: 10, data: { defects: 12 } });
  check('12 défauts sur 10 pièces contrôlées : refusé (400)', r.status === 400, r);
  r = await S.textile.create('quality', { title: 'Lot 8', quantity: 50, status: 'passed', data: { defects: 2 } });
  check('conforme avec 2 défauts : refusé (400)', r.status === 400 && /seconds choix/.test(JSON.stringify(r.body)), r);
  r = await S.textile.create('quality', { title: 'Lot 8', quantity: 50, status: 'seconds', data: { defects: 2 } });
  check('mêmes défauts classés « seconds » : accepté', r.status === 201, r);

  console.log('\n— Formation : sessions, vacations, attestations —');
  r = await S.education.create('sessions', { title: 'Excel avancé', quantity: 20, data: { enrolled: 21 } });
  check('21 inscrits pour 20 places : refusé (400)', r.status === 400 && /Session complète/.test(JSON.stringify(r.body)), r);
  const ses = await walk(S.education, 'sessions', 'Excel avancé', 'planned', [['planned', 'completed'], ['planned', 'in_progress']], ['open', 'in_progress', 'completed'], { quantity: 20, data: { enrolled: 20 } });
  r = await S.education.put('sessions', ses.id, { data: { enrolled: 25 } });
  check('une session terminée puis surchargée : refus de l’inscrit en trop (400)', r.status === 400, r);
  r = await S.education.create('trainers', { title: 'Vacation Mme Ben Ali', quantity: 12.5, data: { hourly_rate: 80 } });
  check('rémunération = 12,5 h × 80 = 1 000', r.status === 201 && near(r.body.amount, 1000), r.body);
  r = await S.education.put('trainers', r.body.id, { status: 'paid' });
  check('payée : accepté', r.status === 200 && r.body.status === 'paid', r);
  r = await S.education.create('trainers', { title: 'Vacation sans heures' });
  r = await S.education.put('trainers', r.body.id, { status: 'paid' });
  check('payer une vacation à 0 : refusé (400)', r.status === 400 && /positive/.test(JSON.stringify(r.body)), r);
  const cert = await walk(S.education, 'certificates', 'Attestation', 'requested', [], ['issued']);
  r = await S.education.put('certificates', cert.id, { status: 'requested' });
  check('education.certificates : une attestation délivrée ne redevient pas « demandée » (400)', r.status === 400, r);

  console.log('\n— Associations : activités, rapports aux bailleurs —');
  r = await S.nonprofit.create('activities', { title: 'Atelier numérique', quantity: 40, data: { women: 45 } });
  check('45 femmes pour 40 bénéficiaires : refusé (400)', r.status === 400 && /45 femmes pour 40/.test(JSON.stringify(r.body)), r);
  r = await S.nonprofit.create('activities', { title: 'Atelier numérique', quantity: 40, data: { women: 25, youth: 30 } });
  check('25 femmes et 30 jeunes sur 40 (catégories qui se recoupent) : accepté', r.status === 201, r);
  await walk(S.nonprofit, 'donor_reports', 'Rapport narratif', 'to_write', [['to_write', 'sent']], ['in_review', 'sent']);

  // ═════════════════════════ NIVEAU 2 : workflows ═════════════════════════
  console.log('\n— Workflows : on ne saute pas d’étape —');
  await walk(S.ecommerce, 'cod_collections', 'Encaissement livreur', 'to_collect', [['to_collect', 'remitted']], ['collected', 'disputed', 'collected', 'remitted']);
  const ret = await walk(S.ecommerce, 'returns', 'Retour colis', 'requested', [['requested', 'refunded']], ['received', 'refunded']);
  r = await S.ecommerce.put('returns', ret.id, { status: 'requested' });
  check('ecommerce.returns : un remboursement effectué est final (400)', r.status === 400, r);
  await walk(S.construction, 'subcontractors', 'Sous-traitant gros œuvre', 'submitted', [['submitted', 'paid']], ['approved', 'paid']);
  await walk(S.automotive, 'warranties', 'Garantie moteur', 'open', [['open', 'closed']], ['approved', 'closed']);
  await walk(S.manufacturing, 'maintenance', 'Révision presse', 'planned', [['planned', 'done']], ['postponed', 'in_progress', 'done']);
  const dl = await walk(S.restaurant, 'deliveries', 'Livraison légumes', 'to_check', [], ['accepted']);
  r = await S.restaurant.put('deliveries', dl.id, { status: 'refused' });
  check('restaurant.deliveries : une livraison acceptée ne devient pas « refusée » (400)', r.status === 400, r);
  const prop = await walk(S.services, 'proposals', 'Proposition audit', 'lead', [['lead', 'won'], ['lead', 'sent']], ['qualified', 'sent', 'qualified', 'sent', 'won']);
  r = await S.services.put('proposals', prop.id, { status: 'lost' });
  check('services.proposals : une proposition gagnée est finale (400)', r.status === 400, r);
  await walk(S.logistics, 'rounds', 'Tournée Nord', 'planned', [['planned', 'completed']], ['on_route', 'completed']);
  await walk(S.logistics, 'claims', 'Colis endommagé', 'open', [['open', 'settled']], ['investigating', 'settled']);
  await walk(S.logistics, 'customs', 'Dossier de transit', 'preparing', [['preparing', 'cleared']], ['filed', 'blocked', 'cleared']);
  await walk(S.other, 'contracts', 'Contrat maintenance', 'draft', [['draft', 'to_renew']], ['active', 'to_renew', 'active', 'ended']);

  console.log('\n— Isolation : les règles s’appliquent société par société —');
  r = await call('GET', '/sector/records/cash_audit', { token: (await call('POST', '/auth/login', { body: { email: 'rules-commerce@test.tn', password: PASSWORD } })).body.access_token });
  check('la liste d’une société ne contient que ses propres enregistrements', r.status === 200 && r.body.items.every((x) => x.module === 'commerce.cash_audit') && r.body.total === 2, r.body.total);

  await db.end();
  console.log(`\n${passes} ok, ${failures} échec(s)`);
  process.exit(failures ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(2); });
