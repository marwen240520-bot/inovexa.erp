// /dashboard/documents/supplier-credit-notes : « Avoirs fournisseurs », page du module Factures & devis (voir lib/moduleNav.ts).
import DocumentsList from "../DocumentsList";

export default function SupplierCreditNotesPage() {
  return <DocumentsList type="supplier_credit_note" />;
}
