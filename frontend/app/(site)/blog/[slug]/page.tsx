// app/(site)/blog/[slug]/page.tsx — un article (content/site/posts/<slug>.json)
// Un article n'existe que dans sa langue, et son adresse porte cette langue :
//   français /blog/<slug>-fr · anglais /en/blog/<slug> · espagnol /es/blog/<slug>-es (voir lib/site/paths.ts).
// Les anciennes adresses des articles anglais et espagnols (/blog/<slug>, /blog/<slug>-es) sont redirigées (308) vers la nouvelle.
import type { Metadata } from "next";
import Link from "next/link";
import { notFound, permanentRedirect } from "next/navigation";
import Breadcrumbs from "@/components/site/Breadcrumbs";
import JsonLd from "@/components/site/JsonLd";
import PostNextSteps from "@/components/site/PostNextSteps";
import { Blocks, SiteLink } from "@/components/site/SiteBlocks";
import { loadPost, postVariants, relatedPosts, siteT, type SiteLang } from "@/lib/site/content";
import { getAddressLanguage } from "@/lib/requestLanguage";
import { localizedPath, postPath } from "@/lib/site/paths";
import { withRegisterAction } from "@/lib/site/postCta";
import { blogPostingLd, buildPageMetadata, pageGraph, type LangPaths } from "@/lib/site/seo";

/** « 24 décembre 2026 » : date longue dans la langue de l'article (UTC, pour ne pas dépendre du fuseau du serveur). */
function formatLongDate(iso: string, lang: string): string {
  const date = new Date(`${iso}T00:00:00Z`);
  if (Number.isNaN(date.getTime())) return iso;
  return new Intl.DateTimeFormat(lang, { dateStyle: "long", timeZone: "UTC" }).format(date);
}

// Next.js 16 : params est une promesse.
type Props = { params: Promise<{ slug: string }> };

// Un article inconnu (/blog/xyz) reçoit son vrai statut 404 dans proxy.ts (lib/site/knownPaths.ts) : notFound() ci-dessous ne suffirait pas,
// car le chargement progressif de la page (app/loading.tsx) a déjà envoyé « 200 » quand il survient.

const LANGUAGE_NAMES: Record<SiteLang, string> = { en: "English", fr: "Français", es: "Español" };

/** Adresse de chaque version de l'article (une seule par langue) : alternates hreflang et liens « Aussi disponible en ». */
function variantPaths(base: string): LangPaths {
  const paths: LangPaths = {};
  for (const variant of postVariants(base)) paths[variant.lang] = postPath(variant.slug);
  return paths;
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  const post = await loadPost(slug);
  if (!post) return {};
  return buildPageMetadata({
    lang: post.lang,
    title: post.seoTitle || `${post.title} | Inovexa ERP`,
    description: post.description,
    paths: variantPaths(post.base),
    type: "article",
    published: post.date,
    section: post.kicker || undefined,
  });
}

