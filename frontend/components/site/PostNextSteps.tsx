// components/site/PostNextSteps.tsx — « Pour aller plus loin » sous un article : deux pays ou régions et deux secteurs du même thème
// (lib/site/clusters.ts), dans la langue de l'article. Maillage interne : chaque article mène aux pages que le lecteur voudra voir ensuite.
// Composant serveur : aucune interaction.
import { SiteLink } from "@/components/site/SiteBlocks";
import { siteT, type Post } from "@/lib/site/content";
import { nextSteps } from "@/lib/site/clusters";

export default function PostNextSteps({ post }: { post: Pick<Post, "base" | "lang"> }) {
  const steps = nextSteps(post.base, post.lang);
  if (steps.length === 0) return null;
  const t = siteT(post.lang);
  return (
    <section className="st-section" aria-labelledby="post-next-steps">
      <div className="st-wrap">
        <header className="st-section-head">
          <h2 className="st-h2" id="post-next-steps">
            {t("blogPost.nextSteps")}
          </h2>
          <p className="st-lead">{t("blogPost.nextStepsText")}</p>
        </header>
        <div className="st-cards">
          {steps.map((step) => (
            <article key={step.href} className="st-card">
              <span className="st-badge">{step.kind === "market" ? t("blogPost.nextMarket") : t("blogPost.nextSector")}</span>
              <h3 className="st-card-title">
                <SiteLink href={step.href} lang={post.lang}>
                  {step.name}
                </SiteLink>
              </h3>
              {step.summary ? <p>{step.summary}</p> : null}
            </article>
          ))}
        </div>
        <p className="st-actions">
          <SiteLink href="/products" lang={post.lang} className="st-btn st-btn-ghost">
            {t("nav.products")}
          </SiteLink>
        </p>
      </div>
    </section>
  );
}
