// app/(site)/markets/[market]/page.tsx — la page d'une région (ex. « ERP pour le Golfe »).
//   /markets/gulf (français) · /en/markets/gulf · /es/markets/gulf
// Contenu : lib/site/markets.ts (content/site/markets/<région>.json) : réglages du pays (devise, décimales, TVA, identifiant fiscal, langues),
// ce qui est géré, ce que l'ERP ne fait PAS encore, éditions métier utiles, questions fréquentes. Les limites sont écrites noir sur blanc :
// une page de marché qui promettrait ce qui n'existe pas (arabe, e-facturation étrangère, paie hors Tunisie) ferait perdre la confiance du visiteur.
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import Breadcrumbs from "@/components/site/Breadcrumbs";
import { EditionLogo } from "@/components/site/EditionLogo";
import JsonLd from "@/components/site/JsonLd";
import { getSiteLang, siteT } from "@/lib/site/content";
import { MARKET_TEXTS, marketPage } from "@/lib/site/markets";
import { localizedPath } from "@/lib/site/paths";
import { buildPageMetadata, pageGraph, pathsForPage, softwareApplicationLd } from "@/lib/site/seo";

// Next.js 16 : params est une promesse.
type Props = { params: Promise<{ market: string }> };

// Seules les six régions existent. Une adresse inconnue (/markets/xyz) reçoit son vrai statut 404 dans proxy.ts (lib/site/knownPaths.ts).

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { market } = await params;
  const lang = await getSiteLang();
  const page = marketPage(market, lang);
  if (!page) return {};
  return buildPageMetadata({ lang, title: page.seoTitle, description: page.seoDescription, paths: pathsForPage(`/markets/${market}`) });
}

export default async function MarketPage({ params }: Props) {
  const { market } = await params;
  const lang = await getSiteLang();
  const page = marketPage(market, lang);
  if (!page) notFound();

  const t = siteT(lang);
  const txt = MARKET_TEXTS[lang];
  const path = localizedPath(`/markets/${page.code}`, lang);
  const crumbs = [
    { name: t("nav.home"), path: localizedPath("/", lang) },
    { name: t("nav.markets"), path: localizedPath("/markets", lang) },
    { name: page.name, path },
  ];
  const register = "/auth/register";

  return (
    <div className="st-page st-page-market">
      <JsonLd
        data={pageGraph({
          page: { lang, path, title: page.seoTitle, description: page.seoDescription },
          crumbs,
          extra: [
            softwareApplicationLd({ lang, path, description: page.seoDescription, features: page.can }),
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
          <h1 className="st-h1">{page.h1}</h1>
          <div className="st-hero-body">
            <p>{page.lead}</p>
          </div>
          <p className="st-actions">
            <Link href={register} className="st-btn">
              {txt.ctaButton}
            </Link>
            <Link href={localizedPath("/markets", lang)} className="st-btn st-btn-ghost">
              {txt.allMarkets}
            </Link>
          </p>
        </div>
      </section>

      <section className="st-section" id="reglages">
        <div className="st-wrap">
          <header className="st-section-head">
            <h2 className="st-h2">{txt.setupTitle}</h2>
            <p className="st-lead">{txt.setupLead}</p>
          </header>
          <dl className="st-setup">
            <div>
              <dt>{txt.countriesLabel}</dt>
              <dd>{page.countries.join(", ")}</dd>
            </div>
            {page.setup.map((row) => (
              <div key={row.label}>
                <dt>{row.label}</dt>
                <dd>{row.value}</dd>
              </div>
            ))}
          </dl>
        </div>
      </section>

      <section className="st-section" id="gere">
        <div className="st-wrap st-market-cols">
          <div className="st-market-col">
            <h2 className="st-h2">{txt.canTitle}</h2>
            <ul className="st-checks">
              {page.can.map((item) => (
                <li key={item}>
                  <span aria-hidden="true">✓</span>
                  {item}
                </li>
              ))}
            </ul>
          </div>
          <div className="st-market-col st-market-col-limits" id="limites">
            <h2 className="st-h2">{txt.cannotTitle}</h2>
            <p className="st-lead">{txt.cannotLead}</p>
            <ul className="st-checks st-limits">
              {page.cannot.map((item) => (
                <li key={item}>
                  <span aria-hidden="true">✕</span>
                  {item}
                </li>
              ))}
            </ul>
          </div>
        </div>
      </section>

      {page.sectors.length > 0 ? (
        <section className="st-section" id="secteurs">
          <div className="st-wrap">
            <header className="st-section-head">
              <h2 className="st-h2">{txt.sectorsTitle}</h2>
              <p className="st-lead">{txt.sectorsLead}</p>
            </header>
            <div className="st-sectors">
              {page.sectors.map((sector) => (
                <article key={sector.code} className="st-sector" data-edition={sector.code}>
                  <header>
                    <EditionLogo code={sector.code} size="md" />
                    <div>
                      <h3>
                        <Link href={sector.href}>{sector.name}</Link>
                      </h3>
                      <p className="st-sector-tag">{sector.tagline}</p>
                    </div>
                  </header>
                  <Link href={sector.href} className="st-sector-cta">
                    {txt.seeEdition} →
                  </Link>
                </article>
              ))}
            </div>
          </div>
        </section>
      ) : null}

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

      <section className="st-section" id="autres">
        <div className="st-wrap">
          <header className="st-section-head">
            <h2 className="st-h2">{txt.othersTitle}</h2>
          </header>
          <ul className="st-market-links">
            {page.others.map((other) => (
              <li key={other.code}>
                <Link href={other.href}>{other.name}</Link>
              </li>
            ))}
          </ul>
        </div>
      </section>

      <section className="st-section st-cta-band">
        <div className="st-wrap">
          <header className="st-section-head">
            <h2 className="st-h2">{txt.ctaTitle}</h2>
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
