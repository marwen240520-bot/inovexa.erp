import { Injectable } from '@nestjs/common';
import * as fs from 'fs';
import * as path from 'path';
import PDFDocument = require('pdfkit');
import * as QRCode from 'qrcode';
import { Company } from '../company/company.entity';
import { currencyDecimals, taxIdShortLabel } from '../../common/countries';
import { DOC_META } from './documents.types';
import { DocumentType } from './entities/document.entity';
import { DocLang, PDF_LABELS, PdfLabels, docTypeLabel, resolveDocLang } from './pdf-labels';

const PAGE = { w: 595.28, h: 841.89, margin: 40 };
const CONTENT_W = PAGE.w - PAGE.margin * 2;
const INK = '#1f2937';
const MUTED = '#6b7280';
const LINE = '#d1d5db';
const ACCENT = '#1d4ed8';
/** Cadre maximal du logo dans l'en-tête (le logo garde ses proportions) : agrandir ces valeurs pour un logo plus grand. */
const LOGO_MAX = { w: 150, h: 80 };
/** Taille du QR code imprimé au centre de l'en-tête, entre le logo et le bloc du document. */
const QR_SIZE = 62;
/**
 * Espace (en points, 1 pt = 1/72 pouce) entre le bas de l'en-tête (logo, QR code, bloc du document : le plus bas des trois) et les cadres
 * société / client qui ouvrent le contenu. Il était de 12 pt, trop serré : l'en-tête touchait presque le contenu ; 28 pt en v18.5 ; 56 pt
 * (environ 20 mm) depuis la v18.7, option D choisie par le propriétaire du produit sur un exemple visuel (30 décembre 2026). Valable pour
 * tous les documents (facture, devis, bon de livraison, avoir, bon de commande…), qui partagent cette mise en page.
 */
export const HEADER_GAP = 56;

/** Les polices PDF standard ne couvrent que le latin : tout autre caractère est remplacé pour éviter un texte illisible. */
const clean = (s: unknown) =>
  String(s ?? '').replace(/[^\x09\x0A\x0D\x20-\x7E -ÿ‘’“”–—…€]/g, '?');

/** 1234.5 -> « 1 234,500 » (espace insécable remplacé par une espace simple, absente de la police). */
export function formatAmount(n: number | null | undefined, decimals = 3): string {
  const v = Number(n) || 0;
  const [int, dec] = Math.abs(v).toFixed(decimals).split('.');
  const spaced = int.replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
  return `${v < 0 ? '-' : ''}${spaced}${dec ? ',' + dec : ''}`;
}

const formatQty = (n: number) => {
  const s = Number(n).toFixed(3).replace(/\.?0+$/, '');
  return s.replace('.', ',');
};

const formatDate = (d: string | Date | null | undefined) => {
  if (!d) return '';
  const s = typeof d === 'string' ? d.slice(0, 10) : d.toISOString().slice(0, 10);
  const [y, m, day] = s.split('-');
  return `${day}/${m}/${y}`;
};

/** Nom affiché de la société : nom commercial, sinon raison sociale. */
function companyName(company: Company): string {
  return String(company.tradeName || company.legalName || '').trim();
}

/** Adresse complète sur une ligne : rue, code postal + ville, pays (hors Tunisie). */
function companyAddress(company: Company): string {
  const cityLine = [company.postalCode, company.city].filter(Boolean).join(' ');
  const country = company.country && company.country.trim().toLowerCase() !== 'tunisie' ? company.country : '';
  return [company.address, cityLine, country].map((v) => String(v || '').trim()).filter(Boolean).join(', ');
}

/** Logo par défaut des documents (backend/resources/brand/logo.png) quand la société n'a pas chargé le sien. */
let defaultLogo: Buffer | null | undefined;
function brandLogo(): Buffer | null {
  if (defaultLogo !== undefined) return defaultLogo;
  const candidates = [
    path.resolve(process.cwd(), 'resources/brand/logo.png'),
    path.resolve(__dirname, '../../../resources/brand/logo.png'), // src/modules/documents (ts-node)
    path.resolve(__dirname, '../../../../resources/brand/logo.png'), // dist/src/modules/documents
  ];
  defaultLogo = null;
  for (const c of candidates) {
    try { if (fs.existsSync(c)) { defaultLogo = fs.readFileSync(c); break; } } catch { /* suivant */ }
  }
  return defaultLogo;
}

