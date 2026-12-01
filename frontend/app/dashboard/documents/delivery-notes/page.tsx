// /dashboard/documents/delivery-notes : « Bons de livraison », page du module Factures & devis (voir lib/moduleNav.ts).
import DocumentsList from "../DocumentsList";

export default function DeliveryNotesPage() {
  return <DocumentsList type="delivery_note" />;
}
