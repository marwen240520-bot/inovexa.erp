// /dashboard/documents/credit-notes : « Avoirs », page du module Factures & devis (voir lib/moduleNav.ts).
import DocumentsList from "../DocumentsList";

export default function CreditNotesPage() {
  return <DocumentsList type="credit_note" />;
}
