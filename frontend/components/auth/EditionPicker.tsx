"use client";
// components/auth/EditionPicker.tsx
// Première étape de l'inscription : la personne choisit son édition Inovexa (logo + nom, ex. « Inovexa ERP Commerce ») AVANT
// de remplir le formulaire. Chaque carte montre ce que l'édition apporte : l'accroche et les modules métier du secteur
// (ceux du serveur, voir lib/editionModules.ts). Une fois choisie, l'édition reste rappelée en haut du formulaire (EditionChip)
// avec la liste de ses modules et un bouton pour en changer. Aucune donnée n'est envoyée ici : l'édition n'est que le code
// du secteur déjà géré par l'inscription.
import React, { useMemo, useState } from "react";
import { EditionLogo } from "@/components/site/EditionLogo";
import { MODULE_INFO, pick, type CatalogModule } from "@/lib/catalog";
import { EDITION_TEXTS, editionModules, editionName, editionTagline, sortEditions, type EditionLang, type EditionModuleView } from "@/lib/editions";
import { fill } from "@/lib/saasTexts";

export interface EditionOption { code: string; label: string; modules: string[] }

const PREVIEW = 3;
const textsFor = (lang: string) => EDITION_TEXTS[(lang === "en" || lang === "es" ? lang : "fr") as EditionLang];
const norm = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

/**
 * Modules à présenter pour une édition : ceux de son secteur. Un secteur ajouté par l'administrateur n'a pas de modules
 * métier connus du site : on présente alors les modules généraux que le serveur lui a activés.
 */
export function editionModuleList(code: string, language: string, coreKeys: string[]): EditionModuleView[] {
  const specific = editionModules(code, language);
  if (specific.length) return specific;
  return coreKeys
    .filter((m) => m !== "dashboard" && m in MODULE_INFO)
    .map((m) => ({ key: m, label: pick(MODULE_INFO[m as CatalogModule].label, language), badges: [] }));
}

const CSS = `
.ed-pick { display: flex; flex-direction: column; gap: 14px; }
.ed-pick-lead { margin: 0; color: var(--lg-muted, #cfc8e8); font-size: 14px; line-height: 1.5; }
.ed-pick-search { width: 100%; box-sizing: border-box; padding: 11px 14px; border-radius: 12px; border: 1px solid var(--lg-input-border, rgba(255,255,255,.16)); background: var(--lg-input-bg, rgba(0,0,0,.25)); color: var(--lg-text, #fff); font: inherit; font-size: 14px; }
.ed-pick-search:focus-visible { outline: 2px solid var(--lg-accent, #C4B5FD); outline-offset: 2px; }
.ed-pick-grid { list-style: none; margin: 0; padding: 0; display: grid; grid-template-columns: repeat(auto-fill, minmax(340px, 1fr)); gap: 10px; }
.ed-pick-grid > li { display: flex; }
.ed-card { display: flex; align-items: flex-start; gap: 12px; width: 100%; text-align: start; padding: 13px; border-radius: 14px; cursor: pointer; font: inherit; color: var(--lg-text, #fff); background: var(--lg-chip-bg, rgba(255,255,255,.08)); border: 1px solid var(--lg-chip-border, rgba(255,255,255,.18)); transition: transform .15s ease, border-color .15s ease, background .15s ease; }
.ed-card:hover { transform: translateY(-2px); border-color: var(--lg-accent, #C4B5FD); }
.ed-card:focus-visible { outline: 2px solid var(--lg-accent, #C4B5FD); outline-offset: 2px; }
.ed-card-body { display: block; min-width: 0; flex: 1; }
.ed-card-name { display: block; font-weight: 700; font-size: 14.5px; line-height: 1.25; }
.ed-card-tag { display: block; margin-top: 3px; font-size: 12.5px; line-height: 1.4; color: var(--lg-muted, #cfc8e8); }
.ed-card-mods { display: flex; flex-wrap: wrap; gap: 5px; margin-top: 9px; }
.ed-mod { display: inline-block; padding: 2px 9px; border-radius: 999px; font-size: 11.5px; font-weight: 600; line-height: 1.5; color: var(--lg-text, #fff); background: var(--lg-chip-bg, rgba(255,255,255,.08)); border: 1px solid var(--lg-chip-border, rgba(255,255,255,.18)); }
.ed-mod-more { color: var(--lg-faint, rgba(233,227,255,.6)); border-style: dashed; }
.ed-pick-none { margin: 0; text-align: center; color: var(--lg-muted, #cfc8e8); font-size: 14px; }
.ed-pick-help { margin: 0; text-align: center; font-size: 13px; color: var(--lg-muted, #cfc8e8); }
.ed-chip { margin: 0 0 16px; padding: 14px; border-radius: 14px; background: var(--lg-chip-bg, rgba(255,255,255,.08)); border: 1px solid var(--lg-chip-border, rgba(255,255,255,.18)); }
.ed-chip:focus-visible { outline: 2px solid var(--lg-accent, #C4B5FD); outline-offset: 2px; }
.ed-chip-head { display: flex; align-items: center; gap: 12px; }
.ed-chip-text { flex: 1; min-width: 0; }
.ed-chip-kicker { display: block; font-size: 11.5px; letter-spacing: .4px; text-transform: uppercase; color: var(--lg-faint, rgba(233,227,255,.6)); }
.ed-chip-name { display: block; font-weight: 700; font-size: 15.5px; }
.ed-chip-tag { display: block; margin-top: 2px; font-size: 12.5px; line-height: 1.4; color: var(--lg-muted, #cfc8e8); }
.ed-chip-change { flex-shrink: 0; background: none; border: 0; padding: 6px 4px; font: inherit; font-size: 13px; color: var(--lg-accent, #C4B5FD); text-decoration: underline; text-underline-offset: 3px; cursor: pointer; }
.ed-chip-change:focus-visible { outline: 2px solid var(--lg-accent, #C4B5FD); outline-offset: 2px; border-radius: 6px; }
.ed-chip-change:disabled { opacity: .5; cursor: default; }
/* Téléphone : le lien « Changer d'édition » passe sous le nom au lieu de l'écraser en colonne étroite. */
@media (max-width: 480px) {
  .ed-chip-head { flex-wrap: wrap; }
  .ed-chip-change { flex: 0 0 100%; padding: 2px 0 0; text-align: left; }
}
.ed-chip-mods { margin-top: 12px; padding-top: 12px; border-top: 1px solid var(--lg-chip-border, rgba(255,255,255,.18)); }
.ed-chip-modlabel { display: block; margin-bottom: 7px; font-size: 11.5px; letter-spacing: .4px; text-transform: uppercase; color: var(--lg-faint, rgba(233,227,255,.6)); }
.ed-mods { list-style: none; margin: 0; padding: 0; display: flex; flex-wrap: wrap; gap: 6px; }
.ed-chip-core { display: block; margin-top: 9px; font-size: 12px; line-height: 1.45; color: var(--lg-faint, rgba(233,227,255,.6)); }
@media (max-width: 640px) { .ed-pick-grid { grid-template-columns: 1fr; } }
`;

