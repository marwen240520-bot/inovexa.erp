// app/(site)/layout.tsx
// Mise en page commune des pages publiques : /products, /sectors, /about, /contact, /blog, /privacy, /terms (et leurs versions /en/… et /es/…).
// Inovexa ERP est gratuit et 100 % en ligne : plus de page Tarifs (/pricing redirige vers l'accueil, voir next.config.js).
import type React from "react";
import SiteHeader from "@/components/site/SiteHeader";
import SiteFooter from "@/components/site/SiteFooter";
import SiteAnalytics from "@/components/site/SiteAnalytics";
import { getSiteLang, siteT } from "@/lib/site/content";
import { localizedPath } from "@/lib/site/paths";
import "./site.css";

export default async function SiteLayout({ children }: { children: React.ReactNode }) {
  const lang = await getSiteLang();
  const t = siteT(lang);
  // Chaque langue a ses adresses : « /products » en français, « /en/products » en anglais, « /es/products » en espagnol.
  const nav = [
    { href: localizedPath("/", lang), label: t("nav.home") },
    { href: localizedPath("/products", lang), label: t("nav.products") },
    { href: localizedPath("/sectors", lang), label: t("nav.sectors") },
    { href: localizedPath("/blog", lang), label: t("nav.blog") },
    { href: localizedPath("/about", lang), label: t("nav.about") },
    { href: localizedPath("/contact", lang), label: t("nav.contact") },
  ];

  return (
    // Le contenu public existe en anglais, français et espagnol : toujours de gauche à droite.
    <div className="site-root" lang={lang} dir="ltr">
      <a className="st-skip" href="#st-main">
        {t("a11y.skipToContent")}
      </a>
      <SiteHeader
        lang={lang}
        nav={nav}
        login={{ href: "/auth/login", label: t("cta.signIn") }}
        cta={{ href: "/auth/register", label: t("cta.startFree") }}
        labels={{ language: t("nav.language"), menu: "Menu" }}
      />
      <main id="st-main">{children}</main>
      <SiteFooter lang={lang} />
      <SiteAnalytics lang={lang} />
    </div>
  );
}
