// /dashboard/documents/purchase-orders : « Bons de commande », page du module Factures & devis (voir lib/moduleNav.ts).
import DocumentsList from "../DocumentsList";

export default function PurchaseOrdersPage() {
  return <DocumentsList type="purchase_order" />;
}