/** Grille des éditions : un clic choisit l'édition et fait apparaître le formulaire. */
export function EditionPicker({ options, language, onPick }: { options: EditionOption[]; language: string; onPick: (code: string) => void }) {
  const t = textsFor(language);
  const [query, setQuery] = useState("");
  const items = useMemo(
    () => sortEditions(options).map((o) => ({
      code: o.code,
      name: editionName(o.code, language, o.label),
      tagline: editionTagline(o.code, language),
      mods: editionModuleList(o.code, language, o.modules),
    })),
    [options, language],
  );
  const shown = useMemo(() => {
    const q = norm(query.trim());
    if (!q) return items;
    return items.filter((o) => norm(`${o.name} ${o.tagline} ${o.mods.map((m) => m.label).join(" ")}`).includes(q));
  }, [items, query]);
  const hasGeneral = options.some((o) => o.code === "other");
  return (
    <section className="ed-pick" aria-label={t.title}>
      <style>{CSS}</style>
      <p className="ed-pick-lead">{t.lead}</p>
      <input
        type="search"
        className="ed-pick-search"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        // « Entrée » dans la recherche ne doit pas envoyer le formulaire qui contient la liste (l'assistant de configuration).
        onKeyDown={(e) => { if (e.key === "Enter") e.preventDefault(); }}
        placeholder={t.search}
        aria-label={t.search}
        autoComplete="off"
      />
      {shown.length === 0 ? <p className="ed-pick-none" role="status">{t.none}</p> : (
        <ul className="ed-pick-grid">
          {shown.map((o) => (
            <li key={o.code}>
              <button type="button" className="ed-card" data-edition={o.code} onClick={() => onPick(o.code)} aria-labelledby={`ed-name-${o.code}`} aria-describedby={`ed-tag-${o.code}`}>
                <EditionLogo code={o.code} size="md" />
                <span className="ed-card-body">
                  <span className="ed-card-name" id={`ed-name-${o.code}`}>{o.name}</span>
                  {o.tagline ? <span className="ed-card-tag" id={`ed-tag-${o.code}`}>{o.tagline}</span> : null}
                  {o.mods.length ? (
                    <span className="ed-card-mods">
                      {o.mods.slice(0, PREVIEW).map((m) => <span key={m.key} className="ed-mod">{m.label}</span>)}
                      {o.mods.length > PREVIEW ? <span className="ed-mod ed-mod-more">{fill(t.more, { n: String(o.mods.length - PREVIEW) })}</span> : null}
                    </span>
                  ) : null}
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
      {hasGeneral ? (
        <p className="ed-pick-help">
          {t.notSure}{" "}
          <button type="button" className="ed-chip-change" onClick={() => onPick("other")}>{t.pickGeneral}</button>
        </p>
      ) : null}
    </section>
  );
}

/** Édition choisie, rappelée en haut du formulaire avec ses modules métier, et le bouton pour en changer. */
export function EditionChip({ code, label, language, coreModules = [], disabled, onChange }: { code: string; label: string; language: string; coreModules?: string[]; disabled?: boolean; onChange: () => void }) {
  const t = textsFor(language);
  const tagline = editionTagline(code, language);
  const mods = editionModuleList(code, language, coreModules);
  return (
    <div className="ed-chip" id="rg-sector" tabIndex={-1}>
      <style>{CSS}</style>
      <div className="ed-chip-head">
        <EditionLogo code={code} size="md" />
        <span className="ed-chip-text">
          <span className="ed-chip-kicker">{t.chosen}</span>
          <span className="ed-chip-name">{editionName(code, language, label)}</span>
          {tagline ? <span className="ed-chip-tag">{tagline}</span> : null}
        </span>
        <button type="button" className="ed-chip-change" onClick={onChange} disabled={disabled}>{t.change}</button>
      </div>
      {mods.length ? (
        <div className="ed-chip-mods" id="rg-sector-hint">
          <span className="ed-chip-modlabel">{t.specific}</span>
          <ul className="ed-mods">{mods.map((m) => <li key={m.key} className="ed-mod">{m.label}</li>)}</ul>
          <span className="ed-chip-core">{t.core}</span>
        </div>
      ) : null}
    </div>
  );
}
