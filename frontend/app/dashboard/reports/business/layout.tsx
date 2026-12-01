import type { ReactNode } from "react";
import BusinessReportsApp from "./BusinessReportsApp";

// Le layout garde les rapports de gestion en place pendant qu'on passe d'une page à l'autre
// (/dashboard/reports/business, /margins, /stock) : la période choisie reste.
export default function BusinessReportsLayout({ children }: { children: ReactNode }) {
  return (
    <>
      <BusinessReportsApp />
      {children}
    </>
  );
}
