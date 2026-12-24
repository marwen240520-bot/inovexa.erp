"use client";
// components/site/EditionsBlock.tsx
// Page Produits : les 19 éditions d'Inovexa ERP (« Inovexa ERP Commerce », « Inovexa ERP BTP »…), chacune avec son logo, son
// accroche, ses VRAIS modules métier (lib/editionModules.ts, généré depuis le serveur) et le bouton qui ouvre l'inscription avec
// cette édition déjà choisie. Une recherche filtre par métier ou par module. Rendu aussi côté serveur : la liste complète est
// dans le HTML initial (référencement) ; seul le filtre est interactif.
import React, { useMemo, useState } from "react";
import Link from "next/link";
import { EditionLogo } from "@/components/site/EditionLogo";
import { SECTORS, pick } from "@/lib/catalog";
import { isSupportedLanguage, type Lang } from "@/lib/i18n";
import { localizedPath } from "@/lib/site/paths";
import { SECTOR_TEXTS } from "@/lib/site/sectorPages";
import { EDITION_TEXTS, editionHighlights, editionModules, editionName, editionTagline, sortEditions, type EditionLang } from "@/lib/editions";

const norm = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
const tpl = (text: string, values: Record<string, number>) => text.replace(/\{(\w+)\}/g, (_, k: string) => String(values[k] ?? ""));

export function EditionsBlock({ lang, labels }: { lang: string; labels: { modules: string; cta: string } }) {
  const t = EDITION_TEXTS[(lang === "en" || lang === "es" ? lang : "fr") as EditionLang];
  const pageLang: Lang = isSupportedLanguage(lang) ? lang : "fr";
  const seeEdition = SECTOR_TEXTS[pageLang].seeEdition;
  const [query, setQuery] = useState("");
  const editions = useMemo(
    () => sortEditions(SECTORS).map((sector) => ({
      code: sector.code,
      name: editionName(sector.code, lang, pick(sector.name, lang)),
      tagline: editionTagline(sector.code, lang) || pick(sector.name, lang),
      desc: pick(sector.desc, lang),
      mods: editionModules(sector.code, lang),
      facts: editionHighlights(sector.code),
    })),
    [lang],
  );
  const shown = useMemo(() => {
    const q = norm(query.trim());
    if (!q) return editions;
    return editions.filter((e) => norm(`${e.name} ${e.tagline} ${e.desc} ${e.mods.map((m) => m.label).join(" ")}`).includes(q));
  }, [editions, query]);
  const unit = (n: number) => (n === 1 ? t.unitOne : t.unitMany);
  return (
    <>
      <div className="st-ed-tools">
        <input type="search" className="st-ed-search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder={t.search} aria-label={t.search} autoComplete="off" />
        <p className="st-ed-count" role="status" aria-live="polite">{tpl(t.found, { n: shown.length, total: editions.length })}</p>
      </div>
      <p className="st-ed-core">{t.core}</p>
      {shown.length === 0 ? <p className="st-ed-none">{t.none}</p> : (
        <div className="st-sectors">
          {shown.map((e) => (
            <article key={e.code} className="st-sector" id={`sector-${e.code}`} data-edition={e.code}>
              <header>
                <EditionLogo code={e.code} size="md" />
                <div>
                  <h3>
                    <Link href={localizedPath(`/sectors/${e.code}`, pageLang)}>{e.name}</Link>
                  </h3>
                  <p className="st-sector-tag">{e.tagline}</p>
                </div>
              </header>
              <p>{e.desc}</p>
              <p className="st-sector-label">{labels.modules}</p>
              <ul className="st-sector-mods">
                {e.mods.map((m) => <li key={m.key}>{m.label}</li>)}
              </ul>
              {e.facts.invoice + e.facts.stock + e.facts.workflow > 0 ? (
                <ul className="st-sector-facts">
                  {e.facts.invoice ? <li><span aria-hidden="true">✓</span> {cap(t.invoice)} · {e.facts.invoice} {unit(e.facts.invoice)}</li> : null}
                  {e.facts.stock ? <li><span aria-hidden="true">✓</span> {cap(t.stock)} · {e.facts.stock} {unit(e.facts.stock)}</li> : null}
                  {e.facts.workflow ? <li><span aria-hidden="true">✓</span> {cap(t.workflow)} · {e.facts.workflow} {unit(e.facts.workflow)}</li> : null}
                </ul>
              ) : null}
              <p className="st-sector-links">
                <Link href={localizedPath(`/sectors/${e.code}`, pageLang)} className="st-sector-more">{seeEdition}</Link>
              </p>
              <Link href={`/auth/register?sector=${e.code}`} className="st-sector-cta">{labels.cta} →</Link>
            </article>
          ))}
        </div>
      )}
    </>
  );
}
