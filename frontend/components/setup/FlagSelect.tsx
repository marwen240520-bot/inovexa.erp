"use client";
// components/setup/FlagSelect.tsx
// Liste déroulante « drapeau + nom » (langue, pays) de l'assistant de configuration. Une liste native (<select>) ne peut pas afficher d'image
// dans ses options ; celle-ci en reprend le comportement — ouverture et choix à la souris, au doigt et au clavier (flèches, début, fin, pages,
// Entrée, Échap), recherche en tapant le début du nom, fermeture quand on clique ailleurs — et suit le schéma ARIA « combobox à choix unique » :
// le focus reste sur le champ, l'option en surbrillance est désignée par aria-activedescendant, les drapeaux sont décoratifs (le nom est
// toujours lu). La logique pure (touches, recherche, place disponible) est dans lib/flagSelect.ts, les styles dans flagSelectStyles.ts.
import React, { useEffect, useRef, useState } from "react";
import { IconChevronDown } from "@/components/auth/AuthShell";
import CountryFlag from "@/components/ui/CountryFlag";
import { LIST_KEYS, extendTyped, isSearching, placeList, stepIndex, typeaheadIndex, type ListKey, type Placement, type Typed } from "@/lib/flagSelect";

export interface FlagOption {
  value: string;
  label: string;
  /** Pays dont on montre le drapeau (la langue « en » montre celui du Royaume-Uni) ; null : pas de drapeau. */
  flag: string | null;
  /** Langue du libellé quand elle diffère de celle de la page (noms de langues écrits dans leur propre langue). */
  lang?: string;
}

interface FlagSelectProps {
  id: string;
  label: string;
  /** Icône du champ, montrée à la place du drapeau quand l'option choisie n'en a pas. */
  icon: React.ReactNode;
  value: string;
  options: readonly FlagOption[];
  onChange: (value: string) => void;
  hint?: React.ReactNode;
  error?: string;
  disabled?: boolean;
}

/** Touches qui ne tapent rien par elles-mêmes (Maj avant une majuscule ne doit pas interrompre la recherche). */
const MODIFIER_KEYS = ["Shift", "Control", "Alt", "AltGraph", "Meta", "CapsLock"];

const IconCheck = () => (
  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={3} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5" /></svg>
);

