// Tests de bout en bout : langue des documents PDF (français, anglais, espagnol).
//  1. La langue se règle par société (PUT /company) : valeurs contrôlées, jamais vide, visible dans le profil.
//  2. Le PDF suit la langue de la société, et ?lang= la remplace pour un téléchargement ; une langue inconnue est refusée (400).
//  3. Une société ne change jamais la langue d'une autre (isolation), et un document d'une autre société reste introuvable (404).
//  4. Rien ne change pour l'existant : une société qui n'a rien réglé garde des documents en français.
// Chaque société est créée par l'inscription publique (POST /auth/register), comme le ferait un vrai client.
const { inflateSync } = require('zlib');
const { api, check, setToken, summary } = require('./lib');

const PASSWORD = 'Essai#2026ok';
const signup = (over = {}) => ({
  name: 'Camille Martin', companyName: 'Martin Conseil SAS', email: 'camille@test.fr', phone: '+33 6 12 34 56 78',
  password: PASSWORD, sector: 'commerce', acceptTerms: true, countryCode: 'FR', currency: 'EUR', ...over,
});
const register = async (over) => {
  setToken(null);
  const r = await api('POST', '/auth/register', signup(over));
  if (r.status === 201) setToken(r.body.access_token);
  return r;
};

/** Texte imprimé dans un PDF : flux décompressés, chaînes hexadécimales des opérateurs TJ / Tj recollées (voir test/unit/pdf-labels.spec.ts). */
function pdfText(buf) {
  const raw = buf.toString('latin1');
  const lines = [];
  // PDFKit écrit LF avant « endstream » : ne pas tolérer un CR (il avalerait l'octet 0x0D qui finit parfois un flux compressé, voir test/unit/helpers/pdf-streams.ts).
  const streams = /stream\n([\s\S]*?)\nendstream/g;
  for (let m = streams.exec(raw); m; m = streams.exec(raw)) {
    let content;
    try { content = inflateSync(Buffer.from(m[1], 'latin1')).toString('latin1'); } catch { continue; }
    if (!/\bBT\b/.test(content)) continue;
    for (const arr of content.matchAll(/\[((?:<[0-9A-Fa-f]*>|[-\d.\s])*)\]\s*TJ/g)) {
      lines.push([...arr[1].matchAll(/<([0-9A-Fa-f]*)>/g)].map((h) => Buffer.from(h[1], 'hex').toString('latin1')).join(''));
    }
    for (const t of content.matchAll(/<([0-9A-Fa-f]+)>\s*Tj/g)) lines.push(Buffer.from(t[1], 'hex').toString('latin1'));
  }
  return lines.join('\n');
}
async function getPdf(id, query = '') {
  const res = await api('GET', `/documents/${id}/pdf${query}`, null, true);
  const buf = Buffer.from(await res.arrayBuffer());
  const isPdf = buf.subarray(0, 5).toString() === '%PDF-';
  return { status: res.status, isPdf, text: isPdf ? pdfText(buf) : buf.toString('utf8').slice(0, 300) };
}