/** Hauteur réellement dessinée d'un logo ajusté au cadre LOGO_MAX (même calcul que l'option `fit` de PDFKit). */
function fittedLogoHeight(pdf: PDFKit.PDFDocument, logo: Buffer): number {
  try {
    const img = (pdf as unknown as { openImage(src: Buffer): { width: number; height: number; orientation?: number } }).openImage(logo);
    const [w, h] = (img.orientation ?? 1) > 4 ? [img.height, img.width] : [img.width, img.height];
    return w / h > LOGO_MAX.w / LOGO_MAX.h ? LOGO_MAX.w * (h / w) : LOGO_MAX.h;
  } catch {
    return LOGO_MAX.h;
  }
}

@Injectable()
export class DocumentPdfService {
  /**
   * Génère le PDF d'un document commercial (le « document » est le résultat de DocumentsService.get).
   * `lang` : langue demandée pour ce PDF ; sinon la langue des documents de la société (Paramètres › Société), sinon le français.
   */
  async render(company: Company, doc: any, lang?: DocLang | string | null): Promise<Buffer> {
    const language = resolveDocLang(lang, company.documentLanguage);
    const typeLabel = docTypeLabel(doc.type as DocumentType, language);
    // Le QR code est préparé avant le dessin (la génération est asynchrone) ; en cas d'échec, le PDF sort sans QR.
    let qr: Buffer | null = null;
    try {
      qr = await QRCode.toBuffer(this.qrPayload(company, doc, language), { type: 'png', errorCorrectionLevel: 'M', margin: 0, width: 240 });
    } catch {
      qr = null;
    }
    return new Promise((resolve, reject) => {
      // Auteur fixe : le nom de l'utilisateur / de la société n'apparaît plus, même dans les propriétés du fichier.
      const pdf = new PDFDocument({ size: 'A4', margins: { top: PAGE.margin, left: PAGE.margin, right: PAGE.margin, bottom: 92 }, bufferPages: true, info: { Title: `${typeLabel} ${doc.number || ''}`.trim(), Author: 'Inovexa ERP' } });
      const chunks: Buffer[] = [];
      pdf.on('data', (c: Buffer) => chunks.push(c));
      pdf.on('end', () => resolve(Buffer.concat(chunks)));
      pdf.on('error', reject);
      try {
        this.draw(pdf, company, doc, qr, language);
        pdf.end();
      } catch (e) {
        reject(e);
      }
    });
  }

  /**
   * Contenu du QR code : identification du document (émetteur, numéro, date, tiers, montants, réf. TTN).
   * Lisible par n'importe quel lecteur de QR (texte UTF-8), sans dépendre d'un service en ligne.
   */
  qrPayload(company: Company, doc: any, lang?: DocLang | string | null): string {
    const language = resolveDocLang(lang, company.documentLanguage);
    const Q = PDF_LABELS[language].qr;
    const meta = DOC_META[doc.type as DocumentType];
    const fa = (n: number | null | undefined) => formatAmount(n, currencyDecimals(doc.currency));
    const idLabel = taxIdShortLabel(company.countryCode);
    const supplier = meta?.party === 'supplier';
    const lines = [
      companyName(company),
      company.taxId ? `${idLabel}: ${company.taxId}` : '',
      `${doc.type ? docTypeLabel(doc.type as DocumentType, language) : meta?.label || 'Document'}: ${doc.number || Q.draft}`,
      `${Q.date}: ${formatDate(doc.issueDate)}`,
      `${supplier ? Q.supplier : Q.client}: ${doc.partyName || ''}`,
      doc.partyTaxId ? `${idLabel} ${supplier ? Q.supplierLower : Q.clientLower}: ${doc.partyTaxId}` : '',
      `${Q.totalExclVat}: ${fa(doc.totalHT)} ${doc.currency || 'TND'}`,
      `${Q.vat}: ${fa(doc.totalVat)} ${doc.currency || 'TND'}`,
      `${Q.totalInclVat}: ${fa(doc.totalTTC)} ${doc.currency || 'TND'}`,
      meta?.settles ? `${Q.netToPay}: ${fa(doc.netToPay)} ${doc.currency || 'TND'}` : '',
      doc.ttnReference ? `${Q.ttnReference}: ${doc.ttnReference}` : '',
    ];
    return lines.filter(Boolean).join('\n');
  }

