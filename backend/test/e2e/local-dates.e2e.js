// Tests de bout en bout : la date « du jour » est celle de la société (son fuseau horaire), jamais celle de Greenwich (v18.6).
//  1. Le fuseau : automatique (celui du pays), réglable par société (PUT /company), validé (400), « automatique » de nouveau avec une chaîne vide.
//  2. HORLOGE RÉELLE, fuseau dont la date diffère de celle d'UTC : UTC−11 (Pago Pago) ou UTC+14 (Kiritimati), l'un des deux l'est à tout instant.
//     Facture sans date, règlement sans date, dépense sans date, ticket de caisse, expédition, objectif et rapport portent la date de la société ;
//     la date « d'aujourd'hui » pour la société est acceptée, celle de « demain » pour elle est refusée (avec l'ancien calcul UTC, c'était l'inverse).
//  3. Chaque société garde son fuseau : le pays donne celui par défaut (Tunisie, Japon), et le réglage d'une société ne touche jamais une autre.
//  4. Immobilier : le premier loyer d'un échéancier est celui du mois courant de la société (et non du mois UTC).
// Les dates attendues sont calculées ICI à la main, par décalage fixe en heures (aucun de ces fuseaux n'a d'heure d'été), sans `Intl` ni code du serveur.
const { api, check, setToken, summary } = require('./lib');

const PASSWORD = 'Essai#2026ok';
const signup = (over = {}) => ({
  name: 'Kenji Sato', companyName: 'Sato Trading', email: 'kenji@test.jp', phone: '+81 90 1234 5678',
  password: PASSWORD, sector: 'commerce', acceptTerms: true, countryCode: 'JP', currency: 'JPY', ...over,
});
const register = async (over) => {
  setToken(null);
  const r = await api('POST', '/auth/register', signup(over));
  if (r.status === 201) setToken(r.body.access_token);
  return r;
};

const HOUR = 3_600_000;
/** Date « AAAA-MM-JJ » d'un instant à un décalage fixe de UTC (en heures). */
const dateAt = (offsetHours, at = Date.now()) => new Date(at + offsetHours * HOUR).toISOString().slice(0, 10);
const addDay = (day, n) => new Date(Date.parse(`${day}T00:00:00Z`) + n * 24 * HOUR).toISOString().slice(0, 10);
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const day8 = (day) => day.replace(/-/g, '');
const dateOnly = (v) => String(v).slice(0, 10);

/** Fuseaux d'essai : sans heure d'été, décalages fixes. */
const BEHIND = { zone: 'Pacific/Pago_Pago', offset: -11 };
const AHEAD = { zone: 'Pacific/Kiritimati', offset: 14 };
const TUNIS = { zone: 'Africa/Tunis', offset: 1 };
const TOKYO = { zone: 'Asia/Tokyo', offset: 9 };

/** Attend qu'aucun minuit (UTC ou de ces fuseaux) ne tombe dans les 90 prochaines secondes : la date attendue ne doit pas changer pendant le test. */
async function waitForStableDay(offsets) {
  for (let i = 0; i < 60; i += 1) {
    const soon = Date.now() + 90_000;
    if (offsets.every((o) => dateAt(o) === dateAt(o, soon))) return;
    await sleep(5_000);
  }
}

