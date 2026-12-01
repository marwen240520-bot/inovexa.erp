// /dashboard/documents/goods-receipts : « Réceptions », page du module Factures & devis (voir lib/moduleNav.ts).
import DocumentsList from "../DocumentsList";

export default function GoodsReceiptsPage() {
  return <DocumentsList type="goods_receipt" />;
}
