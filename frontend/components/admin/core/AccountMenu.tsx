"use client";
/**
 * Actions possibles sur un compte, selon son état (liste des comptes et fiche d'un compte).
 *
 * Inovexa ERP est GRATUIT et l'administrateur ne décide rien à la place du client : le secteur et les modules sont
 * choisis par le client lui-même. Il garde seulement la modération du compte : suspendre, réactiver ou fermer.
 * Chaque action ouvre sa fenêtre.
 */
import React, { useState } from "react";
import { Btn } from "@/components/erp/kit";
import { CloseModal, ReactivateModal, SuspendModal } from "@/components/admin/core/AccountActions";
import type { ActionTarget } from "@/components/admin/core/shared";

type Action = "suspend" | "reactivate" | "close";

export function AccountMenu({ target, onDone, compact = false }: {
  target: ActionTarget; onDone: (message: string) => void; compact?: boolean;
}) {
  const [action, setAction] = useState<Action | null>(null);
  const status = target.account.status;
  const close = () => setAction(null);
  const done = (message: string) => { setAction(null); onDone(message); };
  const blocked = status === "SUSPENDED" || status === "CANCELLED";

  const buttons: Array<{ key: Action; label: string; variant?: "primary" | "danger" | "success" | "ghost"; show: boolean }> = [
    { key: "reactivate", label: "Réactiver", variant: "success", show: blocked },
    { key: "suspend", label: "Suspendre", variant: "danger", show: !blocked },
    { key: "close", label: "Fermer le compte", variant: "danger", show: status !== "CANCELLED" && !compact },
  ];
  const visible = buttons.filter((b) => b.show);

  return (
    <>
      <span style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
        {visible.length === 0 ? <span style={{ opacity: 0.6, fontSize: 13 }}>—</span> : null}
        {visible.map((b) => (
          <Btn key={b.key} variant={b.variant || "ghost"} onClick={() => setAction(b.key)} style={compact ? { padding: "5px 10px", fontSize: 13 } : undefined}>{b.label}</Btn>
        ))}
      </span>
      {action === "suspend" ? <SuspendModal target={target} onClose={close} onDone={done} /> : null}
      {action === "reactivate" ? <ReactivateModal target={target} onClose={close} onDone={done} /> : null}
      {action === "close" ? <CloseModal target={target} onClose={close} onDone={done} /> : null}
    </>
  );
}
