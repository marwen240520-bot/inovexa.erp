// components/site/SiteFooter.tsx
// Pied de page des pages publiques. Composant serveur.
import Link from "next/link";
import CookieSettingsButton from "@/components/site/CookieSettingsButton";
import LanguageLinks from "@/components/site/LanguageLinks";
import { GA_MEASUREMENT_ID } from "@/lib/site/analytics";
import { siteT, type SiteLang } from "@/lib/site/content";
import { MARKET_CODES, MARKET_NAMES } from "@/lib/site/marketCodes";
import { localizedPath } from "@/lib/site/paths";

const SOCIALS = [
  { label: "TikTok", href: "https://www.tiktok.com/@inovexa.erp" },
  { label: "X (Twitter)", href: "https://x.com/Inovexa_erp/" },
  { label: "Facebook", href: "https://www.facebook.com/profile.php?id=61570972464277" },
];

export default function SiteFooter({ lang }: { lang: SiteLang }) {
  const t = siteT(lang);
  const year = new Date().getFullYear();
  const to = (path: string) => (path.startsWith("/auth/") ? path : localizedPath(path, lang));
  const company = [
    { href: to("/"), label: t("footer.home") },
    { href: to("/products"), label: t("footer.products") },
    { href: to("/sectors"), label: t("nav.sectors") },
    { href: to("/blog"), label: t("footer.blog") },
    { href: to("/about"), label: t("nav.about") },
    { href: to("/contact"), label: t("footer.contact") },
    { href: "/auth/login", label: t("cta.signIn") },
    { href: "/auth/register", label: t("cta.createAccount") },
  ];
  // Chaque métier renvoie à la page de son édition (/sectors/<code>), avec ses modules, sa description et son bouton d'inscription.
  const industries = [
    { key: "manufacturing", sector: "manufacturing" },
    { key: "retail", sector: "commerce" },
    { key: "distribution", sector: "wholesale" },
    { key: "healthcare", sector: "healthcare" },
    { key: "professionalServices", sector: "services" },
    { key: "agribusiness", sector: "agrifood" },
  ];

  return (
    <footer className="st-footer">
      <div className="st-wrap st-footer-grid">
        <div>
          <Link href={to("/")} className="st-brand" aria-label="Inovexa ERP">
            <img src="/images/logo-92.png" alt="" width={92} height={77} />
            <span className="st-brand-name" lang="en">
              <b>INOV</b>EXA <span>ERP</span>
            </span>
          </Link>
          <p className="st-footer-tagline">{t("footer.tagline")}</p>
          <p className="st-footer-socials">
            {SOCIALS.map((social) => (
              <a key={social.href} href={social.href} target="_blank" rel="noopener noreferrer">
                {social.label}
              </a>
            ))}
          </p>
        </div>

        <nav aria-label={t("footer.company")}>
          <h2 className="st-footer-title">{t("footer.company")}</h2>
          <ul>
            {company.map((item) => (
              <li key={item.href}>
                <Link href={item.href}>{item.label}</Link>
              </li>
            ))}
          </ul>
        </nav>

        <div>
          <nav aria-label={t("footer.industries")}>
            <h2 className="st-footer-title">{t("footer.industries")}</h2>
            <ul>
              {industries.map(({ key, sector }) => (
                <li key={key}>
                  <Link href={to(`/sectors/${sector}`)}>{t("footer." + key)}</Link>
                </li>
              ))}
              <li>
                <Link href={to("/sectors")}>{t("footer.allIndustries")}</Link>
              </li>
            </ul>
          </nav>
          {/* Une page par région (/markets/<région>) : un lien depuis chaque page du site aide les moteurs de recherche à les trouver. */}
          <nav aria-label={t("footer.markets")} className="st-footer-sub">
            <h2 className="st-footer-title">{t("footer.markets")}</h2>
            <ul>
              {MARKET_CODES.map((code) => (
                <li key={code}>
                  <Link href={to(`/markets/${code}`)}>{MARKET_NAMES[code][lang]}</Link>
                </li>
              ))}
              <li>
                <Link href={to("/markets")}>{t("footer.allMarkets")}</Link>
              </li>
            </ul>
          </nav>
        </div>

        <div>
          <h2 className="st-footer-title">{t("footer.getInTouch")}</h2>
          <ul>
            <li>
              <a href="mailto:contact@inovexa-erp.com">contact@inovexa-erp.com</a>
            </li>
            <li>
              <a href="tel:+21622535181">+216 22 535 181</a>
            </li>
            <li>
              <a href="tel:+21626583168">+216 26 583 168</a>
            </li>
          </ul>
        </div>
      </div>

      <div className="st-wrap st-footer-legal">
        <p suppressHydrationWarning>
          © {year} {t("footer.rights")}{" "}
          <a href="https://msai-systems.com" target="_blank" rel="noopener noreferrer">
            MSAI Systems
          </a>
        </p>
        <p>
          <Link href={to("/privacy")}>{t("footer.privacyPolicy")}</Link>
          <Link href={to("/terms")}>{t("footer.termsOfService")}</Link>
          <Link href={to("/privacy") + "#cookies"}>{t("footer.cookiePolicy")}</Link>
          {GA_MEASUREMENT_ID ? <CookieSettingsButton label={t("analytics.manage")} /> : null}
        </p>
      </div>
      <div className="st-wrap">
        <LanguageLinks current={lang} label={t("footer.language")} />
      </div>
    </footer>
  );
}
