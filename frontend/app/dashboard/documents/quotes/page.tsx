// /dashboard/documents/quotes : « Devis », page du module Factures & devis (voir lib/moduleNav.ts).
import DocumentsList from "../DocumentsList";

export default function QuotesPage() {
  return <DocumentsList type="quote" />;
}
