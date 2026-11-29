// components/site/CatalogBlocks.tsx
// Blocs des pages publiques tirés du catalogue réel de l'ERP (lib/catalog.ts) : modules, secteurs, ERP gratuit. Ils ne
// sont pas écrits à la main dans les pages : quand un module ou un secteur change dans le catalogue (lui-même contrôlé
// contre le serveur par un test), la page Produits suit. Inovexa ERP est gratuit : aucune formule, aucun prix.
// Composants serveur (aucun état).
import React from "react";
import Link from "next/link";
import { ModuleIcon, ModuleLabel, type ModuleIconKey } from "@/components/site/ModuleIcon";
import { SectorIcon } from "@/components/site/SectorIcon";
import { ALL_MODULES, CATALOG_LANGS, FREE_INCLUDED, FREE_TAGLINE, MODULE_GROUPS, MODULE_INFO, SECTORS, pick } from "@/lib/catalog";

const FREE_VALUE = { fr: "Gratuit", en: "Free", es: "Gratis" };
const FREE_LABEL = { fr: "100 % en ligne, sans carte bancaire", en: "100% online, no bank card", es: "100 % en línea, sin tarjeta" };
const FREE_CTA = { fr: "Créer mon compte gratuit", en: "Create my free account", es: "Crear mi cuenta gratuita" };

/** Chiffres clés calculés sur le catalogue : jamais saisis à la main. Le dernier dit que l'ERP est gratuit. */
export function CatalogStats({ lang, labels }: { lang: string; labels: { modules: string; sectors: string; languages: string; free?: string } }) {
  const items = [
    { value: String(ALL_MODULES.length), label: labels.modules },
    { value: String(SECTORS.length), label: labels.sectors },
    { value: String(CATALOG_LANGS.length), label: labels.languages },
    { value: pick(FREE_VALUE, lang), label: labels.free || pick(FREE_LABEL, lang) },
  ];
  return (
    <dl className="st-stats">
      {items.map((item) => (
        <div key={item.label} className="st-stat">
          <dt>{item.label}</dt>
          <dd>{item.value}</dd>
        </div>
      ))}
    </dl>
  );
}

/** Deux colonnes de hauteur voisine : (vente + pilotage) et (achats, stock, logistique + finance). */
const MODULE_COLUMNS: string[][] = [["commercial", "insights"], ["supply", "finance"]];

/** Tous les modules, par famille, avec ce que chacun fait réellement. */
export function ModulesBlock({ lang }: { lang: string }) {
  const placed = new Set(MODULE_COLUMNS.flat());
  // Une famille ajoutée plus tard au catalogue reste affichée, à la suite de la première colonne.
  const columns = MODULE_COLUMNS.map((ids, i) => [...ids, ...(i === 0 ? MODULE_GROUPS.map((g) => g.id).filter((id) => !placed.has(id)) : [])]);
  return (
    <div className="st-modgroups">
      {columns.map((ids, i) => (
        <div key={i} className="st-modcol">
          {ids.map((id) => MODULE_GROUPS.find((g) => g.id === id)).filter((group) => !!group).map((group) => (
            <section key={group!.id} className="st-modgroup" aria-label={pick(group!.label, lang)}>
              <h3 className="st-modgroup-title">{pick(group!.label, lang)}</h3>
              <ul className="st-mods">
                {group!.modules.map((code) => (
                  <li key={code} className="st-mod" id={`module-${code}`}>
                    <span className="st-mod-ico" aria-hidden="true"><ModuleIcon name={code as ModuleIconKey} size={20} /></span>
                    <div>
                      <h4>{pick(MODULE_INFO[code].label, lang)}</h4>
                      <p>{pick(MODULE_INFO[code].desc, lang)}</p>
                    </div>
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </div>
      ))}
    </div>
  );
}

/** Les secteurs proposés à l'inscription, chacun avec les modules activés d'office. */
export function SectorsBlock({ lang, labels }: { lang: string; labels: { modules: string; cta: string } }) {
  return (
    <div className="st-sectors">
      {SECTORS.map((sector) => (
        <article key={sector.code} className="st-sector" id={`sector-${sector.code}`}>
          <header>
            <span className="st-sector-ico" aria-hidden="true"><SectorIcon code={sector.code} size={22} /></span>
            <h3>{pick(sector.name, lang)}</h3>
          </header>
          <p>{pick(sector.desc, lang)}</p>
          <p className="st-sector-label">{labels.modules}</p>
          <ul className="st-sector-mods">
            {sector.modules.filter((code) => code !== "dashboard").map((code) => <li key={code}><ModuleLabel moduleKey={code} label={pick(MODULE_INFO[code].label, lang)} size={14} gap={5} color="var(--st-accent)" /></li>)}
          </ul>
          <Link href={`/auth/register?sector=${sector.code}`} className="st-sector-cta">{labels.cta} →</Link>
        </article>
      ))}
    </div>
  );
}

/**
 * « ERP gratuit · 100 % en ligne » : ce que comprend l'ERP, sans formule ni prix, et le bouton pour créer son compte.
 * Le titre est celui de la section qui l'accueille : le bloc ne le répète pas.
 */
export function FreeBlock({ lang }: { lang: string }) {
  return (
    <div className="st-free" aria-label={pick(FREE_TAGLINE, lang)}>
      <ul className="st-checks st-free-list">
        {FREE_INCLUDED.map((item) => (
          <li key={item.fr}><span aria-hidden="true">✓</span>{pick(item, lang)}</li>
        ))}
      </ul>
      <p className="st-actions st-free-actions">
        <Link href="/auth/register" className="st-btn">{pick(FREE_CTA, lang)}</Link>
      </p>
    </div>
  );
}

/** Étapes numérotées (comment démarrer…). */
export function StepsBlock({ items }: { items: { title: string; text: string }[] }) {
  return (
    <ol className="st-steps">
      {items.map((item, i) => (
        <li key={i} className="st-step">
          <span className="st-step-n" aria-hidden="true">{i + 1}</span>
          <h3>{item.title}</h3>
          <p>{item.text}</p>
        </li>
      ))}
    </ol>
  );
}
