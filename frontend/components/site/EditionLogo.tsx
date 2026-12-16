// components/site/EditionLogo.tsx
// Logo d'une édition Inovexa (ex. « Inovexa ERP Commerce ») : pictogramme du secteur + logo Inovexa. Composant serveur ou client.
import React from "react";
import "./edition-logo.css";

export function EditionLogo({ code, size = "md" }: { code: string; size?: "sm" | "md" | "lg" }) {
  return <span className={`ed-logo ed-${size}`} data-edition={code} aria-hidden="true" />;
}