export default async function PostPage({ params }: Props) {
  const { slug } = await params;
  const post = await loadPost(slug);
  if (!post) notFound();

  // L'adresse doit porter la langue de l'article : /blog/<article-anglais> → /en/blog/<article-anglais>, /en/blog/<x>-fr → /blog/<x>-fr…
  // (ne s'applique qu'aux vraies requêtes de page : le proxy pose alors l'en-tête de langue de l'adresse).
  const addressLang = await getAddressLanguage();
  if (addressLang && addressLang !== post.lang) permanentRedirect(postPath(post.slug));

  // Libellés autour de l'article : dans la langue de l'article lui-même.
  const t = siteT(post.lang);
  const others = postVariants(post.base).filter((variant) => variant.slug !== post.slug);
  const related = relatedPosts(post);
  const path = postPath(post.slug);
  const crumbs = [
    { name: t("nav.home"), path: localizedPath("/", post.lang) },
    { name: t("nav.blog"), path: localizedPath("/blog", post.lang) },
    { name: post.title, path },
  ];
  // « 15 octobre 2026 · 14 min de lecture » : la date est balisée pour les moteurs de recherche, le reste du texte est inchangé.
  const [datePart, ...restParts] = post.dateLine.split(" · ");

  return (
    <article className="st-page st-post" lang={post.lang}>
      <JsonLd
        data={pageGraph({
          page: { lang: post.lang, path, title: post.title, description: post.description },
          crumbs,
          extra: [blogPostingLd({ lang: post.lang, path, title: post.title, description: post.description, published: post.date, modified: post.modified, section: post.kicker || undefined })],
        })}
      />
      <header className="st-hero">
        <div className="st-wrap st-narrow">
          <Breadcrumbs items={crumbs.map((crumb, index) => ({ name: crumb.name, href: index < crumbs.length - 1 ? crumb.path : undefined }))} label={t("breadcrumb.label")} />
          <p className="st-eyebrow">{post.kicker || "Blog"}</p>
          <h1 className="st-h1">{post.title}</h1>
          <p className="st-post-meta">
            {t("blogPost.author")} · <time dateTime={post.date}>{datePart}</time>
            {restParts.length > 0 ? ` · ${restParts.join(" · ")}` : ""}
            {post.modified && post.modified !== post.date ? (
              <>
                {" · "}
                {t("blogPost.updated")} <time dateTime={post.modified}>{formatLongDate(post.modified, post.lang)}</time>
              </>
            ) : null}
          </p>
          {others.length > 0 ? (
            <p className="st-post-langs">
              {/* Lien ordinaire : le navigateur recharge la page dans la langue de la traduction (en-tête, pied de page, <html lang>) */}
              {others.map((variant) => (
                <a key={variant.slug} href={postPath(variant.slug)} hrefLang={variant.lang} lang={variant.lang}>
                  {LANGUAGE_NAMES[variant.lang]}
                </a>
              ))}
            </p>
          ) : null}
        </div>
      </header>

      <div className="st-wrap st-narrow st-prose">
        <Blocks blocks={post.blocks} extras={{ lang: post.lang }} />
        <p className="st-actions">
          <Link href={localizedPath("/blog", post.lang)} className="st-btn st-btn-ghost">
            ← {t("blogPost.backToBlog")}
          </Link>
        </p>
      </div>

      {post.cta ? (
        <section className="st-section st-cta-band">
          <div className="st-wrap st-narrow">
            <header className="st-section-head">
              <h2 className="st-h2">{post.cta.title}</h2>
              {post.cta.text ? <p className="st-lead">{post.cta.text}</p> : null}
            </header>
            <p className="st-actions">
              {/* Toujours une porte vers l'inscription gratuite, même quand l'article se termine sur « Réserver un appel » (lib/site/postCta.ts). */}
              {withRegisterAction(post.cta.actions, t("cta.startFree")).map((action, i) => (
                <SiteLink key={i} href={action.href} lang={post.lang} className={i === 0 ? "st-btn" : "st-btn st-btn-ghost"}>
                  {action.label}
                </SiteLink>
              ))}
            </p>
          </div>
        </section>
      ) : null}

      {related.length > 0 ? (
        <section className="st-section">
          <div className="st-wrap">
            <header className="st-section-head">
              <h2 className="st-h2">{t("blogPost.relatedArticles")}</h2>
            </header>
            <div className="st-cards">
              {related.map((item) => (
                <article key={item.href} className="st-card">
                  {item.badge ? <span className="st-badge">{item.badge}</span> : null}
                  <h3 className="st-card-title">
                    <SiteLink href={item.href} lang={post.lang}>
                      {item.title}
                    </SiteLink>
                  </h3>
                  {item.meta ? <p className="st-muted">{item.meta}</p> : null}
                </article>
              ))}
            </div>
          </div>
        </section>
      ) : null}

      {/* Deux pays ou régions et deux secteurs du même thème : maillage interne vers les pages qui présentent le produit. */}
      <PostNextSteps post={post} />
    </article>
  );
}
