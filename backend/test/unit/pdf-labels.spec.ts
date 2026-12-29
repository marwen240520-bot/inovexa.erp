import { inflateSync } from 'zlib';
import { DocumentPdfService } from '../../src/modules/documents/document-pdf.service';
import { DOC_META } from '../../src/modules/documents/documents.types';
import { DOCUMENT_TYPES } from '../../src/modules/documents/entities/document.entity';
import { DEFAULT_DOC_LANG, DOC_LANGS, DOC_TYPE_LABELS, PDF_LABELS, docTypeLabel, isDocLang, resolveDocLang } from '../../src/modules/documents/pdf-labels';

/**
 * Texte réellement imprimé dans un PDF : chaque flux de page est décompressé, puis les chaînes hexadécimales des opérateurs
 * de texte (TJ / Tj) sont recollées. PDFKit coupe les mots à chaque paire de lettres crénée : on recolle donc par tableau TJ.
 */
function pdfText(buf: Buffer): string {
  const raw = buf.toString('latin1');
  const lines: string[] = [];
  const streams = /stream\r?\n([\s\S]*?)\r?\nendstream/g;
  for (let m = streams.exec(raw); m; m = streams.exec(raw)) {
    let content: string;
    try {
      content = inflateSync(Buffer.from(m[1], 'latin1')).toString('latin1');
    } catch {
      continue;
    }
    if (!/\bBT\b/.test(content)) continue;
    for (const arr of content.matchAll(/\[((?:<[0-9A-Fa-f]*>|[-\d.\s])*)\]\s*TJ/g)) {
      lines.push([...arr[1].matchAll(/<([0-9A-Fa-f]*)>/g)].map((h) => Buffer.from(h[1], 'hex').toString('latin1')).join(''));
    }
    for (const t of content.matchAll(/<([0-9A-Fa-f]+)>\s*Tj/g)) lines.push(Buffer.from(t[1], 'hex').toString('latin1'));
  }
  return lines.join('\n');
}

/** Jeux d'essai minimaux : seuls les champs lus par le rendu y figurent, d'où le passage par `unknown` vers les vraies entités. */
type Company = Parameters<DocumentPdfService['qrPayload']>[0];
type Doc = Parameters<DocumentPdfService['qrPayload']>[1];
type Row = Record<string, unknown>;

const company = {
  legalName: 'Société Test SARL', tradeName: 'Inovexa', taxId: '1234567X/A/M/000', countryCode: 'TN', address: '12 rue de Carthage', city: 'Tunis',
  phone: '71000000', email: 'contact@test.tn', bankName: 'BIAT', bankAccount: '08 006 0123', documentLanguage: 'fr',
} as unknown as Company;

const doc = (over: Row = {}): Doc => ({
  id: 5, type: 'invoice', typeLabel: 'Facture', number: 'FA-2026-00012', status: 'validated', lockedAt: new Date(), issueDate: '2026-03-15', dueDate: '2026-04-14',
  currency: 'TND', partyType: 'client', partyName: 'Client Histo', partyTaxId: '7654321B/A/M/000', partyAddress: '5 avenue Habib Bourguiba',
  amountInWords: 'deux cent trente-neuf dinars', globalDiscountPct: 0, subtotalHT: 200, discountTotal: 0, totalHT: 200,
  vatBreakdown: [{ rate: 19, baseHT: 200, vatAmount: 38 }], totalVat: 38, totalTTC: 238, stampDuty: 1, withholdingRate: 0, withholdingAmount: 0, netToPay: 239,
  notes: null, installments: [], sources: [], ttnReference: null,
  lines: [{ description: 'Imprimante', sku: 'ERP-A', quantity: 2, unitPriceHT: 100, discountPct: 0, vatRate: 19, netHT: 200 }],
  ...over,
}) as unknown as Doc;

const pdf = new DocumentPdfService();

