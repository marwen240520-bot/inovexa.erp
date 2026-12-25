// app/(site)/markets/page.tsx — « Un ERP gratuit pour les entreprises de votre région » : les six marchés d'Inovexa ERP.
//   /markets (français) · /en/markets · /es/markets
// Une carte par région (Tunisie, Afrique du Nord, Golfe, Moyen-Orient, Europe, Amérique du Sud), chacune menant à sa page /markets/<région>.
// Contenu : lib/site/markets.ts (content/site/markets/<région>.json). Les limites sont dites sur la page : aucun chiffre ni client inventé.
import type { Metadata } from "next";
import Link from "next/link";
import Breadcrumbs from "@/components/site/Breadcrumbs";
import JsonLd from "@/components/site/JsonLd";
import { getSiteLang, siteT } from "@/lib/site/content";
import { MARKET_TEXTS, marketLinks } from "@/lib/site/markets";
import { localizedPath } from "@/lib/site/paths";
import { buildPageMetadata, itemListLd, pageGraph, pathsForPage } from "@/lib/site/seo";

export async function generateMetadata(): Promise<Metadata> {
  const lang = await getSiteLang();
  const txt = MARKET_TEXTS[lang];
  return buildPageMetadata({ lang, title: txt.hubSeoTitle, description: txt.hubSeoDescription, paths: pathsForPage("/markets") });
}

export default async function MarketsPage() {
  const lang = await getSiteLang();
  const t = siteT(lang);
  const txt = MARKET_TEXTS[lang];
  const path = localizedPath("/markets", lang);
  const markets = marketLinks(lang);
  const crumbs = [
    { name: t("nav.home"), path: localizedPath("/", lang) },
    { name: t("nav.markets"), path },
  ];

  return (
    <div className="st-page st-page-markets">
      <JsonLd
        data={pageGraph({
          page: { type: "CollectionPage", lang, path, title: txt.hubSeoTitle, description: txt.hubSeoDescription },
          crumbs,
          extra: [itemListLd(markets.map((market) => ({ name: market.name, path: market.href })))],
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
          <div className="st-markets">
            {markets.map((market) => (
              <article key={market.code} className="st-market" data-market={market.code}>
                <p className="st-market-countries">{market.countries}</p>
                <h2>
                  <Link href={market.href}>{market.name}</Link>
                </h2>
                <p>{market.summary}</p>
                <Link href={market.href} className="st-sector-cta">
                  {txt.seeMarket} →
                </Link>
              </article>
            ))}
          </div>
        </div>
      </section>

      <section className="st-section" id="partout">
        <div className="st-wrap">
          <header className="st-section-head">
            <h2 className="st-h2">{txt.hubHonestTitle}</h2>
          </header>
          <div className="st-free">
            <ul className="st-checks st-free-list">
              {txt.hubHonest.map((item) => (
                <li key={item}>
                  <span aria-hidden="true">✓</span>
                  {item}
                </li>
              ))}
            </ul>
          </div>
        </div>
      </section>

      <section className="st-section">
        <div className="st-wrap">
          <header className="st-section-head">
            <h2 className="st-h2">{txt.hubSectorsTitle}</h2>
            <p className="st-lead">{txt.hubSectorsLead}</p>
          </header>
          <p className="st-actions">
            <Link href={localizedPath("/sectors", lang)} className="st-btn st-btn-ghost">
              {txt.allSectors}
            </Link>
          </p>
        </div>
      </section>

      <section className="st-section st-cta-band">
        <div className="st-wrap">
          <header className="st-section-head">
            <h2 className="st-h2">{txt.ctaTitle}</h2>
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
