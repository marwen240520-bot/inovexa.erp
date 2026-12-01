// /dashboard/documents/supplier-invoices : « Factures fournisseurs », page du module Factures & devis (voir lib/moduleNav.ts).
import DocumentsList from "../DocumentsList";

export default function SupplierInvoicesPage() {
  return <DocumentsList type="supplier_invoice" />;
}