describe('Langue des documents : règles de choix', () => {
  it('reconnaît exactement fr, en et es', () => {
    expect(DOC_LANGS).toEqual(['fr', 'en', 'es']);
    for (const l of DOC_LANGS) expect(isDocLang(l)).toBe(true);
    for (const bad of ['de', 'FR', '', null, undefined, 3, {}]) expect(isDocLang(bad)).toBe(false);
  });

  it('prend la langue demandée, sinon celle de la société, sinon le français', () => {
    expect(resolveDocLang('en', 'es')).toBe('en');
    expect(resolveDocLang(undefined, 'es')).toBe('es');
    expect(resolveDocLang(null, 'en')).toBe('en');
    expect(resolveDocLang('de', 'es')).toBe('es'); // une langue inconnue n'est jamais utilisée
    expect(resolveDocLang('de', 'xx')).toBe(DEFAULT_DOC_LANG);
    expect(resolveDocLang()).toBe('fr');
  });
});

describe('Libellés : rien ne manque et le français ne change pas', () => {
  it('le français garde les noms de documents de DOC_META (les documents français ne changent pas)', () => {
    for (const t of DOCUMENT_TYPES) expect(DOC_TYPE_LABELS.fr[t]).toBe(DOC_META[t].label);
  });

  it('chaque langue nomme chaque type de document', () => {
    for (const l of DOC_LANGS) for (const t of DOCUMENT_TYPES) expect(docTypeLabel(t, l).trim().length).toBeGreaterThan(2);
  });

  it('chaque langue définit chaque libellé imprimé', () => {
    const keys = Object.keys(PDF_LABELS.fr);
    for (const l of DOC_LANGS) {
      expect(Object.keys(PDF_LABELS[l]).sort()).toEqual([...keys].sort());
      for (const [k, v] of Object.entries(PDF_LABELS[l])) {
        if (k === 'qr') for (const q of Object.values(v as Record<string, string>)) expect(String(q).trim()).not.toBe('');
        else if (typeof v === 'function') expect(String((v as (...a: unknown[]) => string)('7', 3)).trim()).not.toBe('');
        else expect(String(v).trim()).not.toBe('');
      }
    }
  });

  it('l’anglais et l’espagnol ne recopient pas le français (hors mots identiques)', () => {
    const SAME = new Set(['date', 'phone']); // « Date » existe en français et en anglais ; « Tel » n'est pas « Tél »
    for (const l of ['en', 'es'] as const) {
      for (const [k, v] of Object.entries(PDF_LABELS[l])) {
        if (typeof v !== 'string' || SAME.has(k)) continue;
        expect([l, k, v === (PDF_LABELS.fr as unknown as Record<string, unknown>)[k]]).toEqual([l, k, false]);
      }
    }
  });
});

describe('QR code : texte lu par n’importe quel lecteur', () => {
  it('en français, le texte est celui d’avant l’ajout des langues', () => {
    const text = pdf.qrPayload(company, doc({ ttnReference: 'TTN-1' }), 'fr');
    expect(text).toBe(
      [
        'Inovexa',
        'MF: 1234567X/A/M/000',
        'Facture: FA-2026-00012',
        'Date: 15/03/2026',
        'Client: Client Histo',
        'MF client: 7654321B/A/M/000',
        'Total HT: 200,000 TND',
        'TVA: 38,000 TND',
        'Total TTC: 238,000 TND',
        'Net a payer: 239,000 TND',
        'Ref. TTN: TTN-1',
      ].join('\n'),
    );
  });

  it('en anglais et en espagnol, les libellés suivent la langue', () => {
    const en = pdf.qrPayload(company, doc(), 'en');
    expect(en).toContain('Invoice: FA-2026-00012');
    expect(en).toContain('Customer: Client Histo');
    expect(en).toContain('Total incl. VAT: 238,000 TND');
    expect(en).toContain('Net to pay: 239,000 TND');
    expect(en).not.toContain('Net a payer');
    const es = pdf.qrPayload(company, doc({ number: null }), 'es');
    expect(es).toContain('Factura: BORRADOR');
    expect(es).toContain('Cliente: Client Histo');
    expect(es).toContain('Total con IVA: 238,000 TND');
  });

  it('un document d’achat nomme le fournisseur', () => {
    const supplier = doc({ type: 'supplier_invoice', partyType: 'supplier', partyName: 'Fournisseur A' });
    expect(pdf.qrPayload(company, supplier, 'en')).toContain('Supplier: Fournisseur A');
    expect(pdf.qrPayload(company, supplier, 'es')).toContain('Proveedor: Fournisseur A');
    expect(pdf.qrPayload(company, supplier, 'fr')).toContain('Fournisseur: Fournisseur A');
  });
});

