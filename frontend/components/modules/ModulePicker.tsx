"use client";
// components/modules/ModulePicker.tsx
// Sélecteur de modules, en groupes REPLIÉS au départ : l'étape « Modules » de l'assistant de configuration (/setup) et la page
// « Modules et secteur » (/dashboard/modules) l'utilisent tous les deux, avec les mêmes groupes que la barre latérale.
//
//  - Un groupe se déplie par son en-tête (bouton avec aria-expanded) ; tous les groupes sont fermés à l'ouverture de l'écran, même ceux
//    qui contiennent des modules déjà cochés : la pastille « 2 / 6 » dit ce qu'ils contiennent sans les ouvrir.
//  - La case de l'en-tête coche ou décoche tout le groupe (état « partiel » si seulement une partie est cochée).
//  - Le composant ne garde que l'état « ouvert / fermé » ; la sélection appartient à l'écran qui l'utilise (onChange reçoit la nouvelle sélection).
// Les règles de sélection sont dans lib/modulePicker.ts (testées) ; les couleurs suivent le thème de l'application (skin « app ») ou celui
// des écrans d'accès (skin « auth », variables --lg-*).
import React, { useEffect, useRef, useState } from "react";
import { ModuleIcon, MODULE_ICON_PATHS, type ModuleIconKey } from "@/components/site/ModuleIcon";
import { groupCountLabel, summarize, toggleGroup, toggleModule, type PickerLayout } from "@/lib/modulePicker";
import type { ModulePickerTexts } from "@/lib/modulePickerTexts";
import { fill } from "@/lib/saasTexts";

export const MODULE_PICKER_STYLES = `
.mp-root { --mp-text: var(--theme-text, #111827); --mp-muted: var(--theme-text-secondary, #6b7280); --mp-line: var(--theme-border, #e5e7eb); --mp-card: var(--theme-surface, #fff); --mp-hover: var(--theme-surface-hover, #f3f4f6); --mp-accent: var(--theme-primary, #4f46e5); --mp-accent-rgb: var(--theme-primary-rgb, 79, 70, 229); display: flex; flex-direction: column; gap: 10px; color: var(--mp-text); text-align: start; }
.mp-root[data-skin="auth"] { --mp-text: var(--lg-text, #fff); --mp-muted: var(--lg-muted, #cfc8e8); --mp-line: var(--lg-chip-border, rgba(255,255,255,.18)); --mp-card: var(--lg-chip-bg, rgba(255,255,255,.08)); --mp-hover: rgba(255,255,255,.12); --mp-accent: var(--lg-accent, #C4B5FD); --mp-accent-rgb: 139, 92, 246; }
.mp-group { border: 1px solid var(--mp-line); border-radius: 14px; background: var(--mp-card); overflow: hidden; }
.mp-head { display: flex; align-items: center; gap: 6px; padding-inline-end: 12px; }
.mp-h { margin: 0; flex: 1 1 auto; min-width: 0; font: inherit; }
.mp-toggle { display: flex; align-items: center; gap: 10px; width: 100%; min-height: 54px; padding: 10px 12px; border: 0; background: transparent; color: var(--mp-text); font: inherit; font-size: 14.5px; font-weight: 700; text-align: start; cursor: pointer; }
.mp-toggle:hover { background: var(--mp-hover); }
.mp-toggle:focus-visible { outline: 2px solid var(--mp-accent); outline-offset: -2px; }
.mp-chev { flex: 0 0 auto; display: inline-flex; color: var(--mp-muted); transition: transform .18s ease; }
.mp-toggle[aria-expanded="true"] .mp-chev { transform: rotate(90deg); }
[dir="rtl"] .mp-chev svg { transform: scaleX(-1); }
.mp-gname { flex: 1 1 auto; min-width: 0; overflow-wrap: anywhere; }
.mp-gcount { flex: 0 0 auto; padding: 2px 9px; border-radius: 999px; border: 1px solid var(--mp-line); font-size: 12px; font-weight: 700; color: var(--mp-muted); }
.mp-gcount[data-state="some"], .mp-gcount[data-state="all"] { color: var(--mp-accent); border-color: rgba(var(--mp-accent-rgb), .5); background: rgba(var(--mp-accent-rgb), .1); }
.mp-gall { display: inline-flex; align-items: center; gap: 6px; flex: 0 0 auto; min-height: 40px; font-size: 12.5px; font-weight: 600; color: var(--mp-muted); cursor: pointer; }
.mp-gall input { width: 20px; height: 20px; margin: 0; accent-color: var(--mp-accent); cursor: pointer; }
.mp-gall:has(input:focus-visible) { outline: 2px solid var(--mp-accent); outline-offset: 2px; border-radius: 8px; }
.mp-panel { border-top: 1px solid var(--mp-line); padding: 10px; }
.mp-panel[hidden] { display: none; }
.mp-list { list-style: none; margin: 0; padding: 0; display: grid; grid-template-columns: repeat(auto-fill, minmax(250px, 1fr)); gap: 8px; }
.mp-mod { display: flex; gap: 10px; align-items: flex-start; min-height: 56px; padding: 10px 12px; border-radius: 11px; border: 1.5px solid var(--mp-line); background: transparent; cursor: pointer; min-width: 0; }
.mp-mod input { width: 20px; height: 20px; margin: 2px 0 0; flex: 0 0 auto; accent-color: var(--mp-accent); cursor: pointer; }
.mp-mod.is-on { border-color: rgba(var(--mp-accent-rgb), .6); background: rgba(var(--mp-accent-rgb), .08); }
.mp-mod:has(input:focus-visible) { outline: 2px solid var(--mp-accent); outline-offset: 2px; }
.mp-mod[aria-disabled="true"], .mp-gall[aria-disabled="true"] { opacity: .6; cursor: not-allowed; }
.mp-ico { display: inline-flex; align-items: center; justify-content: center; width: 32px; height: 32px; flex: 0 0 auto; border-radius: 9px; color: var(--mp-accent); background: rgba(var(--mp-accent-rgb), .12); }
.mp-body { display: flex; flex-direction: column; gap: 2px; min-width: 0; }
.mp-name { display: flex; flex-wrap: wrap; align-items: center; gap: 6px; font-size: 14px; font-weight: 700; }
.mp-desc { font-size: 12.5px; line-height: 1.45; color: var(--mp-muted); }
.mp-chip { padding: 1px 8px; border-radius: 999px; font-size: 11px; font-weight: 700; color: var(--mp-accent); background: rgba(var(--mp-accent-rgb), .12); border: 1px solid rgba(var(--mp-accent-rgb), .35); }
@media (max-width: 480px) { .mp-list { grid-template-columns: 1fr; } .mp-toggle { padding-inline: 10px; gap: 8px; } }
@media (prefers-reduced-motion: reduce) { .mp-chev { transition: none; } }
`;

