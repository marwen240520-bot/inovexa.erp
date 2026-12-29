// lib/documentsText.ts
// Textes du module « Factures & devis » (liste, éditeur, fiche, règlements) en français, anglais et espagnol.
//
// Dictionnaire TYPÉ : l'anglais et l'espagnol doivent fournir exactement les mêmes clés que le français, sinon la compilation
// échoue — aucune clé oubliée ne peut s'afficher telle quelle à l'écran. Mêmes termes que la barre latérale (lib/moduleNav.ts).
// Les messages d'erreur renvoyés par l'API restent ceux du serveur.
"use client";
import { useLanguageCode } from "@/contexts/LanguageContext";

export type DocType =
  | "invoice" | "quote" | "delivery_note" | "credit_note"
  | "supplier_invoice" | "purchase_order" | "goods_receipt" | "supplier_credit_note";
type PerType = Record<DocType, string>;

const FR = {
  type: {
    invoice: "Facture", quote: "Devis", delivery_note: "Bon de livraison", credit_note: "Avoir",
    supplier_invoice: "Facture fournisseur", purchase_order: "Bon de commande", goods_receipt: "Bon de réception", supplier_credit_note: "Avoir fournisseur",
  } as PerType,
  plural: {
    invoice: "Factures", quote: "Devis", delivery_note: "Bons de livraison", credit_note: "Avoirs",
    supplier_invoice: "Factures fournisseurs", purchase_order: "Bons de commande", goods_receipt: "Réceptions", supplier_credit_note: "Avoirs fournisseurs",
  } as PerType,
  newDoc: {
    invoice: "Nouvelle facture", quote: "Nouveau devis", delivery_note: "Nouveau bon de livraison", credit_note: "Nouvel avoir",
    supplier_invoice: "Nouvelle facture fournisseur", purchase_order: "Nouveau bon de commande", goods_receipt: "Nouveau bon de réception", supplier_credit_note: "Nouvel avoir fournisseur",
  } as PerType,
  convertTo: {
    invoice: "Convertir en facture", quote: "Convertir en devis", delivery_note: "Convertir en bon de livraison", credit_note: "Convertir en avoir",
    supplier_invoice: "Convertir en facture fournisseur", purchase_order: "Convertir en bon de commande", goods_receipt: "Convertir en bon de réception", supplier_credit_note: "Convertir en avoir fournisseur",
  } as PerType,
  createdDraft: {
    invoice: "Facture créée en brouillon.", quote: "Devis créé en brouillon.", delivery_note: "Bon de livraison créé en brouillon.", credit_note: "Avoir créé en brouillon.",
    supplier_invoice: "Facture fournisseur créée en brouillon.", purchase_order: "Bon de commande créé en brouillon.", goods_receipt: "Bon de réception créé en brouillon.", supplier_credit_note: "Avoir fournisseur créé en brouillon.",
  } as PerType,
  method: { cash: "Espèces", card: "Carte", transfer: "Virement", check: "Chèque", draft: "Traite", mobile: "Mobile", credit_note: "Avoir", other: "Autre" } as Record<string, string>,
  common: { close: "Fermer", retry: "Réessayer", draft: "Brouillon", draftParen: "(brouillon)", client: "Client", supplier: "Fournisseur", date: "Date", due: "Échéance", status: "Statut", number: "Numéro", totalHT: "Total HT", totalTTC: "Total TTC", vat: "TVA", amount: "Montant", reference: "Référence", notes: "Notes", lines: "Lignes", info: "Informations", cancel: "Annuler", save: "Enregistrer", send: "Envoyer", none: "—" },
  list: {
    eyebrowSales: "Documents commerciaux · Ventes", eyebrowPurchases: "Documents commerciaux · Achats",
    subtitle: "Devis, livraisons, factures et avoirs — achats et ventes, numérotation légale sans trou",
    importHistory: "Importer un historique (Excel)", payments: "Règlements",
    search: "Rechercher", searchPlaceholder: "Numéro, tiers, référence…",
    allStatuses: "Tous les statuts", drafts: "Brouillons", validated: "Validés", sent: "Envoyés", cancelled: "Annulés",
    overdueOnly: "En retard uniquement", empty: "Aucun document ne correspond à ces critères.", balanceDue: "Reste dû",
    showMore: (shown: number, total: number) => `Afficher plus (${shown}/${total})`,
    imported: (n: number, failed: number) => `${n} facture(s) reprise(s)${failed ? `, ${failed} ligne(s) ignorée(s)` : ""}.`,
  },
  editor: {
    walkIn: "— Client de passage (saisie libre) —", choose: "— Choisir —", clientName: "Nom du client", companyName: "Raison sociale",
    dueHint: "Vide = délai du client", validUntil: "Valable jusqu’au", clientPo: "N° bon de commande client", supplierInvoiceNo: "N° facture du fournisseur",
    product: "Produit", description: "Désignation", qty: "Qté", quantity: "Quantité", priceHT: "Prix HT", unitPriceHT: "Prix unitaire HT", discountPct: "Remise %", discount: "Remise", vatPct: "TVA %",
    free: "— Libre —", catalog: "catalogue", auto: "auto", removeLine: "Supprimer la ligne", addLine: "+ Ajouter une ligne",
    totalsOptions: "Totaux et options", globalDiscount: "Remise globale %", stampDuty: "Droit de timbre",
    stampAuto: "Selon les réglages de la société", stampYes: "Appliquer", stampNo: "Ne pas appliquer",
    previewTn: "Montants indicatifs. Timbre, retenue à la source et arrondis sont calculés par le serveur à l’enregistrement.",
    preview: "Montants indicatifs. Les arrondis sont calculés par le serveur à l’enregistrement.",
    saveDraft: "Enregistrer le brouillon", draftSaved: "Brouillon enregistré.", needLine: "Ajoutez au moins une ligne.",
    needClient: "Choisissez un client ou saisissez un nom.", needSupplier: "Choisissez un fournisseur.",
  },
  newPage: {
    fallback: "Nouveau document",
    subtitle: "Le numéro légal est attribué à la validation ; tant que le document est en brouillon, tout reste modifiable.",
  },
  editPage: {
    title: (label: string) => `Modifier le brouillon — ${label}`, fallback: "Modifier",
    locked: "Ce document est validé : il n’est plus modifiable. Corrigez-le par un avoir.",
  },
  detail: {
    document: "Document", backToList: "← Liste", edit: "Modifier", validate: "Valider", validated: "Document validé : numéro attribué, pièce figée.",
    acceptQuote: "Devis accepté", accepted: "Devis accepté.", reject: "Refusé", rejected: "Devis refusé.", createCredit: "Créer un avoir",
    collect: "Encaisser", pay: "Payer", remind: "Relancer", send: "Envoyer", pdf: "PDF", pdfLanguage: "Langue du PDF", duplicate: "Dupliquer", duplicated: "Copie créée en brouillon.",
    cancel: "Annuler", delete: "Supprimer", confirmDelete: "Supprimer ce brouillon ?", deleted: "Brouillon supprimé.",
    taxIdTn: "MF", taxId: "ID fiscal", overdue: "En retard", locked: "Figé — non modifiable",
    ttnCertified: (ref: string, date: string) => `Certifiée El Fatoora — réf. TTN ${ref}${date ? ` (${date})` : ""}`, ttnNotCertified: "Non certifiée El Fatoora",
    einvoiceTitle: "Facture électronique (El Fatoora / TTN)",
    ttnDone: "Cette pièce a été signée et validée sur la plateforme El Fatoora : la référence TTN figure sur le PDF.",
    ttnTodo: "Cette pièce n’est pas encore certifiée : exportez le fichier XML, déposez-le et signez-le sur El Fatoora, puis saisissez ici la référence attribuée par TTN.",
    ttnDownload: "Télécharger le fichier El Fatoora (XML)", ttnPrompt: "Référence attribuée par TTN (El Fatoora) :",
    ttnSaved: "Référence TTN enregistrée.", ttnCleared: "Référence TTN effacée.", ttnEdit: "Modifier la référence TTN", ttnEnter: "Saisir la référence TTN",
    draftNotice: "Brouillon : le numéro légal sera attribué à la validation. Après validation, la pièce ne pourra plus être modifiée ; une erreur se corrige par un avoir.",
    validUntil: "Valable jusqu’au", address: "Adresse", email: "Email", terms: "Conditions",
    unitPriceHT: "PU HT", processed: "traité :", linked: "Documents liés", schedule: "Échéancier", label: "Libellé", settled: "Réglé",
    totals: "Totaux", discounts: "Remises", vatLine: (rate: number, base: string) => `TVA ${rate} % (base ${base})`, stampDuty: "Droit de timbre",
    withholding: (rate: number) => `Retenue à la source ${rate} %`, netCredit: "Avoir net", netToPay: "Net à payer", alreadyPaid: "Déjà réglé", balanceDue: "Reste dû",
    payments: "Règlements", no: "N°", method: "Moyen", voided: "Annulé",
    payTitleClient: "Encaisser un règlement", payTitleSupplier: "Régler le fournisseur",
    amountLeft: (left: string) => `Montant (reste dû ${left})`, paymentMethod: "Moyen de paiement", paymentRef: "Référence (n° chèque, virement…)",
    paymentSaved: "Règlement enregistré.", payNotice: "Un trop-perçu est refusé. Un règlement partiel laisse la facture « partielle ».",
    sendTitle: "Envoyer par email", to: "Destinataire", subject: "Objet", message: "Message", sent: "Email envoyé avec le PDF en pièce jointe.",
    cancelTitle: "Annuler le document", reason: "Motif", confirmCancel: "Confirmer l’annulation", cancelled: "Document annulé.",
    voidTitle: (no: string) => `Annuler le règlement ${no}`, voidReason: "Motif (obligatoire)", reasonRequired: "Le motif est obligatoire.",
    voidButton: "Annuler le règlement", voided2: "Règlement annulé, écriture contre-passée.",
    voidNotice: "L’écriture comptable est contre-passée. Un règlement déjà rapproché avec la banque ne peut pas être annulé.",
    remindTitle: "Relancer le client", remindLevel: "Niveau de relance", level1: "1 — Rappel courtois", level2: "2 — Relance ferme", level3: "3 — Mise en demeure",
    remindSend: "Envoyer la relance", reminded: "Relance envoyée et tracée dans le CRM.",
    creditTitle: "Créer un avoir", creditCreate: "Créer l’avoir (brouillon)", creditFull: "Avoir total (toutes les lignes, quantités restantes)",
    line: "Ligne", invoiced: "Facturé", toCredit: "À créditer", restock: "Retour stock", qtyToCredit: (d: string) => `Quantité à créditer ${d}`, restockAria: "Retour en stock",
    creditNotice: "L’avoir est créé en brouillon : vous pourrez le relire avant de le valider.", creditNeedQty: "Indiquez au moins une quantité à créditer.",
  },
  payments: {
    eyebrow: "Règlements et créances", subtitle: "Journal des encaissements/décaissements et balance âgée",
    title: { journal: "Journal des règlements", clients: "Créances clients", suppliers: "Dettes fournisseurs" } as Record<"journal" | "clients" | "suppliers", string>,
    export: "Exporter en Excel", from: "Du", to: "Au", direction: "Sens", all: "Tous", receipts: "Encaissements", disbursements: "Décaissements",
    periodBalance: "Solde de la période (encaissé − décaissé)", empty: "Aucun règlement sur la période.",
    payment: "Règlement", document: "Document", party: "Tiers", method: "Moyen",
    current: "Non échu", d1_30: "1–30 jours", d31_60: "31–60 jours", d61_90: "61–90 jours", d90: "> 90 jours", netDue: "Net dû (avoirs déduits)",
    noBalance: "Aucun solde ouvert.", credits: "Avoirs", net: "Net",
  },
};