(async () => {
  // ═════════════════════════ Société A : France, euros ═════════════════════════
  console.log('— Société A : réglage de la langue des documents');
  let r = await register({ email: 'a@test.fr', companyName: 'Alpha SAS' });
  check('inscription société A (France / euro)', r.status === 201 && !!r.body.access_token, r);
  const tokenA = r.body.access_token;
  r = await api('GET', '/company');
  check('société sans réglage : documents en français (comme avant)', r.status === 200 && r.body.documentLanguage === 'fr', r.body.documentLanguage);
  r = await api('GET', '/company/profile');
  check('profil : langue des documents annoncée', r.status === 200 && r.body.documentLanguage === 'fr', r.body);

  r = await api('PUT', '/company', { documentLanguage: 'de' });
  check('langue inconnue refusée (400)', r.status === 400 && /fr, en ou es/.test(JSON.stringify(r.body)), r);
  r = await api('PUT', '/company', { documentLanguage: 'ar' });
  check('arabe : pas encore pris en charge, refusé (400)', r.status === 400, r);
  r = await api('PUT', '/company', { documentLanguage: '' });
  check('langue vide refusée (400)', r.status === 400, r);
  r = await api('PUT', '/company', { documentLanguage: null });
  check('langue nulle refusée (400) : la colonne ne peut pas être vide', r.status === 400, r);
  r = await api('PUT', '/company', { documentLanguage: 123 });
  check('langue qui n’est pas du texte refusée (400)', r.status === 400, r);
  r = await api('GET', '/company');
  check('les refus ne changent rien', r.body.documentLanguage === 'fr', r.body.documentLanguage);

  r = await api('PUT', '/company', { legalName: 'Alpha SAS', taxId: 'FR12345678901', address: '8 rue de la République', city: 'Lyon', postalCode: '69001', email: 'contact@alpha.fr', vatRates: [20, 10, 5.5, 2.1], defaultVatRate: 20 });
  check('mentions légales et taux de TVA de la société A', r.status === 200, r);

  // Un client et une facture validée
  r = await api('POST', '/clients', { name: 'Client Dupont', email: 'dupont@client.fr', address: '5 avenue Foch, Paris' });
  const client = r.body;
  check('client créé', r.status === 201 && !!client.id, r);
  r = await api('POST', '/documents', { type: 'invoice', partyId: client.id, lines: [{ description: 'Conseil', quantity: 2, unitPriceHT: 100, vatRate: 20 }] });
  check('facture brouillon créée', r.status === 201 && r.body.status === 'draft', r);
  const draftId = r.body.id;
  const draftFr = await getPdf(draftId);
  check('brouillon sans réglage : PDF en français (filigrane BROUILLON)', draftFr.status === 200 && draftFr.isPdf && /FACTURE/.test(draftFr.text) && /BROUILLON/.test(draftFr.text), draftFr.text.slice(0, 300));
  r = await api('POST', `/documents/${draftId}/validate`);
  check('facture validée', r.status === 201 && !!r.body.number, r);
  const invA = r.body;

  console.log('— Le PDF suit la langue de la société, ?lang= la remplace');
  const fr = await getPdf(invA.id);
  check('par défaut : français', fr.status === 200 && fr.isPdf && /FACTURE/.test(fr.text) && /Désignation/.test(fr.text) && /Net à payer/.test(fr.text) && /Arrêtée la présente facture/.test(fr.text), fr.text.slice(0, 400));
  r = await api('PUT', '/company', { documentLanguage: 'en' });
  check('société A règle l’anglais', r.status === 200 && r.body.documentLanguage === 'en', r);
  const en = await getPdf(invA.id);
  check('sans ?lang= : anglais (langue de la société)', en.isPdf && /INVOICE/.test(en.text) && /Description/.test(en.text) && /Net to pay/.test(en.text) && /Total incl\. VAT/.test(en.text), en.text.slice(0, 400));
  check('anglais : aucun libellé français, pas de montant en lettres', !/FACTURE|Désignation|Net à payer|Arrêtée|Échéance/.test(en.text), en.text.slice(0, 400));
  check('montants, numéro et client inchangés', /200,00/.test(en.text) && /40,00/.test(en.text) && /240,00/.test(en.text) && en.text.includes(invA.number) && /Client Dupont/.test(en.text), en.text.slice(0, 500));
  const es = await getPdf(invA.id, '?lang=es');
  check('?lang=es : espagnol malgré l’anglais de la société', es.isPdf && /FACTURA/.test(es.text) && /Descripción/.test(es.text) && /Neto a pagar/.test(es.text) && !/INVOICE/.test(es.text), es.text.slice(0, 400));
  const frQuery = await getPdf(invA.id, '?lang=fr');
  check('?lang=fr : français', frQuery.isPdf && /FACTURE/.test(frQuery.text) && /Net à payer/.test(frQuery.text), frQuery.text.slice(0, 300));
  const upper = await getPdf(invA.id, '?lang=ES');
  check('?lang=ES (majuscules) accepté', upper.status === 200 && /FACTURA/.test(upper.text), upper.status);
  const bad = await getPdf(invA.id, '?lang=de');
  check('?lang=de refusé (400), pas de PDF', bad.status === 400 && !bad.isPdf && /fr, en ou es/.test(bad.text), bad);
  const badAr = await getPdf(invA.id, '?lang=ar');
  check('?lang=ar refusé (400)', badAr.status === 400, badAr.status);
  const dl = await api('GET', `/documents/${invA.id}/pdf?download=1&lang=es`, null, true);
  check('?download=1 et ?lang= se combinent', dl.status === 200 && /attachment/.test(dl.headers.get('content-disposition') || ''), [dl.status, dl.headers.get('content-disposition')]);
  const stillEn = await getPdf(invA.id);
  check('?lang= ne change pas le réglage de la société', stillEn.isPdf && /INVOICE/.test(stillEn.text), stillEn.text.slice(0, 200));

  console.log('— Devis, avoir et fournisseur dans la langue demandée');
  r = await api('POST', '/documents', { type: 'quote', partyId: client.id, lines: [{ description: 'Audit', quantity: 1, unitPriceHT: 500, vatRate: 20 }] });
  const quote = r.body;
  r = await api('POST', `/documents/${quote.id}/validate`);
  check('devis validé', r.status === 201 && !!r.body.number, r);
  const quoteEs = await getPdf(quote.id, '?lang=es');
  check('devis en espagnol : PRESUPUESTO, Válido hasta', quoteEs.isPdf && /PRESUPUESTO/.test(quoteEs.text) && /Válido hasta/.test(quoteEs.text), quoteEs.text.slice(0, 300));
  const quoteEn = await getPdf(quote.id);
  check('devis en anglais : QUOTE, Valid until', quoteEn.isPdf && /QUOTE/.test(quoteEn.text) && /Valid until/.test(quoteEn.text), quoteEn.text.slice(0, 300));
  r = await api('POST', '/suppliers', { name: 'Fournisseur Martin', email: 'f@martin.fr' });
  const supplier = r.body;
  r = await api('POST', '/documents', { type: 'purchase_order', partyId: supplier.id, lines: [{ description: 'Matériel', quantity: 3, unitPriceHT: 40, vatRate: 20 }] });
  const po = r.body;
  r = await api('POST', `/documents/${po.id}/validate`);
  const poEn = await getPdf(po.id);
  check('bon de commande en anglais : PURCHASE ORDER, COMPANY, SUPPLIER', r.status === 201 && poEn.isPdf && /PURCHASE ORDER/.test(poEn.text) && /COMPANY/.test(poEn.text) && /SUPPLIER/.test(poEn.text), poEn.text.slice(0, 300));

  // ═════════════════════════ Société B : isolation ═════════════════════════
  console.log('— Société B : n’est pas touchée par les réglages de la société A');
  r = await register({ email: 'b@test.fr', companyName: 'Beta SAS' });
  check('inscription société B', r.status === 201, r);
  const tokenB = r.body.access_token;
  r = await api('GET', '/company');
  check('société B : toujours en français (la langue de A ne fuit pas)', r.body.documentLanguage === 'fr', r.body.documentLanguage);
  r = await api('PUT', '/company', { legalName: 'Beta SAS', taxId: 'FR98765432109', address: '1 place Bellecour', city: 'Lyon', vatRates: [20], defaultVatRate: 20 });
  check('mentions légales et TVA de la société B', r.status === 200, r);
  r = await api('POST', '/clients', { name: 'Client Bernard' });
  const clientB = r.body;
  r = await api('POST', '/documents', { type: 'invoice', partyId: clientB.id, lines: [{ description: 'Service', quantity: 1, unitPriceHT: 50, vatRate: 20 }] });
  const invB0 = r.body;
  r = await api('POST', `/documents/${invB0.id}/validate`);
  const invB = r.body;
  const bFr = await getPdf(invB.id);
  check('PDF de la société B : français', bFr.isPdf && /FACTURE/.test(bFr.text) && !/INVOICE/.test(bFr.text), bFr.text.slice(0, 200));
  const cross = await getPdf(invA.id);
  check('la société B ne peut pas obtenir le PDF d’une facture de la société A (404)', cross.status === 404 && !cross.isPdf, cross);
  const crossLang = await getPdf(invA.id, '?lang=en');
  check('… même en demandant une langue (404)', crossLang.status === 404, crossLang.status);
  r = await api('PUT', '/company', { documentLanguage: 'es' });
  check('société B règle l’espagnol', r.status === 200 && r.body.documentLanguage === 'es', r);
  const bEs = await getPdf(invB.id);
  check('PDF de la société B : espagnol', bEs.isPdf && /FACTURA/.test(bEs.text), bEs.text.slice(0, 200));
  setToken(tokenA);
  r = await api('GET', '/company');
  check('société A : toujours en anglais', r.body.documentLanguage === 'en', r.body.documentLanguage);
  const aStill = await getPdf(invA.id);
  check('PDF de la société A : toujours en anglais', aStill.isPdf && /INVOICE/.test(aStill.text), aStill.text.slice(0, 200));
  setToken(tokenB);
  const bCannotSetA = await api('PUT', '/company', { documentLanguage: 'fr' });
  check('société B revient au français sans toucher A', bCannotSetA.status === 200 && bCannotSetA.body.documentLanguage === 'fr', bCannotSetA);
  setToken(tokenA);
  r = await api('GET', '/company');
  check('société A inchangée après le réglage de B', r.body.documentLanguage === 'en', r.body.documentLanguage);

  summary();
})().catch((e) => { console.error(e); process.exit(1); });
