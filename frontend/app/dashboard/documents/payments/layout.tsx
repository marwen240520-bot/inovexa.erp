import type { ReactNode } from "react";
import PaymentsApp from "./PaymentsApp";

// Le layout garde l'écran des règlements en place pendant qu'on passe d'une page à l'autre
// (/dashboard/documents/payments, /clients, /suppliers) : la période choisie et les données restent.
export default function PaymentsLayout({ children }: { children: ReactNode }) {
  return (
    <>
      <PaymentsApp />
      {children}
    </>
  );
}
