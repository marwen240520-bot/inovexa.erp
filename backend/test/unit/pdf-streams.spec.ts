import { deflateSync } from 'zlib';
import { DocumentPdfService } from '../../src/modules/documents/document-pdf.service';
import { inflatedStreams, pdfStreams } from './helpers/pdf-streams';

/**
 * Lecture des flux d'un PDF dans les tests (texte imprimé, mise en page). Le cas qui a déjà fait échouer deux tests « au hasard » :
 * un flux compressé dont le dernier octet est 0x0D (la somme de contrôle Adler-32 finit ainsi une fois sur 256).
 */

const pdfWith = (...payloads: Buffer[]) =>
  Buffer.concat([
    Buffer.from('%PDF-1.3\n'),
    ...payloads.flatMap((p, i) => [Buffer.from(`${i + 1} 0 obj\n<< /Length ${p.length} >>\nstream\n`), p, Buffer.from('\nendstream\nendobj\n')]),
    Buffer.from('%%EOF\n'),
  ]);

/** Premier texte « aaaa… » dont la version compressée se termine par l'octet 0x0D. */
function compressedEndingWithCr(): { text: string; z: Buffer } {
  for (let n = 1; n < 5000; n++) {
    const text = 'a'.repeat(n);
    const z = deflateSync(Buffer.from(text));
    if (z[z.length - 1] === 0x0d) return { text, z };
  }
  throw new Error('aucun flux compressé ne se termine par 0x0D dans la plage essayée');
}

describe('Lecture des flux d’un PDF (aide des tests)', () => {
  it('rend chaque flux dans l’ordre, sans les mots-clés ni les sauts de ligne qui les entourent', () => {
    expect(pdfStreams(pdfWith(Buffer.from('abc'), Buffer.from('défi', 'latin1')))).toEqual(['abc', 'défi']);
  });

  it('garde l’octet 0x0D qui termine les données d’un flux (il n’est pas un saut de ligne)', () => {
    expect(pdfStreams(pdfWith(Buffer.from([0x61, 0x62, 0x0d])))).toEqual(['ab\r']);
  });

  it('décompresse un flux compressé dont la somme de contrôle se termine par 0x0D', () => {
    const { text, z } = compressedEndingWithCr();
    expect(inflatedStreams(pdfWith(z))).toEqual([text]);
  });

  it('ignore un flux non compressé et ne dit rien d’un PDF sans flux', () => {
    expect(inflatedStreams(pdfWith(Buffer.from('/Title (essai)')))).toEqual([]);
    expect(pdfStreams(Buffer.from('%PDF-1.3\n%%EOF\n'))).toEqual([]);
  });

  it('lit tous les flux d’une vraie facture dans les trois langues', async () => {
    const service = new DocumentPdfService();
    const company = { legalName: 'Société Test SARL', tradeName: 'Inovexa', taxId: '1234567X/A/M/000', countryCode: 'TN', documentLanguage: 'fr' };
    const doc = {
      id: 1, type: 'invoice', number: 'FA-2026-00001', status: 'validated', lockedAt: new Date(), issueDate: '2026-12-15', currency: 'TND', partyType: 'client',
      partyName: 'Client', globalDiscountPct: 0, subtotalHT: 100, discountTotal: 0, totalHT: 100, vatBreakdown: [{ rate: 19, baseHT: 100, vatAmount: 19 }],
      totalVat: 19, totalTTC: 119, stampDuty: 1, withholdingRate: 0, withholdingAmount: 0, netToPay: 120, notes: null, installments: [], sources: [], ttnReference: null,
      lines: [{ description: 'Article', quantity: 1, unitPriceHT: 100, discountPct: 0, vatRate: 19, netHT: 100 }],
    };
    for (const lang of ['fr', 'en', 'es'] as const) {
      const pdf = await service.render(company as never, doc as never, lang);
      // Tous les flux compressés se décompressent : aucun n'est lu tronqué (c'est ce qui manquait quand le texte « disparaissait »).
      const compressed = pdfStreams(pdf).filter((data) => data.startsWith('x'));
      expect(compressed.length).toBeGreaterThan(0);
      expect(inflatedStreams(pdf)).toHaveLength(compressed.length);
    }
  });
});
