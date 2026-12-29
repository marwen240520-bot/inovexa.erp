// app/(site)/sectors/[sector]/page.tsx — la page d'une édition métier (ex. « Inovexa ERP Commerce »).
//   /sectors/commerce (français) · /en/sectors/commerce · /es/sectors/commerce
// Contenu tiré du catalogue réel (lib/site/sectorPages.ts) : description, modules métier, modules de gestion inclus, questions fréquentes.
// Elle remplace l'ancre « /products#sector-<code> » (une adresse indexable par secteur au lieu de 19 sections sur une même page).
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import Breadcrumbs from "@/components/site/Breadcrumbs";
import { EditionLogo } from "@/components/site/EditionLogo";
import JsonLd from "@/components/site/JsonLd";
import { ModuleIcon, type ModuleIconKey } from "@/components/site/ModuleIcon";
import { EDITION_TEXTS } from "@/lib/editions";
import { getSiteLang, siteT } from "@/lib/site/content";
import { localizedPath } from "@/lib/site/paths";
import { SECTOR_TEXTS, badgeLabels, editionModuleAnchor, freeIncluded, isSectorCode, sectorPage } from "@/lib/site/sectorPages";
import { buildPageMetadata, pageGraph, pathsForPage, softwareApplicationLd } from "@/lib/site/seo";

// Next.js 16 : params est une promesse.
type Props = { params: Promise<{ sector: string }> };

// Seules les 19 éditions existent. Une adresse inconnue (/sectors/xyz) reçoit son vrai statut 404 dans proxy.ts (lib/site/knownPaths.ts) :
// notFound() ci-dessous ne suffirait pas quand la page est envoyée par morceaux : le « 200 » est alors déjà parti quand l'erreur survient.

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { sector } = await params;
  const lang = await getSiteLang();
  const page = isSectorCode(sector) ? sectorPage(sector, lang) : null;
  if (!page) return {};
  return buildPageMetadata({ lang, title: page.seoTitle, description: page.seoDescription, paths: pathsForPage(`/sectors/${sector}`) });
}

