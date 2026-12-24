// app/(site)/sectors/page.tsx — « Un ERP pour chaque secteur » : les éditions métier d'Inovexa ERP, une carte par secteur.
//   /sectors (français) · /en/sectors · /es/sectors
// Les cartes viennent du catalogue réel (lib/site/sectorPages.ts) ; chacune mène à sa page /sectors/<code>.
import type { Metadata } from "next";
import Link from "next/link";
import Breadcrumbs from "@/components/site/Breadcrumbs";
import { EditionLogo } from "@/components/site/EditionLogo";
import JsonLd from "@/components/site/JsonLd";
import { getSiteLang, siteT } from "@/lib/site/content";
import { localizedPath } from "@/lib/site/paths";
import { SECTOR_CODES, SECTOR_TEXTS, sectorPage } from "@/lib/site/sectorPages";
import { buildPageMetadata, itemListLd, pageGraph, pathsForPage } from "@/lib/site/seo";

export async function generateMetadata(): Promise<Metadata> {
  const lang = await getSiteLang();
  const txt = SECTOR_TEXTS[lang];
  return buildPageMetadata({ lang, title: txt.hubSeoTitle, description: txt.hubSeoDescription, paths: pathsForPage("/sectors") });
}

export default async function SectorsPage() {
  const lang = await getSiteLang();
  const t = siteT(lang);
  const txt = SECTOR_TEXTS[lang];
  const path = localizedPath("/sectors", lang);
  const pages = SECTOR_CODES.map((code) => sectorPage(code, lang)!).filter(Boolean);
  const crumbs = [
    { name: t("nav.home"), path: localizedPath("/", lang) },
    { name: t("nav.sectors"), path },
  ];

  return (
    <div className="st-page st-page-sectors">
      <JsonLd
        data={pageGraph({
          page: { type: "CollectionPage", lang, path, title: txt.hubSeoTitle, description: txt.hubSeoDescription },
          crumbs,
          extra: [itemListLd(pages.map((page) => ({ name: page.name, path: localizedPath(`/sectors/${page.code}`, lang) })))],
        })}
      />
      <section className="st-hero">
        <div className="st-wrap">
          <Breadcrumbs items={crumbs.map((crumb, index) => ({ name: crumb.name, href: index < crumbs.length - 1 ? crumb.path : undefined }))} label={t("breadcrumb.label")} />
          <p className="st-eyebrow">{txt.eyebrow}</p>
          <h1 className="st-h1">{txt.hubTitle}</h1>
          <div className="st-hero-body">
            <p>{txt.hubLead}</p>
          </div>
        </div>
      </section>

      <section className="st-section">
        <div className="st-wrap">
          <div className="st-sectors">
            {pages.map((page) => (
              <article key={page.code} className="st-sector" data-edition={page.code}>
                <header>
                  <EditionLogo code={page.code} size="md" />
                  <div>
                    <h2 className="st-sector-name">
                      <Link href={localizedPath(`/sectors/${page.code}`, lang)}>{page.name}</Link>
                    </h2>
                    <p className="st-sector-tag">{page.tagline}</p>
                  </div>
                </header>
                <p>{page.desc}</p>
                <ul className="st-sector-mods">
                  {page.modules.map((module) => (
                    <li key={module.key}>{module.label}</li>
                  ))}
                </ul>
                <Link href={localizedPath(`/sectors/${page.code}`, lang)} className="st-sector-cta">
                  {txt.seeEdition} →
                </Link>
              </article>
            ))}
          </div>
        </div>
      </section>

      <section className="st-section st-cta-band">
        <div className="st-wrap">
          <header className="st-section-head">
            <h2 className="st-h2">{txt.freeTitle}</h2>
            <p className="st-lead">{txt.ctaText}</p>
          </header>
          <p className="st-actions">
            <Link href="/auth/register" className="st-btn">
              {txt.ctaButton}
            </Link>
          </p>
        </div>
      </section>
    </div>
  );
}
