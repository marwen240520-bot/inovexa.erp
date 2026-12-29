// app/(site)/blog/page.tsx — liste des articles (content/site/posts/index.json), une page par langue :
//   /blog (français) · /en/blog (anglais) · /es/blog (espagnol).
// Chaque langue présente d'abord les articles écrits dans sa langue, puis (français et espagnol) les articles qui n'existent qu'en anglais :
// tous les articles sont ainsi à un clic d'une page de liste, quelle que soit la langue du moteur de recherche qui les explore.
import type { Metadata } from "next";
import Link from "next/link";
import JsonLd from "@/components/site/JsonLd";
import { getSiteLang, listPosts, siteT, type PostHead, type SiteLang } from "@/lib/site/content";
import { localizedPath, postPath } from "@/lib/site/paths";
import { PAGE_SEO } from "@/lib/site/pageSeo";
import { buildPageMetadata, itemListLd, pageGraph, pathsForPage } from "@/lib/site/seo";

export async function generateMetadata(): Promise<Metadata> {
  const lang = await getSiteLang();
  const seo = PAGE_SEO.blog[lang];
  return buildPageMetadata({ lang, title: seo.title, description: seo.description, paths: pathsForPage("/blog") });
}

/** `featured` : l'article mis en avant se trouve juste sous le titre principal (h1), avant le titre de section « Derniers articles » :
 *  il porte donc un titre de niveau 2 ; les autres cartes (sous un h2) un titre de niveau 3, sans saut de niveau. */
function PostCard({ post, lang, badge, featured = false }: { post: PostHead; lang: SiteLang; badge?: string; featured?: boolean }) {
  const href = postPath(post.slug);
  const Heading = featured ? "h2" : "h3";
  return (
    <article className="st-card" lang={post.lang}>
      <span className="st-badge">
        {badge || post.kicker || "Blog"}
        {/* Article non traduit dans la langue affichée : on indique sa langue */}
        {post.lang !== lang ? ` · ${post.lang.toUpperCase()}` : ""}
      </span>
      <Heading className="st-card-title">
        {/* Article d'une autre langue : lien ordinaire (le navigateur recharge la page : en-tête et pied de page dans la bonne langue) */}
        {post.lang !== lang ? (
          <a href={href} hrefLang={post.lang}>
            {post.title}
          </a>
        ) : (
          <Link href={href}>{post.title}</Link>
        )}
      </Heading>
      <p>{post.description}</p>
      <p className="st-muted">{post.dateLine}</p>
    </article>
  );
}

export default async function BlogPage() {
  const lang = await getSiteLang();
  const t = siteT(lang);
  const seo = PAGE_SEO.blog[lang];
  const all = listPosts(lang);
  const own = all.filter((post) => post.lang === lang);
  const other = all.filter((post) => post.lang !== lang);
  const [featured, ...others] = own;

  return (
    <div className="st-page st-page-blog">
      <JsonLd
        data={pageGraph({
          page: { type: "Blog", lang, path: localizedPath("/blog", lang), title: seo.title, description: seo.description },
          extra: [itemListLd(all.map((post) => ({ name: post.title, path: postPath(post.slug) })))],
        })}
      />
      <section className="st-hero">
        <div className="st-wrap">
          <p className="st-eyebrow">
            {t("blog.hub")} · {t("blog.heroTags")}
          </p>
          <h1 className="st-h1">
            {t("blog.heroTitle1")} {t("blog.heroTitle2")}
          </h1>
          <div className="st-hero-body">
            <p>{t("blog.heroSubtitle")}</p>
          </div>
        </div>
      </section>

      <section className="st-section">
        <div className="st-wrap">
          {featured ? (
            <div className="st-featured">
              <PostCard post={featured} lang={lang} badge={t("blog.featured")} featured />
            </div>
          ) : null}
          <header className="st-section-head">
            <h2 className="st-h2">{t("blog.latest")}</h2>
          </header>
          <div className="st-cards">
            {others.map((post) => (
              <PostCard key={post.slug} post={post} lang={lang} />
            ))}
          </div>
        </div>
      </section>

      {other.length > 0 ? (
        <section className="st-section" aria-labelledby="blog-other-language">
          <div className="st-wrap">
            <header className="st-section-head">
              <h2 className="st-h2" id="blog-other-language">
                {t("blog.otherLanguage")}
              </h2>
            </header>
            <div className="st-cards">
              {other.map((post) => (
                <PostCard key={post.slug} post={post} lang={lang} />
              ))}
            </div>
          </div>
        </section>
      ) : null}

      <section className="st-section st-cta-band">
        <div className="st-wrap">
          <header className="st-section-head">
            <h2 className="st-h2">{t("blog.ctaTitle")}</h2>
            <p className="st-lead">{t("blog.ctaSubtitle")}</p>
          </header>
          <p className="st-actions">
            <Link href="/auth/register" className="st-btn">
              {t("cta.requestDemo")}
            </Link>
          </p>
        </div>
      </section>
    </div>
  );
}