export default function FlagSelect({ id, label, icon, value, options, onChange, hint, error, disabled }: FlagSelectProps) {
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const [place, setPlace] = useState<Placement>({ up: false, size: "l" });
  const root = useRef<HTMLDivElement>(null);
  const control = useRef<HTMLDivElement>(null);
  const list = useRef<HTMLUListElement>(null);
  const typed = useRef<Typed>({ text: "", at: 0 });
  // À l'ouverture, l'option choisie est centrée dans la liste ; ensuite on se contente de garder l'option en surbrillance visible.
  const centerNext = useRef(false);
  // Dernière position réelle de la souris : une liste qui défile sous un pointeur immobile ne doit pas changer l'option du clavier.
  const pointer = useRef({ x: -1, y: -1 });

  const selected = options.findIndex((option) => option.value === value);
  const current = selected >= 0 ? options[selected] : null;
  const labelId = `${id}-label`;
  const listId = `${id}-list`;
  const optionId = (index: number) => `${id}-opt-${index}`;
  const describedBy = [error ? `${id}-err` : "", hint ? `${id}-hint` : ""].filter(Boolean).join(" ") || undefined;

  const openList = (at: number) => {
    const box = control.current?.getBoundingClientRect();
    if (box) setPlace(placeList(window.innerHeight - box.bottom - 16, box.top - 16));
    centerNext.current = true;
    setActive(at);
    setOpen(true);
  };

  const commit = (index: number) => {
    const option = options[index];
    setOpen(false);
    if (option && option.value !== value) onChange(option.value);
  };

  const onKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (disabled || e.nativeEvent.isComposing) return;
    const key = e.key;
    if (MODIFIER_KEYS.includes(key)) return;
    const now = Date.now();

    // Recherche en tapant : les lettres se cumulent (« mar » → Maroc), l'espace en fait partie tant que la frappe est en cours.
    if (key.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey && (key !== " " || isSearching(typed.current, now))) {
      e.preventDefault();
      typed.current = extendTyped(typed.current, key, now);
      const found = typeaheadIndex(options.map((option) => option.label), typed.current.text, open ? active : selected);
      if (open) { if (found >= 0) setActive(found); } else openList(found >= 0 ? found : Math.max(selected, 0));
      return;
    }
    // Toute autre touche (flèches, début, fin, Entrée, Échap…) met fin à la recherche en cours : la prochaine lettre en commence une nouvelle.
    typed.current = { text: "", at: 0 };

    if (!open) {
      if (key === "ArrowDown" || key === "ArrowUp" || key === "Enter" || key === " ") { e.preventDefault(); openList(Math.max(selected, 0)); }
      else if (key === "Home" || key === "End") { e.preventDefault(); openList(stepIndex(key, selected, options.length)); }
      return;
    }

    if (e.altKey && key === "ArrowUp") { e.preventDefault(); commit(active); return; }
    if (LIST_KEYS.includes(key)) { e.preventDefault(); setActive(stepIndex(key as ListKey, active, options.length)); return; }
    if (key === "Enter" || key === " ") { e.preventDefault(); commit(active); return; }
    if (key === "Escape") { e.preventDefault(); setOpen(false); return; }
    // Tab valide l'option en surbrillance puis laisse le focus passer au champ suivant.
    if (key === "Tab" && active >= 0) commit(active);
  };

  const toggle = () => {
    if (disabled) return;
    if (open) setOpen(false);
    else openList(Math.max(selected, 0));
  };

  const hover = (index: number) => (e: React.PointerEvent) => {
    if (pointer.current.x === e.clientX && pointer.current.y === e.clientY) return;
    pointer.current = { x: e.clientX, y: e.clientY };
    if (index !== active) setActive(index);
  };

  // Un clic ou un toucher en dehors du champ ferme la liste.
  useEffect(() => {
    if (!open) return;
    const away = (e: PointerEvent) => { if (!root.current?.contains(e.target as Node)) setOpen(false); };
    document.addEventListener("pointerdown", away, true);
    return () => document.removeEventListener("pointerdown", away, true);
  }, [open]);

  // L'option en surbrillance reste visible dans la liste (on ne fait défiler que la liste, jamais la page).
  useEffect(() => {
    const box = list.current;
    const item = box?.children[active] as HTMLElement | undefined;
    if (!open || !box || !item) return;
    if (centerNext.current) {
      centerNext.current = false;
      box.scrollTop = Math.max(0, item.offsetTop - (box.clientHeight - item.offsetHeight) / 2);
    } else if (item.offsetTop < box.scrollTop) {
      box.scrollTop = item.offsetTop - 6;
    } else if (item.offsetTop + item.offsetHeight > box.scrollTop + box.clientHeight) {
      box.scrollTop = item.offsetTop + item.offsetHeight - box.clientHeight + 6;
    }
  }, [open, active]);

  return (
    <div className="lg-field" ref={root}>
      <span id={labelId} className="lg-label" onClick={() => control.current?.focus()}>{label}</span>
      <div className="lg-input-wrap">
        <span className="lg-input-icon">{current?.flag ? <CountryFlag code={current.flag} eager /> : icon}</span>
        <div
          ref={control}
          id={id}
          role="combobox"
          tabIndex={disabled ? -1 : 0}
          className="lg-input lg-select fs-control"
          aria-labelledby={labelId}
          aria-haspopup="listbox"
          aria-expanded={open}
          aria-controls={listId}
          aria-activedescendant={open && active >= 0 ? optionId(active) : undefined}
          aria-disabled={disabled ? true : undefined}
          aria-invalid={error ? true : undefined}
          aria-describedby={describedBy}
          lang={current?.lang}
          onClick={toggle}
          onKeyDown={onKeyDown}
          onBlur={() => setOpen(false)}
        >
          <span className="fs-text">{current?.label ?? ""}</span>
        </div>
        <span className="lg-select-arrow"><IconChevronDown /></span>
        {open ? (
          <ul
            ref={list}
            id={listId}
            role="listbox"
            aria-labelledby={labelId}
            tabIndex={-1}
            className="fs-list"
            data-up={place.up ? "true" : "false"}
            data-size={place.size}
            // Le champ garde le focus : un appui dans la liste (même sur sa barre de défilement) ne doit pas le lui retirer.
            onMouseDown={(e) => e.preventDefault()}
          >
            {options.map((option, index) => (
              <li
                key={option.value}
                id={optionId(index)}
                role="option"
                lang={option.lang}
                aria-selected={index === selected}
                data-value={option.value}
                data-active={index === active ? "true" : undefined}
                className="fs-opt"
                onClick={() => commit(index)}
                onPointerMove={hover(index)}
              >
                <CountryFlag code={option.flag} />
                <span className="fs-label">{option.label}</span>
                {index === selected ? <span className="fs-check"><IconCheck /></span> : null}
              </li>
            ))}
          </ul>
        ) : null}
      </div>
      {error ? <p id={`${id}-err`} className="lg-field-error">{error}</p> : null}
      {hint ? <p id={`${id}-hint`} className="lg-hint">{hint}</p> : null}
    </div>
  );
}
