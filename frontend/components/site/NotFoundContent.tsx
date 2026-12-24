// components/site/NotFoundContent.tsx
// Contenu de la page 404 des pages publiques, dans la langue de l'adresse demandée (/…, /en/…, /es/…) : un message clair et des liens vers
// les pages qui comptent (accueil, produits, secteurs, blog, contact). Pas de redirection automatique : le statut HTTP reste 404.
import Link from "next/link";
import { getSiteLang, siteT } from "@/lib/site/content";
import { localizedPath } from "@/lib/site/paths";

export default async function NotFoundContent() {
  const lang = await getSiteLang();
  const t = siteT(lang);
  const links = [
    { href: localizedPath("/", lang), label: t("notFound.goHome"), primary: true },
    { href: localizedPath("/products", lang), label: t("nav.products"), primary: false },
    { href: localizedPath("/sectors", lang), label: t("nav.sectors"), primary: false },
    { href: localizedPath("/blog", lang), label: t("notFound.browseBlog"), primary: false },
    { href: localizedPath("/contact", lang), label: t("notFound.contactUs"), primary: false },
  ];
  return (
    <section className="st-hero st-nf">
      <div className="st-wrap">
        <p className="st-nf-code" aria-hidden="true">404</p>
        <h1 className="st-h1">{t("notFound.title")}</h1>
        <div className="st-hero-body">
          <p>{t("notFound.message")}</p>
        </div>
        <p className="st-actions">
          {links.map((link) => (
            <Link key={link.href} href={link.href} className={link.primary ? "st-btn" : "st-btn st-btn-ghost"}>
              {link.label}
            </Link>
          ))}
        </p>
      </div>
    </section>
  );
}