export default async function SectorPage({ params }: Props) {
  const { sector } = await params;
  const lang = await getSiteLang();
  const page = isSectorCode(sector) ? sectorPage(sector, lang) : null;
  if (!page) notFound();

  const t = siteT(lang);
  const txt = SECTOR_TEXTS[lang];
  const edition = EDITION_TEXTS[lang];
  const badges = badgeLabels(lang);
  const path = localizedPath(`/sectors/${page.code}`, lang);
  const crumbs = [
    { name: t("nav.home"), path: localizedPath("/", lang) },
    { name: t("nav.sectors"), path: localizedPath("/sectors", lang) },
    { name: page.name, path },
  ];
  const register = `/auth/register?sector=${page.code}`;

  return (
    <div className="st-page st-page-sector">
      <JsonLd
        data={pageGraph({
          page: { lang, path, title: page.seoTitle, description: page.seoDescription },
          crumbs,
          extra: [
            softwareApplicationLd({
              lang,
              path,
              description: page.seoDescription,
              features: [...page.modules.map((module) => module.label), ...page.coreGroups.flatMap((group) => group.modules.map((module) => module.label))],
            }),
            {
              "@type": "FAQPage",
              mainEntity: page.faq.map((item) => ({ "@type": "Question", name: item.q, acceptedAnswer: { "@type": "Answer", text: item.a } })),
            },
          ],
        })}
      />

      <section className="st-hero">
        <div className="st-wrap">
          <Breadcrumbs items={crumbs.map((crumb, index) => ({ name: crumb.name, href: index < crumbs.length - 1 ? crumb.path : undefined }))} label={t("breadcrumb.label")} />
          <p className="st-eyebrow">{txt.eyebrow}</p>
          <div className="st-sector-hero">
            <EditionLogo code={page.code} size="lg" />
            <h1 className="st-h1">{page.name}</h1>
          </div>
          <div className="st-hero-body">
            <p>{page.tagline}</p>
            <p>{page.desc}</p>
          </div>
          <p className="st-actions">
            <Link href={register} className="st-btn">
              {txt.ctaButton}
            </Link>
            <Link href={localizedPath("/sectors", lang)} className="st-btn st-btn-ghost">
              {txt.allSectors}
            </Link>
          </p>
        </div>
      </section>

      {page.intro.length > 0 ? (
        <section className="st-section" id="presentation">
          <div className="st-wrap st-prose">
            <h2 className="st-h2">{txt.introTitle(page.name)}</h2>
            {page.intro.map((paragraph) => (
              <p key={paragraph}>{paragraph}</p>
            ))}
          </div>
        </section>
      ) : null}

      {page.scenarios.length > 0 ? (
        <section className="st-section" id="situations">
          <div className="st-wrap">
            <header className="st-section-head">
              <h2 className="st-h2">{txt.scenariosTitle}</h2>
              <p className="st-lead">{txt.scenariosLead}</p>
            </header>
            <div className="st-scenarios">
              {page.scenarios.map((scenario, index) => (
                <article key={scenario.title} className="st-scenario">
                  <span className="st-scenario-n" aria-hidden="true">
                    {index + 1}
                  </span>
                  <h3>{scenario.title}</h3>
                  <p>{scenario.text}</p>
                  {scenario.modules.length > 0 ? (
                    <div className="st-scenario-mods">
                      <span className="st-scenario-mods-label">{txt.modulesInvolved}</span>
                      <ul className="st-chips">
                        {scenario.modules.map((module) => (
                          <li key={module.key}>
                            <Link href={module.href}>{module.label}</Link>
                          </li>
                        ))}
                      </ul>
                    </div>
                  ) : null}
                </article>
              ))}
            </div>
          </div>
        </section>
      ) : null}

      {page.modules.length > 0 ? (
        <section className="st-section" id="modules-metier">
          <div className="st-wrap">
            <header className="st-section-head">
              <h2 className="st-h2">{txt.modulesTitle}</h2>
              <p className="st-lead">{txt.modulesLead}</p>
            </header>
            <ul className="st-sector-modules">
              {page.modules.map((module) => (
                <li key={module.key} id={editionModuleAnchor(module.key)} className="st-sector-module">
                  <strong>{module.label}</strong>
                  {module.badges.length > 0 ? (
                    <span className="st-sector-module-badges">
                      {module.badges
                        .filter((badge) => badges[badge])
                        .map((badge) => (
                          <span key={badge} className="st-badge">
                            {badges[badge]}
                          </span>
                        ))}
                    </span>
                  ) : null}
                </li>
              ))}
            </ul>
          </div>
        </section>
      ) : null}

      <section className="st-section" id="gestion">
        <div className="st-wrap">
          <header className="st-section-head">
            <h2 className="st-h2">{txt.coreTitle}</h2>
            <p className="st-lead">{edition.core}</p>
          </header>
          {/* Les modules de gestion sont les mêmes d'une édition à l'autre : ici, leurs noms seulement, chacun renvoyant à sa description sur la page
              Produits (écrite une fois). Les recopier sur les 19 pages de secteur les rendait presque identiques (tests/site-sectors.test.ts). */}
          <div className="st-modgroups">
            {page.coreGroups.map((group) => (
              <section key={group.id} className="st-modgroup" aria-label={group.label}>
                <h3 className="st-modgroup-title">{group.label}</h3>
                <ul className="st-modlinks">
                  {group.modules.map((module) => (
                    <li key={module.code}>
                      <Link href={`${localizedPath("/products", lang)}#module-${module.code}`}>
                        <span className="st-mod-ico st-mod-ico-sm" aria-hidden="true">
                          <ModuleIcon name={module.code as ModuleIconKey} size={16} />
                        </span>
                        {module.label}
                      </Link>
                    </li>
                  ))}
                </ul>
              </section>
            ))}
          </div>
          <p className="st-sector-links">
            <Link href={localizedPath("/products", lang)}>{txt.coreMore(page.coreCount)}</Link>
          </p>
        </div>
      </section>

      <section className="st-section" id="gratuit">
        <div className="st-wrap">
          <header className="st-section-head">
            <h2 className="st-h2">{txt.freeTitle}</h2>
          </header>
          <div className="st-free">
            <ul className="st-checks st-free-list">
              {freeIncluded(lang).map((item) => (
                <li key={item}>
                  <span aria-hidden="true">✓</span>
                  {item}
                </li>
              ))}
            </ul>
          </div>
        </div>
      </section>

      <section className="st-section" id="faq">
        <div className="st-wrap">
          <header className="st-section-head">
            <h2 className="st-h2">{txt.faqTitle}</h2>
          </header>
          <div className="st-faq">
            {page.faq.map((item) => (
              <details key={item.q}>
                <summary>{item.q}</summary>
                <p>{item.a}</p>
              </details>
            ))}
          </div>
        </div>
      </section>

      {page.articles.length > 0 ? (
        <section className="st-section" id="articles">
          <div className="st-wrap">
            <header className="st-section-head">
              <h2 className="st-h2">{txt.articlesTitle}</h2>
            </header>
            <ul className="st-linklist">
              {page.articles.map((article) => (
                <li key={article.slug}>
                  <Link href={article.href}>{article.title}</Link>
                  <p>{article.description}</p>
                </li>
              ))}
            </ul>
          </div>
        </section>
      ) : null}

      {page.related.length > 0 ? (
        <section className="st-section">
          <div className="st-wrap">
            <header className="st-section-head">
              <h2 className="st-h2">{txt.relatedTitle}</h2>
            </header>
            <div className="st-sectors">
              {page.related.map((other) => (
                <article key={other.code} className="st-sector" data-edition={other.code}>
                  <header>
                    <EditionLogo code={other.code} size="md" />
                    <div>
                      <h3>
                        <Link href={localizedPath(`/sectors/${other.code}`, lang)}>{other.name}</Link>
                      </h3>
                      <p className="st-sector-tag">{other.tagline}</p>
                    </div>
                  </header>
                </article>
              ))}
            </div>
          </div>
        </section>
      ) : null}

      <section className="st-section st-cta-band">
        <div className="st-wrap">
          <header className="st-section-head">
            <h2 className="st-h2">{txt.ctaTitle(page.name)}</h2>
            <p className="st-lead">{txt.ctaText}</p>
          </header>
          <p className="st-actions">
            <Link href={register} className="st-btn">
              {txt.ctaButton}
            </Link>
          </p>
        </div>
      </section>
    </div>
  );
}
