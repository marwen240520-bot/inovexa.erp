import type { ReactNode } from "react";
import AnalyticsApp from "./AnalyticsApp";

// Le layout garde l'analytique en place pendant qu'on passe d'une page à l'autre (/dashboard/analytics, /sales,
// /products, /clients, /orders, /invoices, /employees, /logistics) : les données et les graphiques restent.
export default function AnalyticsLayout({ children }: { children: ReactNode }) {
  return (
    <>
      <AnalyticsApp />
      {children}
    </>
  );
}