describe('PDF : les libellés imprimés suivent la langue', () => {
  it('facture en français : libellés et montant en lettres', async () => {
    const t = pdfText(await pdf.render(company, doc(), 'fr'));
    for (const s of ['FACTURE', 'ÉMETTEUR', 'CLIENT', 'Désignation', 'Total HT', 'Total TVA', 'Total TTC', 'Droit de timbre', 'Net à payer', 'DÉTAIL TVA', 'Échéance : 14/04/2026', 'Page 1 / 1', 'Arrêtée la présente facture à la somme de : deux cent trente-neuf dinars', 'Coordonnées bancaires (BIAT) : 08 006 0123']) {
      expect(t).toContain(s);
    }
  });

  it('facture en anglais : libellés anglais, aucun libellé français, pas de montant en lettres', async () => {
    const t = pdfText(await pdf.render(company, doc(), 'en'));
    for (const s of ['INVOICE', 'ISSUER', 'CUSTOMER', 'Description', 'Unit price', 'Total excl. VAT', 'Total VAT', 'Total incl. VAT', 'Stamp duty', 'Net to pay', 'VAT DETAIL', 'Due date: 14/04/2026', 'Page 1 / 1', 'Bank details (BIAT): 08 006 0123']) {
      expect(t).toContain(s);
    }
    for (const s of ['FACTURE', 'ÉMETTEUR', 'Désignation', 'Net à payer', 'Arrêtée', 'Échéance', 'Coordonnées']) expect(t).not.toContain(s);
  });

  it('facture en espagnol : libellés espagnols, aucun libellé français, pas de montant en lettres', async () => {
    const t = pdfText(await pdf.render(company, doc(), 'es'));
    for (const s of ['FACTURA', 'EMISOR', 'CLIENTE', 'Descripción', 'Importe neto', 'Base imponible', 'Total IVA', 'Total con IVA', 'Neto a pagar', 'DETALLE DE IVA', 'Vencimiento: 14/04/2026', 'Página 1 / 1', 'Datos bancarios (BIAT): 08 006 0123']) {
      expect(t).toContain(s);
    }
    for (const s of ['FACTURE', 'ÉMETTEUR', 'Désignation', 'Net à payer', 'Arrêtée', 'Échéance']) expect(t).not.toContain(s);
  });

  it('sans langue demandée, la langue des documents de la société s’applique', async () => {
    const en = pdfText(await pdf.render({ ...company, documentLanguage: 'en' }, doc()));
    expect(en).toContain('INVOICE');
    expect(en).toContain('Net to pay');
    const es = pdfText(await pdf.render({ ...company, documentLanguage: 'es' }, doc()));
    expect(es).toContain('FACTURA');
    // une société sans réglage (ancienne fiche) ou avec une valeur inconnue reste en français
    expect(pdfText(await pdf.render({ ...company, documentLanguage: undefined }, doc()))).toContain('FACTURE');
    expect(pdfText(await pdf.render({ ...company, documentLanguage: 'zz' }, doc()))).toContain('FACTURE');
  });

  it('la langue demandée au téléchargement l’emporte sur celle de la société', async () => {
    const t = pdfText(await pdf.render({ ...company, documentLanguage: 'es' }, doc(), 'en'));
    expect(t).toContain('INVOICE');
    expect(t).not.toContain('FACTURA');
  });

  it('devis, avoir et brouillon portent leurs propres libellés', async () => {
    const quote = doc({ type: 'quote', typeLabel: 'Devis', number: 'DV-2026-00003', dueDate: null, validUntil: '2026-04-30', lockedAt: new Date() });
    expect(pdfText(await pdf.render(company, quote, 'fr'))).toContain("Valable jusqu'au : 30/04/2026");
    expect(pdfText(await pdf.render(company, quote, 'en'))).toContain('Valid until: 30/04/2026');
    expect(pdfText(await pdf.render(company, quote, 'es'))).toContain('Válido hasta: 30/04/2026');

    const credit = doc({ type: 'credit_note', typeLabel: 'Avoir', number: 'AV-2026-00001', dueDate: null, sources: [{ id: 1, type: 'invoice', number: 'FA-2026-00001' }] });
    const cEn = pdfText(await pdf.render(company, credit, 'en'));
    expect(cEn).toContain('CREDIT NOTE');
    expect(cEn).toContain('Net to refund / apply');
    expect(cEn).toContain('Invoice: FA-2026-00001');
    expect(pdfText(await pdf.render(company, credit, 'es'))).toContain('Neto a reembolsar / aplicar');
    expect(pdfText(await pdf.render(company, credit, 'fr'))).toContain('Net à rembourser / imputer');

    const draft = doc({ number: null, lockedAt: null });
    expect(pdfText(await pdf.render(company, draft, 'fr'))).toContain('BROUILLON');
    expect(pdfText(await pdf.render(company, draft, 'en'))).toContain('DRAFT');
    expect(pdfText(await pdf.render(company, draft, 'es'))).toContain('BORRADOR');
  });

  it('achat : le cadre de la société et celui du fournisseur suivent la langue', async () => {
    const po = doc({ type: 'purchase_order', typeLabel: 'Bon de commande', partyType: 'supplier', partyName: 'Fournisseur A', dueDate: null });
    const en = pdfText(await pdf.render(company, po, 'en'));
    expect(en).toContain('PURCHASE ORDER');
    expect(en).toContain('COMPANY');
    expect(en).toContain('SUPPLIER');
    const es = pdfText(await pdf.render(company, po, 'es'));
    expect(es).toContain('ORDEN DE COMPRA');
    expect(es).toContain('PROVEEDOR');
  });

  it('la facture électronique validée porte la mention TTN dans la langue demandée', async () => {
    const withTtn = doc({ ttnReference: 'TTN-2026-ABC123' });
    expect(pdfText(await pdf.render(company, withTtn, 'fr'))).toContain('Réf. TTN : TTN-2026-ABC123');
    expect(pdfText(await pdf.render(company, withTtn, 'en'))).toContain('TTN ref.: TTN-2026-ABC123');
    expect(pdfText(await pdf.render(company, withTtn, 'es'))).toContain('Ref. TTN: TTN-2026-ABC123');
  });

  it('les montants, les taux et les mentions saisies ne sont jamais traduits', async () => {
    const custom = doc({ notes: 'Merci pour votre confiance', footer: 'Pied de page libre' });
    for (const l of DOC_LANGS) {
      const t = pdfText(await pdf.render(company, custom, l));
      for (const s of ['239,000', '238,000', '200,000', '19 %', 'Merci pour votre confiance', 'Pied de page libre', 'Imprimante', 'Client Histo', '15/03/2026']) expect(t).toContain(s);
    }
  });

  it('un PDF valide sort dans chaque langue', async () => {
    for (const l of DOC_LANGS) {
      const buf = await pdf.render(company, doc(), l);
      expect(buf.subarray(0, 5).toString()).toBe('%PDF-');
      expect(buf.length).toBeGreaterThan(3000);
    }
  });
});
