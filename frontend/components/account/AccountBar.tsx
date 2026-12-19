// components/account/AccountBar.tsx
// Bandeau d'état du compte, posé au-dessus des pages de l'ERP : adresse email à confirmer avec le code reçu par email.
// Inovexa ERP est gratuit et 100 % en ligne : aucun essai, aucune échéance, aucun paiement — rien d'autre à signaler.
//
// Le bandeau ne décide de rien : il affiche ce que répond GET /account. Un compte fermé (suspendu ou fermé par
// l'administrateur) est emmené sur la page « Mon compte », hors de l'ERP.
"use client";
import Link from "next/link";
import { useCallback, useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { api, ApiError } from "@/components/erp/kit";
import { type AccountView } from "@/lib/saas";
import { useSaasTexts, type SaasTexts } from "@/lib/saasTexts";
import { ACCOUNT_PAGE, SETUP_PAGE, getStoredUser, getToken, isPlatformAdmin } from "@/lib/session";

/** L'état du compte est relu toutes les 5 minutes, et à chaque retour sur l'onglet. */
const REFRESH_MS = 5 * 60_000;

/** Message d'une erreur d'API : celui du serveur, ou un texte traduit quand le serveur est injoignable. */
export function apiErrorText(error: unknown, tx: SaasTexts): string {
  if (error instanceof ApiError && error.status === 0) return tx.auth.serverError;
  return error instanceof Error && error.message ? error.message : tx.auth.serverError;
}

// ───────────── Code de vérification de l'adresse email ─────────────

const linkButton: CSSProperties = {
  background: "transparent", border: "none", padding: 0, font: "inherit", fontWeight: 700, cursor: "pointer",
  color: "var(--theme-primary-text, var(--theme-primary))", textDecoration: "underline", textUnderlineOffset: 3,
};

/** Lien vers l'écran où l'on saisit le code à 6 chiffres reçu par email (on peut y demander un nouveau code). */
export function VerifyEmailLink({ style }: { style?: CSSProperties }) {
  const tx = useSaasTexts();
  return <Link href="/auth/verify-email" style={{ ...linkButton, ...style }}>{tx.bar.resend}</Link>;
}

// ───────────── Bandeau ─────────────

const svg = { width: 15, height: 15, viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: 2, strokeLinecap: "round" as const, strokeLinejoin: "round" as const, "aria-hidden": true, style: { flexShrink: 0 } };
const IconMail = () => <svg {...svg}><rect x="3" y="5" width="18" height="14" rx="2" /><path d="M3 7l9 6 9-6" /></svg>;

const rowStyle: CSSProperties = {
  display: "flex", flexWrap: "wrap", alignItems: "center", columnGap: 10, rowGap: 4, minHeight: 36,
  padding: "6px clamp(14px, 3vw, 28px)", fontSize: 13, lineHeight: 1.45, color: "var(--theme-text)",
  borderBottom: "1px solid rgba(var(--theme-primary-rgb, 79, 70, 229), 0.18)", background: "var(--theme-surface)",
};

function BarRow({ icon, children }: { icon: ReactNode; children: ReactNode }) {
  return (
    <div style={rowStyle}>
      <span style={{ display: "inline-flex", color: "var(--theme-primary-text, var(--theme-primary))" }}>{icon}</span>
      {children}
    </div>
  );
}

export default function AccountBar() {
  const tx = useSaasTexts();
  const [view, setView] = useState<AccountView | null>(null);
  const alive = useRef(true);

  const load = useCallback(async () => {
    if (!getToken()) return;
    // Un administrateur de la plateforme ou un transporteur n'a pas de compte client : aucun appel.
    const user = getStoredUser();
    if (user && (isPlatformAdmin(user.role) || user.role === "transporteur")) return;
    try {
      const data = await api<AccountView>("/account");
      if (!alive.current || !data?.account) return;
      // Compte fermé : rechargement complet vers la page « Mon compte » (ou vers la saisie du code de vérification),
      // pour ne rien garder de l'ERP en mémoire.
      if (data.account.blocked) { window.location.replace(data.account.reason === "EMAIL_NOT_VERIFIED" ? "/auth/verify-email" : ACCOUNT_PAGE); return; }
      // Compte neuf dont l'assistant « Configurez votre compte » n'est pas terminé (profil, société, secteur) : on y retourne.
      // Seul le propriétaire est concerné : le serveur ne l'annonce jamais à un membre de l'équipe.
      if (data.account.setupRequired && data.canManage) { window.location.replace(SETUP_PAGE); return; }
      setView(data);
    } catch {
      // Le bandeau est un complément : en cas d'échec il garde son dernier état connu (ou rien), la page affiche ses propres erreurs.
    }
  }, []);

  useEffect(() => {
    alive.current = true;
    void load();
    const whenVisible = () => { if (document.visibilityState === "visible") void load(); };
    document.addEventListener("visibilitychange", whenVisible);
    const timer = window.setInterval(whenVisible, REFRESH_MS);
    return () => {
      alive.current = false;
      document.removeEventListener("visibilitychange", whenVisible);
      window.clearInterval(timer);
    };
  }, [load]);

  const account = view?.account ?? null;
  if (!view || !account) return null;

  // Le code part à l'adresse de la personne connectée : le rappel n'est affiché qu'au propriétaire du compte, et
  // seulement si le serveur envoie des emails (sinon il resterait affiché sans que personne puisse y répondre).
  if (account.emailVerified || !view.canManage || view.emailEnabled === false) return null;
  return (
    <div role="region" aria-label={tx.account.state} style={{ paddingTop: "env(safe-area-inset-top, 0px)" }}>
      <BarRow icon={<IconMail />}>
        <span>{tx.bar.verifyEmail}</span>
        <VerifyEmailLink />
      </BarRow>
    </div>
  );
}
