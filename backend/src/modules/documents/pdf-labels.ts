import type { DocumentType } from './entities/document.entity';

/**
 * Langue des documents PDF (devis, factures, bons, avoirs…) : français, anglais ou espagnol.
 *
 * La langue se règle une fois pour la société (Paramètres › Société › « Langue des documents ») et peut être changée à
 * chaque téléchargement (`GET /documents/:id/pdf?lang=en`). Seuls les libellés imprimés changent : les montants, les
 * dates (jj/mm/aaaa), les taux et les mentions saisies par l'utilisateur (notes, pied de page) restent tels quels.
 *
 * Le montant en lettres (« Arrêtée la présente facture à la somme de… ») est un usage tunisien et français : il n'est
 * imprimé qu'en français. En anglais et en espagnol la ligne est simplement absente (jamais une phrase à moitié traduite).
 *
 * Les libellés français sont ceux qui s'imprimaient avant l'ajout des langues : les documents français ne changent pas.
 */
export type DocLang = 'fr' | 'en' | 'es';

export const DOC_LANGS: readonly DocLang[] = ['fr', 'en', 'es'];
export const DEFAULT_DOC_LANG: DocLang = 'fr';

export const isDocLang = (value: unknown): value is DocLang => value === 'fr' || value === 'en' || value === 'es';

/** Langue demandée pour ce téléchargement, sinon langue de la société, sinon français. */
export function resolveDocLang(requested?: unknown, companyDefault?: unknown): DocLang {
  if (isDocLang(requested)) return requested;
  if (isDocLang(companyDefault)) return companyDefault;
  return DEFAULT_DOC_LANG;
}

export interface PdfLabels {
  /** Cadre de la société sur un document de vente / sur un document d'achat. */
  issuer: string;
  company: string;
  /** Cadre du tiers. */
  client: string;
  supplier: string;
  draftNumber: string;
  draftWatermark: string;
  date: string;
  validUntil: string;
  dueDate: string;
  reference: string;
  /** Un avoir renvoie à la facture d'origine ; les autres documents, à leurs documents sources. */
  creditedInvoice: string;
  sourceDocuments: string;
  phone: string;
  scanToVerify: string;
  skuReference: string;
  colDescription: string;
  colQuantity: string;
  colUnitPrice: string;
  colDiscount: string;
  colVat: string;
  colNetTotal: string;
  grossTotal: string;
  discounts: string;
  totalExclVat: string;
  totalVat: string;
  totalInclVat: string;
  stampDuty: string;
  withholding: (rate: string) => string;
  netToPay: string;
  netToRefund: string;
  vatDetail: string;
  vatRate: string;
  vatBase: string;
  vat: string;
  installments: string;
  bankDetails: string;
  page: (n: number, total: number) => string;
  ttnFooter: (reference: string) => string;
  /** Libellés du texte du QR code (lisible par n'importe quel lecteur). */
  qr: {
    supplier: string;
    client: string;
    supplierLower: string;
    clientLower: string;
    draft: string;
    date: string;
    totalExclVat: string;
    vat: string;
    totalInclVat: string;
    netToPay: string;
    ttnReference: string;
  };
}

