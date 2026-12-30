import PDFDocument = require('pdfkit');
import { DocumentPdfService, HEADER_GAP } from '../../src/modules/documents/document-pdf.service';
import { DOCUMENT_TYPES } from '../../src/modules/documents/entities/document.entity';
import { inflatedStreams } from './helpers/pdf-streams';

/**
 * Mise en page des documents PDF (facture, devis, bon de livraison, avoir, bon de commande…) :
 *  - l'en-tête (logo, QR code, bloc du document) ne doit pas coller au contenu (cadres société / client) ;
 *  - le montant de la bande bleue « Net à payer » ne doit pas toucher le bord de la bande ;
 *  - l'échéancier, les coordonnées bancaires et les notes s'impriment sous le bloc des totaux, jamais à côté ni par-dessus.
 * Les distances sont LUES DANS LE PDF produit, pas déduites du code : si quelqu'un resserre l'espace, ou si une version de la bibliothèque
 * PDF change le dessin, ces tests le disent.
 */

const PAGE_H = 841.89;

/** Flux de dessin (décompressé) de la première page : le premier flux qui contient du texte (« BT … Tf »). */
function firstPageContent(buf: Buffer): string {
  const content = inflatedStreams(buf).find((c) => /\bBT\b[\s\S]*\bTf\b/.test(c));
  if (!content) throw new Error('Aucun flux de page dans le PDF');
  return content;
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

/** Un texte de la première page : où il commence et où il finit (largeur mesurée avec la police du PDF), et sa ligne de base. */
interface TextRun {
  text: string;
  /** Bord gauche et bord droit, en points depuis la gauche de la page. */
  left: number;
  right: number;
  /** Ligne de base, en points depuis le haut de la page. */
  baseline: number;
  size: number;
}

const measure = new PDFDocument();

/**
 * Tous les textes de la première page. Chacun est un bloc « 1 0 0 1 x y Tm /Fn taille Tf [chaînes] TJ » : le nom de la police (Fn) est relié à
 * sa police de base (Helvetica, Helvetica-Bold) par le dictionnaire des ressources du PDF, et la largeur est mesurée par PDFKit avec cette
 * police, comme l'a fait le service pour aligner à droite.
 */
function textRuns(pdf: Buffer): TextRun[] {
  const raw = pdf.toString('latin1');
  const baseFont = new Map<string, string>();
  for (const f of raw.matchAll(/\/(F\d+) (\d+) 0 R/g)) {
    const base = new RegExp(`\\n${f[2]} 0 obj\\n<<\\n/Type /Font\\n/BaseFont /([A-Za-z-]+)`).exec(raw);
    if (base) baseFont.set(f[1], base[1]);
  }
  const runs: TextRun[] = [];
  const block = /1 0 0 1 ([\d.]+) ([\d.]+) Tm\s+\/(F\d+) ([\d.]+) Tf\s+(?:\[((?:<[0-9A-Fa-f]*>|[-\d.\s])*)\]\s*TJ|<([0-9A-Fa-f]+)>\s*Tj)/g;
  for (const m of firstPageContent(pdf).matchAll(block)) {
    const chunks = m[5] !== undefined ? [...m[5].matchAll(/<([0-9A-Fa-f]*)>/g)].map((h) => h[1]) : [m[6]];
    const text = chunks.map((h) => Buffer.from(h, 'hex').toString('latin1')).join('');
    const size = Number(m[4]);
    const left = Number(m[1]);
    const width = measure.font(baseFont.get(m[3]) ?? 'Helvetica').fontSize(size).widthOfString(text);
    runs.push({ text, left, right: left + width, baseline: PAGE_H - Number(m[2]), size });
  }
  return runs;
}

/** La bande bleue « Net à payer » (rectangle de 236 × 24 points) : ses bords, depuis la gauche et depuis le haut de la page, en points. */
function netBand(pdf: Buffer) {
  const m = /([\d.]+) ([\d.]+) 236 24 re/.exec(firstPageContent(pdf));
  if (!m) throw new Error('Aucune bande « Net à payer » dans le PDF');
  return { left: Number(m[1]), right: Number(m[1]) + 236, top: Number(m[2]), bottom: Number(m[2]) + 24 };
}

/**
 * Couples de textes dont les rectangles se recouvrent. Le rectangle d'un texte va de 0,75 × la taille au-dessus de sa ligne de base à
 * 0,2 × la taille au-dessous ; un recouvrement de moins d'un demi-point ne compte pas.
 */
function overlaps(runs: TextRun[]): string[] {
  const box = (r: TextRun) => ({ l: r.left, r: r.right, t: r.baseline - 0.75 * r.size, b: r.baseline + 0.2 * r.size });
  const found: string[] = [];
  runs.forEach((a, i) =>
    runs.slice(i + 1).forEach((c) => {
      const p = box(a);
      const q = box(c);
      if (p.l < q.r - 0.5 && q.l < p.r - 0.5 && p.t < q.b - 0.5 && q.t < p.b - 0.5) found.push(`« ${a.text} » recouvre « ${c.text} »`);
    }),
  );
  return found;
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
  it('l’espace est d’au moins 56 points, soit environ 20 mm (12 avant la v18.5, 28 en v18.5 : le propriétaire a choisi 56 sur un exemple visuel)', () => {
    expect(HEADER_GAP).toBeGreaterThanOrEqual(56);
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

describe('PDF des documents : bande bleue « Net à payer »', () => {
  /** Les deux textes de la bande, de gauche à droite : le libellé, puis le montant. */
  const bandTexts = (buf: Buffer) => {
    const band = netBand(buf);
    const texts = textRuns(buf)
      .filter((r) => r.baseline > band.top && r.baseline < band.bottom)
      .sort((a, b) => a.left - b.left);
    return { band, texts };
  };

  it.each(['fr', 'en', 'es'] as const)('en %s : le libellé et le montant sont chacun à 6 points du bord de la bande', async (lang) => {
    const { band, texts } = bandTexts(await service.render(company, doc(), lang));
    expect(texts).toHaveLength(2); // précondition : le libellé et le montant, rien d'autre (le test ne tourne pas à vide)
    expect(texts[1].text).toBe('239,000 TND');
    expect(texts[0].left - band.left).toBeCloseTo(6, 1);
    expect(band.right - texts[1].right).toBeCloseTo(6, 1); // le montant finissait sur le bord de la bande jusqu'à la v18.6
  });

  it('un montant très long reste sur une seule ligne, entre le libellé et la marge de droite (avoir en espagnol, dinar koweïtien)', async () => {
    const { band, texts } = bandTexts(await service.render(company, doc({ type: 'credit_note', currency: 'KWD', netToPay: 123456789012.345 }), 'es'));
    expect(texts).toHaveLength(2);
    const [label, amount] = texts;
    expect(amount.text).toBe('123 456 789 012,345 KWD'); // une seule ligne : un montant coupé en deux donnerait trois textes dans la bande
    expect(amount.size).toBeLessThan(10); // précondition : la taille est bien réduite pour que le montant tienne
    expect(amount.size).toBeGreaterThanOrEqual(7);
    expect(amount.left).toBeGreaterThanOrEqual(label.right + 8 - 0.01);
    expect(band.right - amount.right).toBeCloseTo(6, 1);
    expect(amount.baseline).toBeCloseTo(label.baseline, 1); // même ligne de base que le libellé, malgré la taille réduite
  });
});

describe('PDF des documents : échéancier, coordonnées bancaires et notes sous le bloc des totaux', () => {
  const bankCompany = { ...company, bankName: 'BIAT', bankAccount: 'RIB-ESSAI-0123' } as unknown as Company;
  const NOTES = 'NOTE-ESSAI : paiement à trente jours ; en cas de retard, pénalités au taux légal et indemnité forfaitaire de recouvrement ; les marchandises restent la propriété du vendeur jusqu’au paiement intégral.';
  const installments = [{ dueDate: '2027-02-10', amount: 80 }, { dueDate: '2027-03-10', amount: 80 }, { dueDate: '2027-04-10', amount: 79 }];
  // Le montant en lettres n'est imprimé qu'en français : ailleurs (et en français quand la devise n'a pas de nom connu), rien ne séparait ces
  // lignes du bloc des totaux, et elles passaient à côté de lui, voire par-dessus « Droit de timbre » ou « Total TTC ».
  const cases: Array<[string, 'fr' | 'en' | 'es', string | undefined]> = [
    ['fr avec le montant en lettres', 'fr', 'deux cent trente-neuf dinars'],
    ['fr sans le montant en lettres', 'fr', undefined],
    ['en', 'en', undefined],
    ['es', 'es', undefined],
  ];
  const render = (lang: 'fr' | 'en' | 'es', amountInWords: string | undefined) =>
    service.render(bankCompany, doc({ amountInWords, installments, notes: NOTES }), lang);

  it.each(cases)('%s : l’échéancier, la banque et les notes commencent sous la bande « Net à payer »', async (_name, lang, words) => {
    const buf = await render(lang, words);
    const band = netBand(buf);
    const found = textRuns(buf).filter((r) => /10\/02\/2027|RIB-ESSAI-0123|NOTE-ESSAI/.test(r.text));
    expect(found).toHaveLength(3); // précondition : les trois textes sont imprimés (le test ne tourne pas à vide)
    for (const r of found) expect(r.baseline - r.size).toBeGreaterThanOrEqual(band.bottom);
  });

  it.each(cases)('%s : aucun texte n’en recouvre un autre', async (_name, lang, words) => {
    const runs = textRuns(await render(lang, words));
    expect(runs.length).toBeGreaterThan(40); // précondition : la page est bien lue
    expect(overlaps(runs)).toEqual([]);
  });

  it('un bon de commande (pas de bande « Net à payer ») : les notes sont sous les totaux et ne recouvrent rien', async () => {
    const buf = await service.render(bankCompany, doc({ type: 'purchase_order', partyType: 'supplier', notes: NOTES }), 'en');
    const runs = textRuns(buf);
    const totals = runs.filter((r) => /^(Stamp duty|Total incl\. VAT)$/.test(r.text));
    const notes = runs.filter((r) => /NOTE-ESSAI/.test(r.text));
    expect(totals).toHaveLength(2);
    expect(notes).toHaveLength(1);
    expect(notes[0].baseline - notes[0].size).toBeGreaterThanOrEqual(Math.max(...totals.map((r) => r.baseline)));
    expect(overlaps(runs)).toEqual([]);
  });
});
