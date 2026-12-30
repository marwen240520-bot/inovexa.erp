import { inflateSync } from 'zlib';
import { DocumentPdfService, HEADER_GAP } from '../../src/modules/documents/document-pdf.service';
import { DOCUMENT_TYPES } from '../../src/modules/documents/entities/document.entity';

/**
 * Mise en page des documents PDF (facture, devis, bon de livraison, avoir, bon de commande…) : l'en-tête (logo, QR code, bloc du document)
 * ne doit pas coller au contenu (cadres société / client). Les distances sont LUES DANS LE PDF produit, pas déduites du code :
 * si quelqu'un resserre l'espace, ou si une version de la bibliothèque PDF change le dessin, ce test le dit.
 */

const PAGE_H = 841.89;

/** Flux de dessin (décompressé) de la première page : le premier flux qui contient du texte (« BT … Tf »). */
function firstPageContent(buf: Buffer): string {
  const raw = buf.toString('latin1');
  const streams = /stream\r?\n([\s\S]*?)\r?\nendstream/g;
  for (let m = streams.exec(raw); m; m = streams.exec(raw)) {
    let content: string;
    try {
      content = inflateSync(Buffer.from(m[1], 'latin1')).toString('latin1');
    } catch {
      continue; // flux non compressé (métadonnées)
    }
    if (/\bBT\b[\s\S]*\bTf\b/.test(content)) return content;
  }
  throw new Error('Aucun flux de page dans le PDF');
}

interface Layout {
  /** Bas de l'image la plus basse de l'en-tête (logo, QR code), en points depuis le haut de la page. */
  imagesBottom: number;
  /** Ligne de base du texte le plus bas au-dessus des cadres (bloc du document, légende du QR code). */
  textBaseline: number;
  /** Haut du premier cadre (société), en points depuis le haut de la page. */
  boxTop: number;
}

/**
 * Lit la mise en page de la première page.
 *  - images : « q w 0 0 -h x y cm /In Do Q » où y est le bord bas (le dessin est retourné : l'origine est en haut) ;
 *  - premier cadre : premier tracé « x y m » (le coin arrondi de départ) ;
 *  - texte : « 1 0 0 1 x y Tm » dans un repère remis à l'endroit (y compté depuis le bas de la page).
 */
function layoutOf(pdf: Buffer): Layout {
  const content = firstPageContent(pdf);
  const box = /\n([\d.]+) ([\d.]+) m\n/.exec(content);
  if (!box) throw new Error('Aucun cadre dans le PDF');
  const boxTop = Number(box[2]);
  const imagesBottom = Math.max(...[...content.matchAll(/q\s+[\d.]+ 0 0 -[\d.]+ [\d.]+ ([\d.]+) cm\s+\/I\d+ Do/g)].map((m) => Number(m[1])));
  const baselines = [...content.matchAll(/1 0 0 1 [\d.]+ ([\d.]+) Tm/g)].map((m) => PAGE_H - Number(m[1])).filter((y) => y < boxTop);
  return { imagesBottom, textBaseline: Math.max(...baselines), boxTop };
}

type Company = Parameters<DocumentPdfService['qrPayload']>[0];
type Doc = Parameters<DocumentPdfService['qrPayload']>[1];
type Row = Record<string, unknown>;

const company = {
  legalName: 'Société Test SARL', tradeName: 'Inovexa', taxId: '1234567X/A/M/000', countryCode: 'TN', address: '12 rue de Carthage', city: 'Tunis',
  phone: '71000000', email: 'contact@test.tn', documentLanguage: 'fr',
} as unknown as Company;

const doc = (over: Row = {}): Doc => ({
  id: 5, type: 'invoice', number: 'FA-2026-00012', status: 'validated', lockedAt: new Date(), issueDate: '2026-12-15', dueDate: '2027-01-14', currency: 'TND',
  partyType: 'client', partyName: 'Client Histo', partyTaxId: '7654321B/A/M/000', partyAddress: '5 avenue Habib Bourguiba', amountInWords: 'deux cent trente-neuf dinars',
  globalDiscountPct: 0, subtotalHT: 200, discountTotal: 0, totalHT: 200, vatBreakdown: [{ rate: 19, baseHT: 200, vatAmount: 38 }], totalVat: 38, totalTTC: 238,
  stampDuty: 1, withholdingRate: 0, withholdingAmount: 0, netToPay: 239, notes: null, installments: [], sources: [], ttnReference: null,
  lines: [{ description: 'Imprimante', sku: 'ERP-A', quantity: 2, unitPriceHT: 100, discountPct: 0, vatRate: 19, netHT: 200 }],
  ...over,
}) as unknown as Doc;

const service = new DocumentPdfService();

describe('PDF des documents : espace entre l’en-tête et le contenu', () => {
  it('l’espace est d’au moins 24 points (il était de 12 : l’en-tête touchait presque le contenu)', () => {
    expect(HEADER_GAP).toBeGreaterThanOrEqual(24);
  });

  it.each(['fr', 'en', 'es'] as const)('facture en %s : le premier cadre commence au moins HEADER_GAP sous le logo et le QR code', async (lang) => {
    const layout = layoutOf(await service.render(company, doc(), lang));
    expect(layout.imagesBottom).toBeGreaterThan(100); // le logo et le QR code sont bien dessinés : le test ne tourne pas à vide
    expect(layout.boxTop - layout.imagesBottom).toBeGreaterThanOrEqual(HEADER_GAP - 0.01);
    expect(layout.boxTop - layout.textBaseline).toBeGreaterThanOrEqual(HEADER_GAP);
  });

  it('chaque type de document (vente et achat) a le même espace', async () => {
    for (const type of DOCUMENT_TYPES) {
      const supplier = ['supplier_invoice', 'purchase_order', 'goods_receipt', 'supplier_credit_note'].includes(type);
      const layout = layoutOf(await service.render(company, doc({ type, partyType: supplier ? 'supplier' : 'client' }), 'fr'));
      expect(layout.boxTop - layout.imagesBottom).toBeGreaterThanOrEqual(HEADER_GAP - 0.01);
    }
  });

  it('quand le bloc du document est plus haut que le logo (référence, documents sources), l’espace se compte depuis son dernier texte', async () => {
    const sources = Array.from({ length: 9 }, (_, i) => ({ id: i, type: 'delivery_note', number: `BL-2026-0000${i + 1}` }));
    const layout = layoutOf(await service.render(company, doc({ externalRef: 'REF-CLIENT-42', sources }), 'fr'));
    expect(layout.textBaseline).toBeGreaterThan(layout.imagesBottom); // précondition : c'est bien le texte qui est le plus bas
    expect(layout.boxTop - layout.textBaseline).toBeGreaterThanOrEqual(HEADER_GAP);
  });

  it('le brouillon (sans numéro) a le même espace que la facture validée', async () => {
    const draft = layoutOf(await service.render(company, doc({ number: null, lockedAt: null, status: 'draft' }), 'fr'));
    const final = layoutOf(await service.render(company, doc(), 'fr'));
    expect(draft.boxTop - draft.imagesBottom).toBeCloseTo(final.boxTop - final.imagesBottom, 2);
  });
});