(async () => {
  await waitForStableDay([0, BEHIND.offset, AHEAD.offset, TUNIS.offset, TOKYO.offset]);
  const utc = dateAt(0);
  // Le fuseau d'essai : l'un des deux extrêmes a TOUJOURS une date différente de celle d'UTC (UTC−11 de 00:00 à 11:00 UTC, UTC+14 de 10:00 à 24:00 UTC).
  const picked = dateAt(BEHIND.offset) !== utc ? BEHIND : AHEAD;
  const L = dateAt(picked.offset); // la date du jour de la société
  const tomorrow = addDay(L, 1);
  const yesterday = addDay(L, -1);
  console.log(`— Horloge réelle : UTC ${new Date().toISOString()}, fuseau d'essai ${picked.zone} (UTC${picked.offset > 0 ? '+' : ''}${picked.offset}), date de la société ${L}, date UTC ${utc}`);
  check('le fuseau d\'essai donne une autre date que UTC (le test ne passe pas à vide)', L !== utc, { L, utc });

  // ═════════════════════════ Société A : Japon, fuseau d'essai ═════════════════════════
  console.log('— Société A : le fuseau, par défaut et réglé');
  let r = await register({ email: 'a@test.jp', companyName: 'Alpha KK' });
  check('inscription société A (Japon / yen)', r.status === 201 && !!r.body.access_token, r);
  const tokenA = r.body.access_token;
  r = await api('GET', '/company');
  check('société sans réglage : fuseau vide (« automatique »), comme avant', r.status === 200 && r.body.timezone === null, r.body.timezone);
  r = await api('GET', '/company/profile');
  check('profil : fuseau automatique = celui du pays (Asia/Tokyo)', r.status === 200 && r.body.timeZone === TOKYO.zone, r.body.timeZone);

  for (const [label, value] of [['nom inventé', 'Mars/Olympus'], ['minuscules', 'africa/tunis'], ['tout en capitales', 'AFRICA/TUNIS'], ['sans région', 'Tunis'], ['trop long', `Africa/${'A'.repeat(80)}`], ['nombre', 123], ['liste', ['UTC']]]) {
    r = await api('PUT', '/company', { timezone: value });
    check(`fuseau refusé (400) : ${label}`, r.status === 400, r);
  }
  r = await api('GET', '/company/profile');
  check('… et le fuseau est resté celui du pays', r.body.timeZone === TOKYO.zone, r.body.timeZone);

  r = await api('PUT', '/company', { timezone: picked.zone });
  check(`fuseau réglé : ${picked.zone}`, r.status === 200 && r.body.timezone === picked.zone, r);
  r = await api('GET', '/company/profile');
  check('profil : le fuseau réglé remplace celui du pays', r.body.timeZone === picked.zone, r.body.timeZone);

  // ── données de départ ── (une facture ne s'émet qu'avec les mentions légales de la société)
  r = await api('PUT', '/company', { legalName: 'Alpha KK', taxId: 'T1234567890123', address: '1-1 Chiyoda', city: 'Tokyo', postalCode: '100-0001' });
  check('fiche société complétée (identifiant fiscal, adresse)', r.status === 200 && r.body.timezone === picked.zone, r);
  r = await api('POST', '/clients', { name: 'Client Fuseau', email: 'client@test.jp', phone: '+81 90 1111 2222', address: '1-1 Chiyoda, Tokyo' });
  const client = r.body;
  r = await api('POST', '/products', { name: 'Article Fuseau', sku: 'FUS-1', price: 100, quantity: 100, vatRate: 0 });
  check('client et produit créés', !!client.id && !!r.body.id, [client, r.body]);
  const product = r.body;
  const line = { productId: product.id, quantity: 1 };

  // ═════════════════════════ Documents ═════════════════════════
  console.log('— Factures : date du jour de la société');
  r = await api('POST', '/documents', { type: 'invoice', partyId: client.id, lines: [line] });
  check(`facture sans date : datée du jour de la société (${L}), pas de la date UTC (${utc})`, r.status === 201 && dateOnly(r.body.issueDate) === L, r.body.issueDate);
  const inv1 = r.body;
  r = await api('POST', `/documents/${inv1.id}/validate`);
  check('… et validée (son numéro suit la date de la société)', r.status === 201 && !!r.body.number && dateOnly(r.body.issueDate) === L, r.body);
  const num1 = r.body.number;

  r = await api('POST', '/documents', { type: 'invoice', partyId: client.id, lines: [line], issueDate: tomorrow });
  check(`brouillon daté de demain pour la société (${tomorrow})`, r.status === 201, r);
  const future = r.body;
  r = await api('POST', `/documents/${future.id}/validate`);
  check(`facture datée de demain pour la société (${tomorrow}) : refusée à la validation (400)`, r.status === 400 && /futur/i.test(JSON.stringify(r.body)), r);

  r = await api('POST', '/documents', { type: 'invoice', partyId: client.id, lines: [line], issueDate: L });
  check(`facture datée d'aujourd'hui pour la société (${L}) : créée`, r.status === 201 && dateOnly(r.body.issueDate) === L, r);
  const inv2 = r.body;
  r = await api('POST', `/documents/${inv2.id}/validate`);
  check(`… et validée, même si ${L} est ${L > utc ? 'en avance sur' : 'en retard sur'} la date UTC (${utc})`, r.status === 201 && !!r.body.number && r.body.number !== num1, r.body);
  r = await api('GET', `/documents/${inv2.id}`);
  check('fiche de la facture : toujours datée du jour de la société, non en retard', r.status === 200 && dateOnly(r.body.issueDate) === L && !r.body.overdue, [r.body.issueDate, r.body.overdue]);

  // ═════════════════════════ Règlements ═════════════════════════
  console.log('— Règlements : date du jour de la société');
  r = await api('POST', `/documents/${inv1.id}/payments`, { amount: 40, method: 'cash' });
  check(`règlement sans date : daté du jour de la société (${L})`, r.status === 201 && dateOnly(r.body.payment.date) === L, r.body.payment);
  const pay1 = r.body.payment;
  r = await api('POST', `/documents/${inv1.id}/payments`, { amount: 10, method: 'cash', date: L });
  check(`règlement daté d'aujourd'hui pour la société (${L}) : accepté`, r.status === 201 && dateOnly(r.body.payment.date) === L, r);
  r = await api('POST', `/documents/${inv1.id}/payments`, { amount: 10, method: 'cash', date: tomorrow });
  check(`règlement daté de demain pour la société (${tomorrow}) : refusé (400, « dans le futur »)`, r.status === 400 && /futur/i.test(JSON.stringify(r.body)), r);
  r = await api('POST', `/documents/payments/${pay1.id}/void`, { reason: 'Essai du fuseau' });
  check('annulation du règlement', r.status === 201, r);

  // ═════════════════════════ Dépenses ═════════════════════════
  console.log('— Dépenses : date du jour de la société');
  r = await api('POST', '/finance/expenses', { amount: 119, amountHT: 100, taxRate: 19, category: 'Fournitures', description: 'Papier', paymentMethod: 'cash', vendor: 'Papeterie' });
  check(`dépense sans date : datée du jour de la société (${L})`, r.status === 201 && dateOnly(r.body.date) === L, r.body.date);
  r = await api('POST', '/finance/expenses', { amount: 50, amountHT: 50, taxRate: 0, category: 'Fournitures', description: 'Stylos', date: yesterday, paymentMethod: 'cash', vendor: 'Papeterie' });
  check(`dépense avec une date saisie : gardée telle quelle (${yesterday})`, r.status === 201 && dateOnly(r.body.date) === yesterday, r.body.date);

  // ═════════════════════════ Caisse ═════════════════════════
  console.log('— Caisse : numéro de ticket');
  r = await api('POST', '/pos/sessions/open', { openingFloat: 0 });
  check('ouverture de la caisse', r.status === 201 && r.body.status === 'open', r);
  r = await api('POST', '/pos/checkout', { mode: 'sale', lines: [{ productId: product.id, quantity: 1, unitPrice: 10 }], paymentMethod: 'cash' });
  check(`ticket numéroté avec le jour de la société (V-${day8(L)}-…), pas celui d'UTC (${day8(utc)})`, r.status === 201 && String(r.body.ticketNumber).startsWith(`V-${day8(L)}-`), r.body.ticketNumber);
  r = await api('POST', '/pos/sessions/close', { countedCash: 10 });
  check('clôture de la caisse', r.status === 201 && r.body.status === 'closed', r);

  // ═════════════════════════ Expéditions ═════════════════════════
  console.log('— Expéditions : numéro de suivi proposé');
  const mods = (await api('GET', '/account/modules')).body;
  r = await api('PUT', '/account/modules', { modules: (mods.modules || []).map((m) => m.key) });
  check('tous les modules activés (la logistique ne l\'est pas par défaut)', r.status === 200, r);
  r = await api('POST', '/logistics/client/shipments', { clientName: 'Destinataire Fuseau', address: '1 rue de Carthage', amount: 10 });
  check(`numéro de suivi proposé avec le jour de la société (EXP-${day8(L)}-…)`, r.status === 201 && String(r.body.trackingNumber).startsWith(`EXP-${day8(L)}-`), r);

  // ═════════════════════════ Objectifs ═════════════════════════
  console.log('— Objectifs : « aujourd\'hui » pour la période');
  const objective = (startDate, endDate, title) => api('POST', '/objectives', { title, metric: 'manual', targetValue: 100, currentValue: 10, period: 'custom', startDate, endDate });
  r = await objective(L, L, 'Aujourd\'hui');
  check(`objectif du jour de la société (${L}) : en cours (1 jour écoulé, 0 restant)`, r.status === 201 && r.body.progress.elapsedDays === 1 && r.body.progress.daysLeft === 0 && !['upcoming', 'missed'].includes(r.body.progress.status), r.body.progress);
  r = await objective(tomorrow, tomorrow, 'Demain');
  check(`objectif de demain (${tomorrow}) : à venir`, r.status === 201 && r.body.progress.status === 'upcoming', r.body.progress);
  r = await objective(yesterday, yesterday, 'Hier');
  check(`objectif d'hier (${yesterday}) : manqué`, r.status === 201 && r.body.progress.status === 'missed', r.body.progress);

  // ═════════════════════════ Rapports ═════════════════════════
  console.log('— Rapports : période par défaut');
  r = await api('GET', '/reports/business/sales');
  const period = r.body.period || r.body;
  check(`ventes sans période : du 1er janvier à la date du jour de la société (${L})`, r.status === 200 && period.to === L && period.from === `${L.slice(0, 4)}-01-01`, period);
  r = await api('GET', `/reports/business/sales?from=${L}&to=${L}`);
  check(`ventes du jour de la société (${L}) : les deux factures validées du jour y sont, pas le brouillon de demain`, r.status === 200 && r.body.totals.invoices === 2 && r.body.totals.netHT === 200, r.body.totals);

  // ═════════════════════════ Isolation ═════════════════════════
  console.log('— Société B : un autre pays, un autre fuseau');
  r = await register({ email: 'b@test.tn', companyName: 'Beta SARL', countryCode: 'TN', currency: 'TND', phone: '+216 22 535 181' });
  check('inscription société B (Tunisie / dinar)', r.status === 201 && !!r.body.access_token, r);
  const tokenB = r.body.access_token;
  r = await api('PUT', '/company', { legalName: 'Beta SARL', taxId: '1234567X/A/M/000', address: '2 rue du Lac', city: 'Tunis' });
  check('fiche société B complétée', r.status === 200, r);
  r = await api('GET', '/company/profile');
  check('société B : fuseau automatique de la Tunisie', r.body.timeZone === TUNIS.zone, r.body.timeZone);
  r = await api('POST', '/clients', { name: 'Client B', email: 'cb@test.tn', phone: '22222222', address: '2 rue du Lac' });
  const clientB = r.body;
  r = await api('POST', '/products', { name: 'Article B', sku: 'B-1', price: 50, quantity: 10, vatRate: 19 });
  const productB = r.body;
  r = await api('POST', '/documents', { type: 'invoice', partyId: clientB.id, lines: [{ productId: productB.id, quantity: 1 }] });
  const tunisToday = dateAt(TUNIS.offset);
  check(`facture B sans date : datée du jour de Tunis (${tunisToday}), le fuseau de son pays`, r.status === 201 && dateOnly(r.body.issueDate) === tunisToday, r.body.issueDate);

  setToken(tokenA);
  r = await api('GET', '/company/profile');
  check('société A : toujours dans son fuseau d\'essai après l\'inscription et les actes de B', r.body.timeZone === picked.zone, r.body.timeZone);
  setToken(tokenB);
  r = await api('PUT', '/company', { timezone: AHEAD.zone });
  check(`société B règle un autre fuseau (${AHEAD.zone})`, r.status === 200 && r.body.timezone === AHEAD.zone, r);
  setToken(tokenA);
  r = await api('GET', '/company');
  check('société A inchangée par le réglage de B', r.body.timezone === picked.zone, r.body.timezone);

  console.log('— Retour à « automatique »');
  r = await api('PUT', '/company', { timezone: '' });
  check('chaîne vide : le fuseau redevient automatique (vide en base)', r.status === 200 && r.body.timezone === null, r.body.timezone);
  r = await api('GET', '/company/profile');
  check('profil : fuseau du pays de nouveau (Asia/Tokyo)', r.body.timeZone === TOKYO.zone, r.body.timeZone);
  r = await api('POST', '/documents', { type: 'invoice', partyId: client.id, lines: [line] });
  check(`facture sans date : datée du jour de Tokyo (${dateAt(TOKYO.offset)})`, r.status === 201 && dateOnly(r.body.issueDate) === dateAt(TOKYO.offset), r.body.issueDate);
  r = await api('PUT', '/company', { timezone: AHEAD.zone });
  check(`fuseau réglé de nouveau (${AHEAD.zone})`, r.status === 200 && r.body.timezone === AHEAD.zone, r);
  r = await api('PUT', '/company', { timezone: null });
  check('null : le fuseau redevient automatique aussi', r.status === 200 && r.body.timezone === null, r.body.timezone);
  r = await api('GET', '/company/profile');
  check('profil : fuseau du pays (Asia/Tokyo)', r.body.timeZone === TOKYO.zone, r.body.timeZone);
  r = await api('PUT', '/company', { legalName: 'Alpha KK' });
  check('une mise à jour sans le champ « timezone » ne le touche pas', r.status === 200 && r.body.timezone === null, r.body.timezone);

  // ═════════════════════════ Immobilier : échéancier de loyers ═════════════════════════
  // Le premier loyer généré est celui du MOIS COURANT de la société. Les deux mois ne diffèrent que le dernier et le premier jour du mois (quelques heures) :
  // le contrôle est toujours juste, mais il ne départage l'ancien calcul (mois UTC) du nouveau que ces jours-là (l'essai a été rejoué à une date de changement de mois : voir docs/DATES-FUSEAUX.md § 5).
  console.log('— Immobilier : premier loyer de l\'échéancier');
  r = await register({ email: 'c@test.jp', companyName: 'Gamma Immo', sector: 'realestate' });
  check('inscription société C (édition immobilier)', r.status === 201 && !!r.body.access_token, r);
  r = await api('PUT', '/company', { timezone: picked.zone });
  check(`société C : fuseau réglé (${picked.zone})`, r.status === 200 && r.body.timezone === picked.zone, r);
  r = await api('POST', '/sector/records/leases', { title: 'Local fuseau', amount: 800, recordDate: '2020-01-15', dueDate: '2099-12-31' });
  const lease = r.body;
  check('bail créé (début 2020, fin 2099)', r.status === 201 && !!lease.id, r);
  const month = L.slice(0, 7);
  const nextMonthOf = (m) => { const [y, mm] = m.split('-').map(Number); return mm === 12 ? `${y + 1}-01` : `${y}-${String(mm + 1).padStart(2, '0')}`; };
  r = await api('POST', `/sector/records/leases/${lease.id}/schedule`, { months: 2 });
  check('échéancier de 2 mois généré', r.status === 200 && r.body.created === 2, r.body);
  r = await api('GET', `/sector/records/rent?parent=${lease.id}&pageSize=50`);
  const periods = (r.body.items || []).map((i) => i.title.slice(-7)).sort();
  check(`premier loyer : le mois courant de la société (${month}), puis ${nextMonthOf(month)}`, r.status === 200 && periods.length === 2 && periods[0] === month && periods[1] === nextMonthOf(month), periods);

  summary();
})().catch((e) => { console.error(e); process.exit(1); });