export const PDF_LABELS: Record<DocLang, PdfLabels> = {
  fr: {
    issuer: 'ÉMETTEUR',
    company: 'SOCIÉTÉ',
    client: 'CLIENT',
    supplier: 'FOURNISSEUR',
    draftNumber: 'BROUILLON',
    draftWatermark: 'BROUILLON',
    date: 'Date',
    validUntil: "Valable jusqu'au",
    dueDate: 'Échéance',
    reference: 'Réf.',
    creditedInvoice: 'Facture',
    sourceDocuments: 'Réf. documents',
    phone: 'Tél',
    scanToVerify: 'Scannez pour vérifier',
    skuReference: 'Réf.',
    colDescription: 'Désignation',
    colQuantity: 'Qté',
    colUnitPrice: 'P.U. HT',
    colDiscount: 'Rem. %',
    colVat: 'TVA %',
    colNetTotal: 'Total HT',
    grossTotal: 'Total brut HT',
    discounts: 'Remises',
    totalExclVat: 'Total HT',
    totalVat: 'Total TVA',
    totalInclVat: 'Total TTC',
    stampDuty: 'Droit de timbre',
    withholding: (rate) => `Retenue à la source (${rate} %)`,
    netToPay: 'Net à payer',
    netToRefund: 'Net à rembourser / imputer',
    vatDetail: 'DÉTAIL TVA',
    vatRate: 'Taux',
    vatBase: 'Base HT',
    vat: 'TVA',
    installments: 'Échéancier',
    bankDetails: 'Coordonnées bancaires',
    page: (n, total) => `Page ${n} / ${total}`,
    ttnFooter: (ref) => `Facture électronique validée par Tunisie TradeNet (El Fatoora) - Réf. TTN : ${ref}`,
    qr: {
      supplier: 'Fournisseur',
      client: 'Client',
      supplierLower: 'fournisseur',
      clientLower: 'client',
      draft: 'BROUILLON',
      date: 'Date',
      totalExclVat: 'Total HT',
      vat: 'TVA',
      totalInclVat: 'Total TTC',
      netToPay: 'Net a payer',
      ttnReference: 'Ref. TTN',
    },
  },
  en: {
    issuer: 'ISSUER',
    company: 'COMPANY',
    client: 'CUSTOMER',
    supplier: 'SUPPLIER',
    draftNumber: 'DRAFT',
    draftWatermark: 'DRAFT',
    date: 'Date',
    validUntil: 'Valid until',
    dueDate: 'Due date',
    reference: 'Ref.',
    creditedInvoice: 'Invoice',
    sourceDocuments: 'Source documents',
    phone: 'Tel',
    scanToVerify: 'Scan to verify',
    skuReference: 'Ref.',
    colDescription: 'Description',
    colQuantity: 'Qty',
    colUnitPrice: 'Unit price',
    colDiscount: 'Disc. %',
    colVat: 'VAT %',
    colNetTotal: 'Net total',
    grossTotal: 'Gross total (excl. VAT)',
    discounts: 'Discounts',
    totalExclVat: 'Total excl. VAT',
    totalVat: 'Total VAT',
    totalInclVat: 'Total incl. VAT',
    stampDuty: 'Stamp duty',
    withholding: (rate) => `Withholding tax (${rate} %)`,
    netToPay: 'Net to pay',
    netToRefund: 'Net to refund / apply',
    vatDetail: 'VAT DETAIL',
    vatRate: 'Rate',
    vatBase: 'Taxable base',
    vat: 'VAT',
    installments: 'Payment schedule',
    bankDetails: 'Bank details',
    page: (n, total) => `Page ${n} / ${total}`,
    ttnFooter: (ref) => `Electronic invoice validated by Tunisie TradeNet (El Fatoora) - TTN ref.: ${ref}`,
    qr: {
      supplier: 'Supplier',
      client: 'Customer',
      supplierLower: 'supplier',
      clientLower: 'customer',
      draft: 'DRAFT',
      date: 'Date',
      totalExclVat: 'Total excl. VAT',
      vat: 'VAT',
      totalInclVat: 'Total incl. VAT',
      netToPay: 'Net to pay',
      ttnReference: 'TTN ref.',
    },
  },
  es: {
    issuer: 'EMISOR',
    company: 'EMPRESA',
    client: 'CLIENTE',
    supplier: 'PROVEEDOR',
    draftNumber: 'BORRADOR',
    draftWatermark: 'BORRADOR',
    date: 'Fecha',
    validUntil: 'Válido hasta',
    dueDate: 'Vencimiento',
    reference: 'Ref.',
    creditedInvoice: 'Factura',
    sourceDocuments: 'Documentos de origen',
    phone: 'Tel',
    scanToVerify: 'Escanee para verificar',
    skuReference: 'Ref.',
    colDescription: 'Descripción',
    colQuantity: 'Cant.',
    colUnitPrice: 'P. unit.',
    colDiscount: 'Dto. %',
    colVat: 'IVA %',
    colNetTotal: 'Importe neto',
    grossTotal: 'Total bruto (sin IVA)',
    discounts: 'Descuentos',
    totalExclVat: 'Base imponible',
    totalVat: 'Total IVA',
    totalInclVat: 'Total con IVA',
    stampDuty: 'Impuesto de timbre',
    withholding: (rate) => `Retención (${rate} %)`,
    netToPay: 'Neto a pagar',
    netToRefund: 'Neto a reembolsar / aplicar',
    vatDetail: 'DETALLE DE IVA',
    vatRate: 'Tipo',
    vatBase: 'Base imponible',
    vat: 'IVA',
    installments: 'Calendario de pagos',
    bankDetails: 'Datos bancarios',
    page: (n, total) => `Página ${n} / ${total}`,
    ttnFooter: (ref) => `Factura electrónica validada por Tunisie TradeNet (El Fatoora) - Ref. TTN: ${ref}`,
    qr: {
      supplier: 'Proveedor',
      client: 'Cliente',
      supplierLower: 'proveedor',
      clientLower: 'cliente',
      draft: 'BORRADOR',
      date: 'Fecha',
      totalExclVat: 'Base imponible',
      vat: 'IVA',
      totalInclVat: 'Total con IVA',
      netToPay: 'Neto a pagar',
      ttnReference: 'Ref. TTN',
    },
  },
};

/** Nom de chaque type de document, par langue (le français est celui de DOC_META). */
export const DOC_TYPE_LABELS: Record<DocLang, Record<DocumentType, string>> = {
  fr: {
    quote: 'Devis',
    delivery_note: 'Bon de livraison',
    invoice: 'Facture',
    credit_note: 'Avoir',
    purchase_order: 'Bon de commande',
    goods_receipt: 'Bon de réception',
    supplier_invoice: 'Facture fournisseur',
    supplier_credit_note: 'Avoir fournisseur',
  },
  en: {
    quote: 'Quote',
    delivery_note: 'Delivery note',
    invoice: 'Invoice',
    credit_note: 'Credit note',
    purchase_order: 'Purchase order',
    goods_receipt: 'Goods receipt',
    supplier_invoice: 'Supplier invoice',
    supplier_credit_note: 'Supplier credit note',
  },
  es: {
    quote: 'Presupuesto',
    delivery_note: 'Albarán de entrega',
    invoice: 'Factura',
    credit_note: 'Nota de crédito',
    purchase_order: 'Orden de compra',
    goods_receipt: 'Albarán de recepción',
    supplier_invoice: 'Factura de proveedor',
    supplier_credit_note: 'Nota de crédito de proveedor',
  },
};

export const docTypeLabel = (type: DocumentType, lang: DocLang): string => DOC_TYPE_LABELS[lang][type] ?? DOC_TYPE_LABELS.fr[type] ?? String(type);