export type DocDict = typeof FR;

const EN: DocDict = {
  type: {
    invoice: "Invoice", quote: "Quote", delivery_note: "Delivery note", credit_note: "Credit note",
    supplier_invoice: "Supplier invoice", purchase_order: "Purchase order", goods_receipt: "Goods receipt", supplier_credit_note: "Supplier credit note",
  },
  plural: {
    invoice: "Invoices", quote: "Quotes", delivery_note: "Delivery notes", credit_note: "Credit notes",
    supplier_invoice: "Supplier invoices", purchase_order: "Purchase orders", goods_receipt: "Goods receipts", supplier_credit_note: "Supplier credit notes",
  },
  newDoc: {
    invoice: "New invoice", quote: "New quote", delivery_note: "New delivery note", credit_note: "New credit note",
    supplier_invoice: "New supplier invoice", purchase_order: "New purchase order", goods_receipt: "New goods receipt", supplier_credit_note: "New supplier credit note",
  },
  convertTo: {
    invoice: "Convert to invoice", quote: "Convert to quote", delivery_note: "Convert to delivery note", credit_note: "Convert to credit note",
    supplier_invoice: "Convert to supplier invoice", purchase_order: "Convert to purchase order", goods_receipt: "Convert to goods receipt", supplier_credit_note: "Convert to supplier credit note",
  },
  createdDraft: {
    invoice: "Invoice created as a draft.", quote: "Quote created as a draft.", delivery_note: "Delivery note created as a draft.", credit_note: "Credit note created as a draft.",
    supplier_invoice: "Supplier invoice created as a draft.", purchase_order: "Purchase order created as a draft.", goods_receipt: "Goods receipt created as a draft.", supplier_credit_note: "Supplier credit note created as a draft.",
  },
  method: { cash: "Cash", card: "Card", transfer: "Bank transfer", check: "Cheque", draft: "Bill of exchange", mobile: "Mobile", credit_note: "Credit note", other: "Other" },
  common: { close: "Close", retry: "Retry", draft: "Draft", draftParen: "(draft)", client: "Client", supplier: "Supplier", date: "Date", due: "Due date", status: "Status", number: "Number", totalHT: "Total excl. tax", totalTTC: "Total incl. tax", vat: "VAT", amount: "Amount", reference: "Reference", notes: "Notes", lines: "Lines", info: "Details", cancel: "Cancel", save: "Save", send: "Send", none: "—" },
  list: {
    eyebrowSales: "Business documents · Sales", eyebrowPurchases: "Business documents · Purchases",
    subtitle: "Quotes, deliveries, invoices and credit notes — sales and purchases, gapless legal numbering",
    importHistory: "Import history (Excel)", payments: "Payments",
    search: "Search", searchPlaceholder: "Number, party, reference…",
    allStatuses: "All statuses", drafts: "Drafts", validated: "Validated", sent: "Sent", cancelled: "Cancelled",
    overdueOnly: "Overdue only", empty: "No documents match these filters.", balanceDue: "Balance due",
    showMore: (shown: number, total: number) => `Show more (${shown}/${total})`,
    imported: (n: number, failed: number) => `${n} invoice(s) imported${failed ? `, ${failed} row(s) skipped` : ""}.`,
  },
  editor: {
    walkIn: "— Walk-in client (type a name) —", choose: "— Choose —", clientName: "Client name", companyName: "Company name",
    dueHint: "Empty = client’s payment terms", validUntil: "Valid until", clientPo: "Client purchase order no.", supplierInvoiceNo: "Supplier invoice no.",
    product: "Product", description: "Description", qty: "Qty", quantity: "Quantity", priceHT: "Price excl. tax", unitPriceHT: "Unit price excl. tax", discountPct: "Discount %", discount: "Discount", vatPct: "VAT %",
    free: "— Free text —", catalog: "catalogue", auto: "auto", removeLine: "Remove line", addLine: "+ Add a line",
    totalsOptions: "Totals and options", globalDiscount: "Overall discount %", stampDuty: "Stamp duty",
    stampAuto: "As set in company settings", stampYes: "Apply", stampNo: "Do not apply",
    previewTn: "Indicative amounts. Stamp duty, withholding tax and rounding are calculated by the server when saving.",
    preview: "Indicative amounts. Rounding is calculated by the server when saving.",
    saveDraft: "Save draft", draftSaved: "Draft saved.", needLine: "Add at least one line.",
    needClient: "Choose a client or type a name.", needSupplier: "Choose a supplier.",
  },
  newPage: {
    fallback: "New document",
    subtitle: "The legal number is assigned on validation; while the document is a draft, everything can be changed.",
  },
  editPage: {
    title: (label: string) => `Edit draft — ${label}`, fallback: "Edit",
    locked: "This document is validated and can no longer be changed. Correct it with a credit note.",
  },
  detail: {
    document: "Document", backToList: "← List", edit: "Edit", validate: "Validate", validated: "Document validated: number assigned, document locked.",
    acceptQuote: "Quote accepted", accepted: "Quote accepted.", reject: "Rejected", rejected: "Quote rejected.", createCredit: "Create a credit note",
    collect: "Record payment", pay: "Pay", remind: "Send reminder", send: "Send", pdf: "PDF", pdfLanguage: "PDF language", duplicate: "Duplicate", duplicated: "Copy created as a draft.",
    cancel: "Cancel", delete: "Delete", confirmDelete: "Delete this draft?", deleted: "Draft deleted.",
    taxIdTn: "Tax ID (MF)", taxId: "Tax ID", overdue: "Overdue", locked: "Locked — cannot be changed",
    ttnCertified: (ref: string, date: string) => `El Fatoora certified — TTN ref. ${ref}${date ? ` (${date})` : ""}`, ttnNotCertified: "Not El Fatoora certified",
    einvoiceTitle: "Electronic invoice (El Fatoora / TTN)",
    ttnDone: "This document was signed and validated on the El Fatoora platform: the TTN reference appears on the PDF.",
    ttnTodo: "This document is not certified yet: export the XML file, upload and sign it on El Fatoora, then enter the reference issued by TTN here.",
    ttnDownload: "Download the El Fatoora file (XML)", ttnPrompt: "Reference issued by TTN (El Fatoora):",
    ttnSaved: "TTN reference saved.", ttnCleared: "TTN reference cleared.", ttnEdit: "Edit the TTN reference", ttnEnter: "Enter the TTN reference",
    draftNotice: "Draft: the legal number is assigned on validation. Once validated, the document can no longer be changed; mistakes are corrected with a credit note.",
    validUntil: "Valid until", address: "Address", email: "Email", terms: "Terms",
    unitPriceHT: "Unit price", processed: "processed:", linked: "Linked documents", schedule: "Payment schedule", label: "Label", settled: "Paid",
    totals: "Totals", discounts: "Discounts", vatLine: (rate: number, base: string) => `VAT ${rate}% (base ${base})`, stampDuty: "Stamp duty",
    withholding: (rate: number) => `Withholding tax ${rate}%`, netCredit: "Net credit", netToPay: "Net payable", alreadyPaid: "Already paid", balanceDue: "Balance due",
    payments: "Payments", no: "No.", method: "Method", voided: "Voided",
    payTitleClient: "Record a payment", payTitleSupplier: "Pay the supplier",
    amountLeft: (left: string) => `Amount (balance due ${left})`, paymentMethod: "Payment method", paymentRef: "Reference (cheque no., transfer…)",
    paymentSaved: "Payment recorded.", payNotice: "Overpayments are refused. A partial payment leaves the invoice “partly paid”.",
    sendTitle: "Send by email", to: "Recipient", subject: "Subject", message: "Message", sent: "Email sent with the PDF attached.",
    cancelTitle: "Cancel the document", reason: "Reason", confirmCancel: "Confirm cancellation", cancelled: "Document cancelled.",
    voidTitle: (no: string) => `Void payment ${no}`, voidReason: "Reason (required)", reasonRequired: "A reason is required.",
    voidButton: "Void payment", voided2: "Payment voided, journal entry reversed.",
    voidNotice: "The journal entry is reversed. A payment already reconciled with the bank cannot be voided.",
    remindTitle: "Send a reminder to the client", remindLevel: "Reminder level", level1: "1 — Friendly reminder", level2: "2 — Firm reminder", level3: "3 — Formal notice",
    remindSend: "Send the reminder", reminded: "Reminder sent and logged in the CRM.",
    creditTitle: "Create a credit note", creditCreate: "Create the credit note (draft)", creditFull: "Full credit (all lines, remaining quantities)",
    line: "Line", invoiced: "Invoiced", toCredit: "To credit", restock: "Back to stock", qtyToCredit: (d: string) => `Quantity to credit ${d}`, restockAria: "Back to stock",
    creditNotice: "The credit note is created as a draft: you can review it before validating.", creditNeedQty: "Enter at least one quantity to credit.",
  },
  payments: {
    eyebrow: "Payments and balances", subtitle: "Journal of receipts/disbursements and aged balance",
    title: { journal: "Payment journal", clients: "Customer receivables", suppliers: "Supplier payables" },
    export: "Export to Excel", from: "From", to: "To", direction: "Direction", all: "All", receipts: "Receipts", disbursements: "Disbursements",
    periodBalance: "Balance for the period (received − paid out)", empty: "No payments in this period.",
    payment: "Payment", document: "Document", party: "Party", method: "Method",
    current: "Not yet due", d1_30: "1–30 days", d31_60: "31–60 days", d61_90: "61–90 days", d90: "> 90 days", netDue: "Net due (credit notes deducted)",
    noBalance: "No open balances.", credits: "Credit notes", net: "Net",
  },
};

