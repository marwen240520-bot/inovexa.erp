// components/site/SitePage.tsx
// Rendu d'une page publique à partir de son fichier de contenu (content/site/pages). Composant serveur.
import type { Metadata } from "next";
import { Blocks } from "@/components/site/SiteBlocks";
import ContactForm from "@/components/site/ContactForm";
import JsonLd from "@/components/site/JsonLd";
import { getSiteLang, loadPage, siteT, type PageName, type SiteLang } from "@/lib/site/content";
import { localizedPath } from "@/lib/site/paths";
import { PAGE_SEO } from "@/lib/site/pageSeo";
import { buildPageMetadata, pageGraph, pathsForPage } from "@/lib/site/seo";

const CONTACT_LABEL_KEYS = [
  "formTitle", "labelFirstName", "labelLastName", "labelCompany", "labelEmail", "labelPhone", "labelSize",
  "labelSelectSize", "labelMessage", "placeholderFirstName", "placeholderLastName", "placeholderEmail",
  "placeholderCompany", "placeholderPhone", "placeholderMessage", "submit", "size1", "size2", "size3", "size4",
  "size5", "privacyA", "privacyB", "errRequired", "errEmail",
];

/** Les textes juridiques sont rédigés en anglais ; les versions françaises et espagnoles sont des traductions de courtoisie. */
const LEGAL_NOTE: Partial<Record<SiteLang, string>> = {
  fr: "Traduction de courtoisie : en cas de divergence, la version anglaise fait foi.",
  es: "Traducción de cortesía: en caso de discrepancia, prevalece la versión en inglés.",
};

/** Titre, description, adresse canonique, hreflang, Open Graph et Twitter d'une page de contenu (voir lib/site/pageSeo.ts). */
export async function sitePageMetadata(name: PageName): Promise<Metadata> {
  const lang = await getSiteLang();
  const seo = PAGE_SEO[name][lang];
  return buildPageMetadata({ lang, title: seo.title, description: seo.description, paths: pathsForPage(`/${name}`) });
}

const WEB_PAGE_TYPE = { about: "AboutPage", contact: "ContactPage" } as const;

function ContactSection({ lang }: { lang: SiteLang }) {
  const t = siteT(lang);
  const labels: Record<string, string> = { privacyPolicy: t("footer.privacyPolicy") };
  for (const key of CONTACT_LABEL_KEYS) labels[key] = t("contact." + key);

  return (
    <div className="st-contact">
      <ContactForm lang={lang} labels={labels} />
      <aside className="st-contact-side">
        <div className="st-card">
          <h3 className="st-card-title">{t("contact.sidebarResponseTitle")}</h3>
          <p>{t("contact.sidebarResponseDesc")}</p>
        </div>
        <div className="st-card">
          <h3 className="st-card-title">{t("contact.officeTitle")}</h3>
          <dl className="st-pairs">
            <div>
              <dt>{t("contact.officeEmail")}</dt>
              <dd>
                <a href="mailto:contact@inovexa-erp.com">contact@inovexa-erp.com</a>
              </dd>
            </div>
            <div>
              <dt>{t("contact.officePhone")}</dt>
              <dd>
                <a href="tel:+21622535181">+216 22 535 181</a>
              </dd>
            </div>
            <div>
              <dt>{t("contact.officeWhatsapp")}</dt>
              <dd>
                <a href="https://wa.me/21626583168" target="_blank" rel="noopener noreferrer">
                  +216 26 583 168
                </a>
              </dd>
            </div>
          </dl>
        </div>
        <div className="st-card">
          <h3 className="st-card-title">{t("contact.hoursTitle")}</h3>
          <dl className="st-pairs">
            <div>
              <dt>{t("contact.weekdays")}</dt>
              <dd>{t("contact.weekdaysTime")}</dd>
            </div>
            <div>
              <dt>{t("contact.saturday")}</dt>
              <dd>{t("contact.saturdayTime")}</dd>
            </div>
            <div>
              <dt>{t("contact.sunday")}</dt>
              <dd>{t("contact.sundayTime")}</dd>
            </div>
          </dl>
          <p className="st-muted">{t("contact.afterHoursNote")}</p>
        </div>
      </aside>
    </div>
  );
}

export async function SitePage({ name }: { name: PageName }) {
  const lang = await getSiteLang();
  const data = await loadPage(name, lang);
  const seo = PAGE_SEO[name][lang];
  const legalNote = name === "privacy" || name === "terms" ? LEGAL_NOTE[lang] : undefined;
  return (
    <div className={"st-page st-page-" + name}>
      <JsonLd
        data={pageGraph({
          page: {
            type: name === "about" || name === "contact" ? WEB_PAGE_TYPE[name] : "WebPage",
            lang,
            path: localizedPath(`/${name}`, lang),
            title: seo.title,
            description: seo.description,
          },
        })}
      />
      <Blocks blocks={data.blocks} extras={name === "contact" ? { lang, contact: <ContactSection lang={lang} /> } : { lang }} />
      {legalNote ? (
        <p className="st-wrap st-muted st-legal-note" lang={lang}>
          {legalNote}
        </p>
      ) : null}
    </div>
  );
}
