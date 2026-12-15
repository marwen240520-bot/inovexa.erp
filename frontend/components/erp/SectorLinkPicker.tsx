"use client";
import React, { useEffect, useState } from "react";
import { Field, inputStyle } from "@/components/erp/kit";

export interface PickOption { id: number; label: string }

/**
 * Sélecteur d'une fiche liée (client, fournisseur, produit, employé, enregistrement parent) : on cherche par nom, on choisit dans la
 * liste, la fiche choisie s'affiche avec une croix pour la retirer. Le serveur revérifie l'identifiant dans la société.
 */
export function SectorLinkPicker({ label, valueId, valueLabel, onChange, search, tx }: {
  label: string; valueId: number | null; valueLabel: string | null;
  onChange: (id: number | null, label: string | null) => void;
  search: (q: string) => Promise<PickOption[]>;
  tx: { search: string; none: string; remove: string };
}) {
  const [q, setQ] = useState("");
  const [options, setOptions] = useState<PickOption[]>([]);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    const t = window.setTimeout(() => {
      search(q.trim()).then((o) => { if (!cancelled) setOptions(o); }, () => { if (!cancelled) setOptions([]); });
    }, 250);
    return () => { cancelled = true; window.clearTimeout(t); };
  }, [q, open, search]);

  return (
    <Field label={label} grow>
      {valueId ? (
        <div className="flex items-center justify-between gap-2 rounded-lg border border-[var(--theme-border)] px-2.5 py-1.5 text-sm">
          <span className="truncate font-semibold">{valueLabel || `#${valueId}`}</span>
          <button type="button" aria-label={tx.remove} title={tx.remove} className="cursor-pointer border-0 bg-transparent px-1 text-base leading-none text-[var(--theme-text-secondary)]" onClick={() => onChange(null, null)}>×</button>
        </div>
      ) : (
        <div className="relative">
          <input value={q} onChange={(e) => { setQ(e.target.value); setOpen(true); }} onFocus={() => setOpen(true)} placeholder={tx.search} style={inputStyle} maxLength={100} />
          {open && (
            <div className="absolute inset-x-0 top-full z-20 mt-1 max-h-52 overflow-auto rounded-lg border border-[var(--theme-border)] bg-[var(--theme-surface)] shadow-lg">
              {options.length === 0 ? <div className="px-3 py-2 text-[13px] text-[var(--theme-text-secondary)]">{tx.none}</div> : options.map((o) => (
                <button key={o.id} type="button" className="block w-full cursor-pointer border-0 bg-transparent px-3 py-2 text-left text-sm hover:bg-[var(--theme-surface-hover)]" onClick={() => { onChange(o.id, o.label); setOpen(false); setQ(""); }}>
                  {o.label}
                </button>
              ))}
            </div>
          )}
        </div>
      )}
    </Field>
  );
}
