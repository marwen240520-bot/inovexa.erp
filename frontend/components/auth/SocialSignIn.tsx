"use client";
// components/auth/SocialSignIn.tsx
// Bouton « Continuer avec Google » des écrans de connexion et d'inscription.
// Il n'apparaît que si le serveur est configuré pour lui (GET /public/config) ; sinon le bloc entier (bouton et
// séparateur « ou ») n'est pas rendu.
import React, { useState } from "react";
import GoogleButton from "@/components/auth/GoogleButton";
import { AuthDivider, AuthMessage, useAuthTexts } from "@/components/auth/AuthShell";
import { usePublicConfig } from "@/lib/publicConfig";
import type { SocialProvider } from "@/lib/authFlow";

export interface SocialCredential {
  provider: SocialProvider;
  /** Jeton d'identité remis par le fournisseur : le nom et l'adresse y figurent, l'API les lit après l'avoir vérifié. */
  token: string;
}

export const PROVIDER_NAMES: Record<SocialProvider, string> = { google: "Google" };

export default function SocialSignIn({
  mode,
  onCredential,
  disabled = false,
  dividerPosition = "before",
}: {
  /** Formule affichée sur le bouton Google : connexion ou inscription. */
  mode: "login" | "register";
  onCredential: (credential: SocialCredential) => void;
  disabled?: boolean;
  /** Séparateur « ou » avant le bouton (sous un formulaire) ou après (au-dessus d'un formulaire). */
  dividerPosition?: "before" | "after";
}) {
  const config = usePublicConfig();
  const { tx, ui } = useAuthTexts();
  const [googleFailed, setGoogleFailed] = useState(false);

  const googleId = config?.googleClientId || null;
  if (!googleId) return null;

  // Le bouton était prévu mais n'a pas pu s'afficher (script bloqué) : on le dit, sans séparateur orphelin.
  if (googleFailed) return <AuthMessage tone="info">{ui.googleUnavailable}</AuthMessage>;

  const divider = <AuthDivider label={tx.or} />;
  return (
    <div className="lg-social">
      {dividerPosition === "before" ? divider : null}
      <div className="lg-social-buttons">
        <GoogleButton
          clientId={googleId}
          text={mode === "register" ? "signup_with" : "continue_with"}
          disabled={disabled}
          onCredential={(token) => onCredential({ provider: "google", token })}
          onError={() => setGoogleFailed(true)}
        />
      </div>
      {dividerPosition === "after" ? divider : null}
    </div>
  );
}