const Chevron = () => (
  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.4} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M9 6l6 6-6 6" /></svg>
);

/** Case d'un groupe : l'état « partiel » (indeterminate) ne se règle que par la propriété du champ, jamais par un attribut. */
function GroupCheckbox({ state, disabled, label, onToggle }: { state: "none" | "some" | "all"; disabled?: boolean; label: string; onToggle: () => void }) {
  const ref = useRef<HTMLInputElement>(null);
  useEffect(() => { if (ref.current) ref.current.indeterminate = state === "some"; }, [state]);
  return <input ref={ref} type="checkbox" checked={state === "all"} disabled={disabled} onChange={onToggle} aria-label={label} />;
}

export interface ModulePickerProps {
  /** Préfixe des identifiants (plusieurs sélecteurs possibles dans une page). */
  idPrefix: string;
  skin: "app" | "auth";
  layout: PickerLayout;
  selected: ReadonlySet<string>;
  /** Modules conseillés pour le secteur (pastille « Conseillé »). */
  recommended: ReadonlySet<string>;
  disabled?: boolean;
  labelOf: (key: string) => string;
  descOf: (key: string) => string;
  texts: ModulePickerTexts;
  /** Reçoit la nouvelle sélection (copie) à chaque case cochée ou décochée. */
  onChange: (next: Set<string>) => void;
}

export default function ModulePicker({ idPrefix, skin, layout, selected, recommended, disabled, labelOf, descOf, texts, onChange }: ModulePickerProps) {
  // Tous les groupes sont fermés au départ : on ne garde ici que ceux que la personne ouvre.
  const [open, setOpen] = useState<ReadonlySet<string>>(() => new Set());
  const flip = (id: string) => setOpen((prev) => { const next = new Set(prev); if (next.has(id)) next.delete(id); else next.add(id); return next; });

  const row = (key: string) => {
    const on = selected.has(key);
    return (
      <li key={key}>
        <label className={"mp-mod" + (on ? " is-on" : "")} aria-disabled={disabled ? true : undefined}>
          <input type="checkbox" checked={on} disabled={disabled} onChange={() => onChange(toggleModule(selected, key))} data-module={key} />
          {key in MODULE_ICON_PATHS ? <span className="mp-ico" aria-hidden="true"><ModuleIcon name={key as ModuleIconKey} size={20} /></span> : null}
          <span className="mp-body">
            <span className="mp-name">{labelOf(key)}{recommended.has(key) ? <span className="mp-chip">{texts.recommended}</span> : null}</span>
            <span className="mp-desc">{descOf(key)}</span>
          </span>
        </label>
      </li>
    );
  };

  return (
    <div className="mp-root" data-skin={skin} data-testid="module-picker">
      <style>{MODULE_PICKER_STYLES}</style>
      {layout.groups.map((group) => {
        const summary = summarize(group.keys, selected);
        const isOpen = open.has(group.id);
        const buttonId = `${idPrefix}-${group.id}-btn`;
        const panelId = `${idPrefix}-${group.id}-panel`;
        return (
          <section key={group.id} className="mp-group" data-group={group.id} data-open={isOpen ? "true" : "false"}>
            <div className="mp-head">
              <h3 className="mp-h">
                <button type="button" id={buttonId} className="mp-toggle" aria-expanded={isOpen} aria-controls={panelId} onClick={() => flip(group.id)}>
                  <span className="mp-chev"><Chevron /></span>
                  <span className="mp-gname">{group.label}</span>
                  <span className="mp-gcount" data-state={summary.state} aria-label={fill(texts.groupCount, { n: summary.count, total: summary.total })}>{groupCountLabel(summary)}</span>
                </button>
              </h3>
              <label className="mp-gall" aria-disabled={disabled ? true : undefined}>
                <GroupCheckbox state={summary.state} disabled={disabled} label={fill(texts.groupAll, { group: group.label })} onToggle={() => onChange(toggleGroup(selected, group.keys))} />
                <span aria-hidden="true">{texts.groupAllShort}</span>
              </label>
            </div>
            <div id={panelId} className="mp-panel" role="region" aria-labelledby={buttonId} hidden={!isOpen}>
              <ul className="mp-list">{group.keys.map(row)}</ul>
            </div>
          </section>
        );
      })}
      {layout.others.length ? <ul className="mp-list">{layout.others.map(row)}</ul> : null}
    </div>
  );
}
