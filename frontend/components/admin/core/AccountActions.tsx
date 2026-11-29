"use client";
/**
 * Fenêtres d'action sur un compte client : suspendre, fermer, réactiver. Utilisées par la liste des comptes (actions
 * rapides) et par la fiche d'un compte. Inovexa ERP est GRATUIT : il n'y a ni essai à prolonger, ni abonnement à
 * activer ou à corriger — l'administrateur ne fait que modérer l'accès.
 * Chaque fenêtre affiche le message du serveur quand l'action est refusée ; rien n'est décidé dans le navigateur.
 */
import React, { ReactNode, useId, useState } from "react";
import { api, Btn, Field, inputStyle, Modal } from "@/components/erp/kit";
import { ActionTarget, STATUS_META } from "@/components/admin/core/shared";

interface BaseProps {
  target: ActionTarget;
  onClose: () => void;
  /** Appelé après un succès, avec le message à afficher : le parent ferme la fenêtre et recharge ses données. */
  onDone: (message: string) => void;
}

/** Exécution d'une action : bouton désactivé pendant l'appel, message du serveur en cas de refus. */
function useAction(onDone: (message: string) => void) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const run = async (call: () => Promise<unknown>, success: string) => {
    setBusy(true);
    setError(null);
    try {
      await call();
      onDone(success);
    } catch (e: any) {
      setError(e?.message || "L’action a échoué.");
    } finally {
      setBusy(false);
    }
  };
  return { busy, error, setError, run };
}

function FormError({ message }: { message: string | null }) {
  return (
    <div aria-live="assertive">
      {message && (
        <div role="alert" style={{ padding: "9px 12px", borderRadius: 8, border: "1px solid var(--theme-danger, #ef4444)", color: "var(--theme-danger, #ef4444)", fontSize: 14 }}>
          {message}
        </div>
      )}
    </div>
  );
}

const helpStyle: React.CSSProperties = { margin: 0, fontSize: 13, lineHeight: 1.5, color: "var(--theme-text-secondary)" };

function Footer({ formId, busy, onClose, label, variant = "primary" }: { formId: string; busy: boolean; onClose: () => void; label: string; variant?: "primary" | "danger" | "success" }) {
  return (
    <>
      <Btn onClick={onClose} disabled={busy}>Annuler</Btn>
      <Btn type="submit" form={formId} variant={variant} busy={busy}>{label}</Btn>
    </>
  );
}

/** Formulaire d'une fenêtre : la touche Entrée valide, comme le bouton du pied de fenêtre. */
function ActionForm({ id, onSubmit, children }: { id: string; onSubmit: () => void; children: ReactNode }) {
  return (
    <form id={id} onSubmit={(e) => { e.preventDefault(); onSubmit(); }} style={{ display: "flex", flexDirection: "column", gap: 14 }} noValidate>
      {children}
    </form>
  );
}

// ───────────── Suspendre ─────────────

export function SuspendModal({ target, onClose, onDone }: BaseProps) {
  const formId = useId();
  const { busy, error, run } = useAction(onDone);
  const [reason, setReason] = useState("");
  const submit = () => run(() => api(`/admin/accounts/${target.id}/suspend`, { method: "POST", body: { reason: reason.trim() || undefined } }), "Compte suspendu.");
  return (
    <Modal title={`Suspendre le compte — ${target.label}`} onClose={onClose}
      footer={<Footer formId={formId} busy={busy} onClose={onClose} label="Suspendre le compte" variant="danger" />}>
      <ActionForm id={formId} onSubmit={submit}>
        <p style={helpStyle}>
          L’accès à l’ERP est fermé pour la société et toute son équipe, jusqu’à ce que vous réactiviez le compte. Ses données sont conservées.
          Le client est prévenu par email lorsque l’envoi d’emails est configuré ; le motif y figure s’il est renseigné.
        </p>
        <Field label="Motif (facultatif, 200 caractères au plus)">
          <textarea style={{ ...inputStyle, minHeight: 76, resize: "vertical" }} maxLength={200} value={reason} onChange={(e) => setReason(e.target.value)} />
        </Field>
        <FormError message={error} />
      </ActionForm>
    </Modal>
  );
}

// ───────────── Fermer ─────────────

export function CloseModal({ target, onClose, onDone }: BaseProps) {
  const formId = useId();
  const { busy, error, run } = useAction(onDone);
  const [reason, setReason] = useState("");
  const submit = () => run(() => api(`/admin/accounts/${target.id}/close`, { method: "POST", body: { reason: reason.trim() || undefined } }), "Compte fermé.");
  return (
    <Modal title={`Fermer le compte — ${target.label}`} onClose={onClose}
      footer={<Footer formId={formId} busy={busy} onClose={onClose} label="Fermer le compte" variant="danger" />}>
      <ActionForm id={formId} onSubmit={submit}>
        <p style={helpStyle}>
          Le compte passe à l’état « {STATUS_META.CANCELLED.label} » : l’accès à l’ERP est fermé pour la société et son équipe (à sa demande,
          par exemple). Les données sont conservées et vous pourrez réactiver le compte plus tard. Le motif est consigné dans le journal d’activité.
        </p>
        <Field label="Motif (facultatif, 200 caractères au plus)">
          <textarea style={{ ...inputStyle, minHeight: 76, resize: "vertical" }} maxLength={200} value={reason} onChange={(e) => setReason(e.target.value)} />
        </Field>
        <FormError message={error} />
      </ActionForm>
    </Modal>
  );
}

// ───────────── Réactiver ─────────────

export function ReactivateModal({ target, onClose, onDone }: BaseProps) {
  const formId = useId();
  const { busy, error, run } = useAction(onDone);
  const submit = () => run(() => api(`/admin/accounts/${target.id}/reactivate`, { method: "POST" }), "Compte réactivé.");
  return (
    <Modal title={`Réactiver le compte — ${target.label}`} onClose={onClose}
      footer={<Footer formId={formId} busy={busy} onClose={onClose} label="Réactiver le compte" variant="success" />}>
      <ActionForm id={formId} onSubmit={submit}>
        <p style={helpStyle}>
          La suspension ou la fermeture est levée : le compte redevient « {STATUS_META.ACTIVE.label} » et la société retrouve tout de suite son ERP
          gratuit, avec ses données, ses modules et son équipe.
        </p>
        <FormError message={error} />
      </ActionForm>
    </Modal>
  );
}