const ES: DocDict = {
  type: {
    invoice: "Factura", quote: "Presupuesto", delivery_note: "Albarán", credit_note: "Nota de crédito",
    supplier_invoice: "Factura de proveedor", purchase_order: "Orden de compra", goods_receipt: "Recepción", supplier_credit_note: "Nota de crédito de proveedor",
  },
  plural: {
    invoice: "Facturas", quote: "Presupuestos", delivery_note: "Albaranes", credit_note: "Notas de crédito",
    supplier_invoice: "Facturas de proveedores", purchase_order: "Órdenes de compra", goods_receipt: "Recepciones", supplier_credit_note: "Notas de crédito de proveedores",
  },
  newDoc: {
    invoice: "Nueva factura", quote: "Nuevo presupuesto", delivery_note: "Nuevo albarán", credit_note: "Nueva nota de crédito",
    supplier_invoice: "Nueva factura de proveedor", purchase_order: "Nueva orden de compra", goods_receipt: "Nueva recepción", supplier_credit_note: "Nueva nota de crédito de proveedor",
  },
  convertTo: {
    invoice: "Convertir en factura", quote: "Convertir en presupuesto", delivery_note: "Convertir en albarán", credit_note: "Convertir en nota de crédito",
    supplier_invoice: "Convertir en factura de proveedor", purchase_order: "Convertir en orden de compra", goods_receipt: "Convertir en recepción", supplier_credit_note: "Convertir en nota de crédito de proveedor",
  },
  createdDraft: {
    invoice: "Factura creada como borrador.", quote: "Presupuesto creado como borrador.", delivery_note: "Albarán creado como borrador.", credit_note: "Nota de crédito creada como borrador.",
    supplier_invoice: "Factura de proveedor creada como borrador.", purchase_order: "Orden de compra creada como borrador.", goods_receipt: "Recepción creada como borrador.", supplier_credit_note: "Nota de crédito de proveedor creada como borrador.",
  },
  method: { cash: "Efectivo", card: "Tarjeta", transfer: "Transferencia", check: "Cheque", draft: "Letra de cambio", mobile: "Móvil", credit_note: "Nota de crédito", other: "Otro" },
  common: { close: "Cerrar", retry: "Reintentar", draft: "Borrador", draftParen: "(borrador)", client: "Cliente", supplier: "Proveedor", date: "Fecha", due: "Vencimiento", status: "Estado", number: "Número", totalHT: "Total sin IVA", totalTTC: "Total con IVA", vat: "IVA", amount: "Importe", reference: "Referencia", notes: "Notas", lines: "Líneas", info: "Información", cancel: "Cancelar", save: "Guardar", send: "Enviar", none: "—" },
  list: {
    eyebrowSales: "Documentos comerciales · Ventas", eyebrowPurchases: "Documentos comerciales · Compras",
    subtitle: "Presupuestos, albaranes, facturas y notas de crédito — ventas y compras, numeración legal sin huecos",
    importHistory: "Importar un historial (Excel)", payments: "Pagos",
    search: "Buscar", searchPlaceholder: "Número, tercero, referencia…",
    allStatuses: "Todos los estados", drafts: "Borradores", validated: "Validados", sent: "Enviados", cancelled: "Anulados",
    overdueOnly: "Solo vencidos", empty: "Ningún documento coincide con estos criterios.", balanceDue: "Pendiente",
    showMore: (shown: number, total: number) => `Mostrar más (${shown}/${total})`,
    imported: (n: number, failed: number) => `${n} factura(s) importada(s)${failed ? `, ${failed} fila(s) omitida(s)` : ""}.`,
  },
  editor: {
    walkIn: "— Cliente ocasional (escriba un nombre) —", choose: "— Elegir —", clientName: "Nombre del cliente", companyName: "Razón social",
    dueHint: "Vacío = plazo del cliente", validUntil: "Válido hasta", clientPo: "N.º de pedido del cliente", supplierInvoiceNo: "N.º de factura del proveedor",
    product: "Producto", description: "Descripción", qty: "Cant.", quantity: "Cantidad", priceHT: "Precio sin IVA", unitPriceHT: "Precio unitario sin IVA", discountPct: "Descuento %", discount: "Descuento", vatPct: "IVA %",
    free: "— Texto libre —", catalog: "catálogo", auto: "auto", removeLine: "Eliminar la línea", addLine: "+ Añadir una línea",
    totalsOptions: "Totales y opciones", globalDiscount: "Descuento global %", stampDuty: "Timbre fiscal",
    stampAuto: "Según los ajustes de la empresa", stampYes: "Aplicar", stampNo: "No aplicar",
    previewTn: "Importes orientativos. El timbre, la retención y los redondeos los calcula el servidor al guardar.",
    preview: "Importes orientativos. Los redondeos los calcula el servidor al guardar.",
    saveDraft: "Guardar borrador", draftSaved: "Borrador guardado.", needLine: "Añada al menos una línea.",
    needClient: "Elija un cliente o escriba un nombre.", needSupplier: "Elija un proveedor.",
  },
  newPage: {
    fallback: "Nuevo documento",
    subtitle: "El número legal se asigna al validar; mientras el documento sea un borrador, todo se puede modificar.",
  },
  editPage: {
    title: (label: string) => `Modificar el borrador — ${label}`, fallback: "Modificar",
    locked: "Este documento está validado y ya no se puede modificar. Corríjalo con una nota de crédito.",
  },
  detail: {
    document: "Documento", backToList: "← Lista", edit: "Modificar", validate: "Validar", validated: "Documento validado: número asignado, documento bloqueado.",
    acceptQuote: "Presupuesto aceptado", accepted: "Presupuesto aceptado.", reject: "Rechazado", rejected: "Presupuesto rechazado.", createCredit: "Crear una nota de crédito",
    collect: "Cobrar", pay: "Pagar", remind: "Reclamar", send: "Enviar", pdf: "PDF", pdfLanguage: "Idioma del PDF", duplicate: "Duplicar", duplicated: "Copia creada como borrador.",
    cancel: "Anular", delete: "Eliminar", confirmDelete: "¿Eliminar este borrador?", deleted: "Borrador eliminado.",
    taxIdTn: "MF", taxId: "NIF", overdue: "Vencido", locked: "Bloqueado — no modificable",
    ttnCertified: (ref: string, date: string) => `Certificada El Fatoora — ref. TTN ${ref}${date ? ` (${date})` : ""}`, ttnNotCertified: "No certificada El Fatoora",
    einvoiceTitle: "Factura electrónica (El Fatoora / TTN)",
    ttnDone: "Este documento se firmó y validó en la plataforma El Fatoora: la referencia TTN figura en el PDF.",
    ttnTodo: "Este documento aún no está certificado: exporte el archivo XML, súbalo y fírmelo en El Fatoora y después introduzca aquí la referencia asignada por TTN.",
    ttnDownload: "Descargar el archivo El Fatoora (XML)", ttnPrompt: "Referencia asignada por TTN (El Fatoora):",
    ttnSaved: "Referencia TTN guardada.", ttnCleared: "Referencia TTN borrada.", ttnEdit: "Modificar la referencia TTN", ttnEnter: "Introducir la referencia TTN",
    draftNotice: "Borrador: el número legal se asigna al validar. Una vez validado, el documento ya no se puede modificar; los errores se corrigen con una nota de crédito.",
    validUntil: "Válido hasta", address: "Dirección", email: "Correo", terms: "Condiciones",
    unitPriceHT: "Precio unit.", processed: "procesado:", linked: "Documentos vinculados", schedule: "Calendario de vencimientos", label: "Concepto", settled: "Pagado",
    totals: "Totales", discounts: "Descuentos", vatLine: (rate: number, base: string) => `IVA ${rate} % (base ${base})`, stampDuty: "Timbre fiscal",
    withholding: (rate: number) => `Retención en la fuente ${rate} %`, netCredit: "Abono neto", netToPay: "Neto a pagar", alreadyPaid: "Ya pagado", balanceDue: "Pendiente",
    payments: "Pagos", no: "N.º", method: "Medio", voided: "Anulado",
    payTitleClient: "Registrar un cobro", payTitleSupplier: "Pagar al proveedor",
    amountLeft: (left: string) => `Importe (pendiente ${left})`, paymentMethod: "Medio de pago", paymentRef: "Referencia (n.º de cheque, transferencia…)",
    paymentSaved: "Pago registrado.", payNotice: "Se rechaza un pago excesivo. Un pago parcial deja la factura en «pago parcial».",
    sendTitle: "Enviar por correo", to: "Destinatario", subject: "Asunto", message: "Mensaje", sent: "Correo enviado con el PDF adjunto.",
    cancelTitle: "Anular el documento", reason: "Motivo", confirmCancel: "Confirmar la anulación", cancelled: "Documento anulado.",
    voidTitle: (no: string) => `Anular el pago ${no}`, voidReason: "Motivo (obligatorio)", reasonRequired: "El motivo es obligatorio.",
    voidButton: "Anular el pago", voided2: "Pago anulado, asiento revertido.",
    voidNotice: "El asiento contable se revierte. Un pago ya conciliado con el banco no se puede anular.",
    remindTitle: "Reclamar al cliente", remindLevel: "Nivel de reclamación", level1: "1 — Recordatorio amable", level2: "2 — Reclamación firme", level3: "3 — Requerimiento formal",
    remindSend: "Enviar la reclamación", reminded: "Reclamación enviada y registrada en el CRM.",
    creditTitle: "Crear una nota de crédito", creditCreate: "Crear la nota de crédito (borrador)", creditFull: "Abono total (todas las líneas, cantidades pendientes)",
    line: "Línea", invoiced: "Facturado", toCredit: "A abonar", restock: "Devolver al stock", qtyToCredit: (d: string) => `Cantidad a abonar ${d}`, restockAria: "Devolver al stock",
    creditNotice: "La nota de crédito se crea como borrador: podrá revisarla antes de validarla.", creditNeedQty: "Indique al menos una cantidad a abonar.",
  },
  payments: {
    eyebrow: "Pagos y saldos", subtitle: "Diario de cobros/pagos y saldos por antigüedad",
    title: { journal: "Diario de pagos", clients: "Cuentas por cobrar", suppliers: "Cuentas por pagar" },
    export: "Exportar a Excel", from: "Desde", to: "Hasta", direction: "Sentido", all: "Todos", receipts: "Cobros", disbursements: "Pagos",
    periodBalance: "Saldo del período (cobrado − pagado)", empty: "Ningún pago en el período.",
    payment: "Pago", document: "Documento", party: "Tercero", method: "Medio",
    current: "No vencido", d1_30: "1–30 días", d31_60: "31–60 días", d61_90: "61–90 días", d90: "> 90 días", netDue: "Neto pendiente (notas de crédito deducidas)",
    noBalance: "Ningún saldo abierto.", credits: "Notas de crédito", net: "Neto",
  },
};

/** Dictionnaire d'une langue (fr par défaut). */
export function docText(language: string | null | undefined): DocDict {
  return language === "en" ? EN : language === "es" ? ES : FR;
}

/** Textes du module dans la langue de l'écran. */
export function useDocText(): DocDict {
  return docText(useLanguageCode());
}

/** Nom d'un type de document (repli : le libellé renvoyé par l'API). */
export const typeName = (L: DocDict, type: string, fallback?: string) => L.type[type as DocType] ?? fallback ?? type;
