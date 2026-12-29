// components/site/CookieSettingsButton.tsx
// Lien « Gérer les cookies » des pieds de page : rouvre la bannière d'accord pour que le visiteur change d'avis (accepter ou refuser).
// N'est affiché que si la mesure d'audience est active (voir lib/site/analytics.ts).
"use client";
import { OPEN_SETTINGS_EVENT } from "@/lib/site/analytics";
import "./analytics-consent.css";

export default function CookieSettingsButton({ label }: { label: string }) {
  return (
    <button type="button" className="ac-settings-link" onClick={() => window.dispatchEvent(new Event(OPEN_SETTINGS_EVENT))}>
      {label}
    </button>
  );
}
