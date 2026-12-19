"use client";
// components/auth/EditionNote.tsx
// Rappel, en haut du formulaire d'inscription, de l'édition choisie sur le site (lien « Créer mon compte » d'une édition :
// /auth/register?sector=textile) : logo + nom, sans bouton ni formulaire. Le choix lui-même se fait — et se change — à l'étape
// « Secteur » de l'assistant de configuration qui suit l'inscription.
import React from "react";
import { EditionLogo } from "@/components/site/EditionLogo";
import { editionName } from "@/lib/editions";
import { fill } from "@/lib/saasTexts";
import { setupTextsFor } from "@/lib/setupTexts";

const CSS = `
.ed-note { display: flex; align-items: center; gap: 12px; margin: 0 0 16px; padding: 10px 14px; border-radius: 14px; background: var(--lg-chip-bg, rgba(255,255,255,.08)); border: 1px solid var(--lg-chip-border, rgba(255,255,255,.18)); }
.ed-note-text { min-width: 0; font-size: 13.5px; font-weight: 600; line-height: 1.35; color: var(--lg-text, #fff); overflow-wrap: anywhere; }
`;

export function EditionNote({ code, label, language }: { code: string; label: string; language: string }) {
  const name = editionName(code, language, label);
  return (
    <div className="ed-note" data-edition={code}>
      <style>{CSS}</style>
      <EditionLogo code={code} size="sm" />
      <span className="ed-note-text">{fill(setupTextsFor(language).registerEdition, { name })}</span>
    </div>
  );
}