  private draw(pdf: PDFKit.PDFDocument, company: Company, doc: any, qr: Buffer | null = null, language: DocLang = 'fr') {
    const type = doc.type as DocumentType;
    const meta = DOC_META[type];
    const L: PdfLabels = PDF_LABELS[language];
    const isDraft = !doc.lockedAt;
    // Les montants s'impriment avec les décimales de la devise de la pièce (dinar : 3, euro et dollar : 2, yen : 0).
    const fa = (n: number | null | undefined) => formatAmount(n, currencyDecimals(doc.currency));
    const idLabel = taxIdShortLabel(company.countryCode);

    // ── En-tête ──
    //  - à GAUCHE : logo ;
    //  - au CENTRE : QR code (entre le logo et le bloc du document) ;
    //  - à DROITE : type et numéro du document, dates.
    // Puis deux cadres côte à côte : la société (sous le logo) et le client / fournisseur.
    let y = PAGE.margin;
    const gap = 12;
    const boxW = (CONTENT_W - gap) / 2;
    const titleW = 200;
    const rightX = PAGE.w - PAGE.margin - titleW;

    // Logo : celui chargé par la société (Paramètres › Société), sinon le logo par défaut de l'application.
    let logo: Buffer | null = null;
    if (company.logoDataUrl) {
      try { logo = Buffer.from(company.logoDataUrl.split(',')[1], 'base64'); } catch { logo = null; }
    }
    if (!logo) logo = brandLogo();
    let headerBottom = y;
    if (logo) {
      try {
        pdf.image(logo, PAGE.margin, y, { fit: [LOGO_MAX.w, LOGO_MAX.h] });
        headerBottom = Math.max(headerBottom, y + fittedLogoHeight(pdf, logo));
      } catch {
        /* logo illisible : on continue sans */
      }
    }

    // Document (droite) — titre en 16 pt, 13 pt pour les libellés longs (« FACTURE FOURNISSEUR »)
    // Ponctuation : « Date : » en français (espace avant les deux-points), « Date: » en anglais et en espagnol.
    const colon = language === 'fr' ? ' : ' : ': ';
    const title = clean(docTypeLabel(type, language)).toUpperCase();
    pdf.fillColor(ACCENT).font('Helvetica-Bold').fontSize(title.length > 12 ? 13 : 16).text(title, rightX, y, { width: titleW, align: 'right' });
    pdf.fillColor(INK).fontSize(10).text(clean(doc.number || L.draftNumber), rightX, pdf.y, { width: titleW, align: 'right' });
    pdf.font('Helvetica').fontSize(8.5).fillColor(MUTED);
    pdf.text(`${L.date}${colon}${formatDate(doc.issueDate)}`, rightX, pdf.y + 2, { width: titleW, align: 'right' });
    if (doc.type === 'quote' && doc.validUntil) pdf.text(`${L.validUntil}${colon}${formatDate(doc.validUntil)}`, rightX, pdf.y, { width: titleW, align: 'right' });
    if (meta.settles && !meta.isCredit && doc.dueDate) pdf.text(`${L.dueDate}${colon}${formatDate(doc.dueDate)}`, rightX, pdf.y, { width: titleW, align: 'right' });
    if (doc.externalRef) pdf.text(`${L.reference}${colon}${clean(doc.externalRef)}`, rightX, pdf.y, { width: titleW, align: 'right' });
    if (doc.sources?.length) pdf.text(clean(`${meta.isCredit ? L.creditedInvoice : L.sourceDocuments}${colon}${doc.sources.map((s: any) => s.number).filter(Boolean).join(', ')}`), rightX, pdf.y, { width: titleW, align: 'right' });
    let rightBottom = pdf.y;

    // QR code au centre, entre le logo et le bloc du document
    if (qr) {
      const qrX = PAGE.margin + LOGO_MAX.w + (rightX - PAGE.margin - LOGO_MAX.w - QR_SIZE) / 2;
      try {
        pdf.image(qr, qrX, y, { width: QR_SIZE, height: QR_SIZE });
        pdf.font('Helvetica').fontSize(6).fillColor(MUTED).text(L.scanToVerify, qrX - 15, y + QR_SIZE + 2, { width: QR_SIZE + 30, align: 'center', lineBreak: false });
        rightBottom = Math.max(rightBottom, y + QR_SIZE + 10);
      } catch {
        /* QR illisible : on continue sans */
      }
    }
    headerBottom = Math.max(headerBottom, rightBottom);
    y = headerBottom + HEADER_GAP;

    // ── Cadres : société (gauche, sous le logo) et client / fournisseur (droite) — même présentation ──
    const companyLines = [
      companyName(company),
      company.taxId ? `${idLabel}${colon}${company.taxId}` : '',
      companyAddress(company),
      company.phone ? `${L.phone}${colon}${company.phone}` : '',
      company.email || '',
    ].filter(Boolean);
    const partyLines = [
      doc.partyName,
      doc.partyTaxId ? `${idLabel}${colon}${doc.partyTaxId}` : '',
      doc.partyAddress || '',
      doc.partyPhone ? `${L.phone}${colon}${doc.partyPhone}` : '',
      doc.partyEmail || '',
    ].filter(Boolean);
    const innerW = boxW - 20;
    const boxHeight = (lines: string[]) => {
      pdf.font('Helvetica-Bold').fontSize(10);
      let h = 18 + pdf.heightOfString(clean(lines[0] || ''), { width: innerW });
      pdf.font('Helvetica').fontSize(8.5);
      for (const l of lines.slice(1)) h += pdf.heightOfString(clean(l), { width: innerW });
      return h + 10;
    };
    const boxH = Math.max(boxHeight(companyLines), boxHeight(partyLines));
    const drawBox = (x: number, label: string, lines: string[]) => {
      pdf.roundedRect(x, y, boxW, boxH, 4).strokeColor(LINE).lineWidth(0.8).stroke();
      pdf.fillColor(MUTED).font('Helvetica-Bold').fontSize(7.5).text(label, x + 10, y + 7);
      pdf.fillColor(INK).font('Helvetica-Bold').fontSize(10).text(clean(lines[0] || ''), x + 10, y + 18, { width: innerW });
      pdf.font('Helvetica').fontSize(8.5).fillColor(INK);
      let ly = pdf.y;
      for (const l of lines.slice(1)) {
        pdf.text(clean(l), x + 10, ly, { width: innerW });
        ly = pdf.y;
      }
    };
    drawBox(PAGE.margin, meta.party === 'client' ? L.issuer : L.company, companyLines);
    drawBox(PAGE.margin + boxW + gap, meta.party === 'client' ? L.client : L.supplier, partyLines);
    y += boxH + 16;

    // ── Tableau des lignes ──
    const cols = [
      { key: 'description', label: L.colDescription, w: 245, align: 'left' as const },
      { key: 'quantity', label: L.colQuantity, w: 48, align: 'right' as const },
      { key: 'unitPriceHT', label: L.colUnitPrice, w: 64, align: 'right' as const },
      { key: 'discountPct', label: L.colDiscount, w: 42, align: 'right' as const },
      { key: 'vatRate', label: L.colVat, w: 40, align: 'right' as const },
      { key: 'netHT', label: L.colNetTotal, w: 76, align: 'right' as const },
    ];
    const drawHeader = (top: number) => {
      pdf.rect(PAGE.margin, top, CONTENT_W, 18).fill('#f3f4f6');
      let x = PAGE.margin;
      pdf.fillColor(INK).font('Helvetica-Bold').fontSize(8);
      for (const c of cols) {
        pdf.text(c.label, x + 4, top + 5, { width: c.w - 8, align: c.align });
        x += c.w;
      }
      return top + 18;
    };
    y = drawHeader(y);
    pdf.font('Helvetica').fontSize(8.5);
    const bottomLimit = PAGE.h - 120;
    for (const l of doc.lines as any[]) {
      const descr = clean(l.sku ? `${l.description}\n${L.skuReference} ${l.sku}` : l.description);
      const rowH = Math.max(16, pdf.heightOfString(descr, { width: cols[0].w - 8 }) + 8);
      if (y + rowH > bottomLimit) {
        pdf.addPage();
        y = drawHeader(PAGE.margin);
        pdf.font('Helvetica').fontSize(8.5);
      }
      let x = PAGE.margin;
      pdf.fillColor(INK);
      const cells = [descr, `${formatQty(l.quantity)}${l.unit ? ' ' + clean(l.unit) : ''}`, fa(l.unitPriceHT), l.discountPct ? formatQty(l.discountPct) : '', formatQty(l.vatRate), fa(l.netHT)];
      cols.forEach((c, i) => {
        pdf.text(cells[i], x + 4, y + 4, { width: c.w - 8, align: c.align });
        x += c.w;
      });
      y += rowH;
      pdf.moveTo(PAGE.margin, y).lineTo(PAGE.margin + CONTENT_W, y).strokeColor(LINE).lineWidth(0.5).stroke();
    }

    // ── Totaux (bloc à droite) + TVA par taux (à gauche) ──
    const totalsRows: Array<[string, string, boolean?]> = [];
    if (doc.discountTotal > 0) {
      totalsRows.push([L.grossTotal, fa(doc.subtotalHT)]);
      totalsRows.push([L.discounts, `-${fa(doc.discountTotal)}`]);
    }
    totalsRows.push([L.totalExclVat, fa(doc.totalHT)]);
    totalsRows.push([L.totalVat, fa(doc.totalVat)]);
    totalsRows.push([L.totalInclVat, fa(doc.totalTTC), true]);
    if (doc.stampDuty > 0) totalsRows.push([L.stampDuty, fa(doc.stampDuty)]);
    if (doc.withholdingAmount > 0) totalsRows.push([L.withholding(formatQty(doc.withholdingRate)), `-${fa(doc.withholdingAmount)}`]);
    const netLabel = meta.settles ? (meta.isCredit ? L.netToRefund : L.netToPay) : L.totalInclVat;
    const showNet = meta.settles;
    const blockH = totalsRows.length * 15 + (showNet ? 30 : 4) + 10;
    if (y + blockH + 120 > PAGE.h - 60) {
      pdf.addPage();
      y = PAGE.margin;
    }
    y += 12;
    const totalsX = PAGE.w - PAGE.margin - 230;
    let ty = y;
    for (const [label, value, bold] of totalsRows) {
      pdf.font(bold ? 'Helvetica-Bold' : 'Helvetica').fontSize(9).fillColor(INK);
      pdf.text(clean(label), totalsX, ty, { width: 140 });
      pdf.text(value, totalsX + 140, ty, { width: 90, align: 'right' });
      ty += 15;
    }
    if (showNet) {
      // Bande « Net à payer » : de totalsX - 6 à totalsX + 230. Le libellé commence à 6 points du bord gauche ; le montant finit à 6 points du
      // bord droit (jusqu'à la v18.6 il finissait sur ce bord, collé). Un montant trop long pour la place restante est réduit (jusqu'à 7 pt)
      // au lieu de passer à la ligne et de sortir de la bande.
      const bandPad = 6;
      const amountRight = totalsX + 230 - bandPad;
      pdf.rect(totalsX - bandPad, ty + 2, 236, 24).fill(ACCENT);
      pdf.fillColor('#ffffff').font('Helvetica-Bold').fontSize(10);
      pdf.text(netLabel, totalsX, ty + 9, { width: 140 });
      const netText = `${fa(doc.netToPay)} ${doc.currency}`;
      const room = amountRight - (totalsX + pdf.widthOfString(netLabel) + 8);
      let netSize = 10;
      while (netSize > 7 && pdf.fontSize(netSize).widthOfString(netText) > room) netSize -= 0.5;
      pdf.fontSize(netSize); // la boucle s'arrête avant de régler la dernière taille : on la règle ici
      // Sans `width`, PDFKit ne coupe jamais le texte : le montant reste sur une ligne, son bord droit est celui de la marge de la bande, et sa
      // ligne de base reste celle du libellé (la hauteur de l'ascendante de Helvetica est de 0,72 × la taille).
      pdf.text(netText, amountRight - pdf.widthOfString(netText), ty + 9 + (10 - netSize) * 0.72, { lineBreak: false });
      ty += 30;
    }

    // Détail de la TVA par taux (à gauche des totaux)
    let vy = y;
    if (doc.vatBreakdown?.length) {
      pdf.font('Helvetica-Bold').fontSize(8).fillColor(MUTED).text(L.vatDetail, PAGE.margin, vy);
      vy += 12;
      pdf.font('Helvetica-Bold').fontSize(8).fillColor(INK);
      pdf.text(L.vatRate, PAGE.margin, vy, { width: 50 });
      pdf.text(L.vatBase, PAGE.margin + 50, vy, { width: 70, align: 'right' });
      pdf.text(L.vat, PAGE.margin + 120, vy, { width: 70, align: 'right' });
      vy += 12;
      pdf.font('Helvetica').fontSize(8.5);
      for (const g of doc.vatBreakdown) {
        pdf.text(`${formatQty(g.rate)} %`, PAGE.margin, vy, { width: 50 });
        pdf.text(fa(g.baseHT), PAGE.margin + 50, vy, { width: 70, align: 'right' });
        pdf.text(fa(g.vatAmount), PAGE.margin + 120, vy, { width: 70, align: 'right' });
        vy += 12;
      }
    }

    y = Math.max(ty, vy) + 8;
    // Montant en lettres : usage tunisien et français, imprimé en français seulement (absent si le nom de la devise n'est pas connu).
    pdf.font('Helvetica').fontSize(8.5).fillColor(INK);
    if (language === 'fr' && doc.amountInWords) {
      const noun = meta.label.toLowerCase();
      const inWords = `${noun.startsWith('facture') ? 'Arrêtée la présente' : 'Arrêté le présent'} ${noun} à la somme de : ${doc.amountInWords}`;
      pdf.text(clean(inWords), PAGE.margin, y, { width: CONTENT_W });
      y = pdf.y + 8;
    }

    // Conditions
    // (Les conditions de règlement ne sont plus imprimées : l'échéance figure dans l'en-tête.)
    const conditions: string[] = [];
    if (meta.settles && !meta.isCredit && doc.installments?.length) {
      conditions.push(L.installments + colon + doc.installments.map((i: any) => `${formatDate(i.dueDate)}${colon}${fa(i.amount)}`).join('  |  '));
    }
    if (meta.settles && !meta.isCredit && company.bankAccount) conditions.push(`${L.bankDetails}${company.bankName ? ' (' + company.bankName + ')' : ''}${colon}${company.bankAccount}`);
    if (doc.notes) conditions.push(String(doc.notes));
    if (conditions.length) {
      pdf.fillColor(MUTED).fontSize(8.5);
      // Elles commencent SOUS le bloc des totaux et le détail de la TVA. Le curseur du PDF (`pdf.y`) ne suffit pas : après le dernier texte écrit
      // (la dernière ligne de TVA, à gauche) il est à hauteur du bloc des totaux, et une ligne longue passait par-dessus « Droit de timbre » ou
      // « Total TTC » (en anglais et en espagnol, qui n'ont pas de ligne du montant en lettres ; en français quand la devise n'a pas de nom connu).
      pdf.y = Math.max(pdf.y, Math.max(ty, vy) + 6);
      for (const c of conditions) pdf.text(clean(c), PAGE.margin, pdf.y + 2, { width: CONTENT_W });
    }

    // ── Pied de page sur toutes les pages + filigrane brouillon ──
    // Pas de ligne de mentions de la société (forme juridique, capital, MF, RC, CNSS) : seuls la référence TTN,
    // le texte de pied de page personnalisé et la pagination sont imprimés.
    const range = pdf.bufferedPageRange();
    for (let i = 0; i < range.count; i++) {
      pdf.switchToPage(range.start + i);
      pdf.save();
      pdf.page.margins.bottom = 0; // évite un saut de page automatique en écrivant dans la marge basse
      if (isDraft) {
        pdf.rotate(-35, { origin: [PAGE.w / 2, PAGE.h / 2] });
        pdf.fillColor('#e5e7eb').opacity(0.55).font('Helvetica-Bold').fontSize(90).text(L.draftWatermark, 0, PAGE.h / 2 - 45, { width: PAGE.w, align: 'center', lineBreak: false });
        pdf.opacity(1);
      }
      pdf.restore();
      pdf.page.margins.bottom = 0;
      pdf.fillColor(MUTED).font('Helvetica').fontSize(7);
      if (doc.ttnReference) {
        pdf.fillColor(INK).text(L.ttnFooter(clean(doc.ttnReference)), PAGE.margin, PAGE.h - 62, { width: CONTENT_W, align: 'center', lineBreak: false, height: 12, ellipsis: true });
        pdf.fillColor(MUTED);
      }
      if (doc.footer) pdf.text(clean(doc.footer), PAGE.margin, PAGE.h - 48, { width: CONTENT_W, align: 'center', lineBreak: false, height: 12, ellipsis: true });
      pdf.text(L.page(i + 1, range.count), PAGE.margin, PAGE.h - 34, { width: CONTENT_W, align: 'center', lineBreak: false });
    }
  }
}
