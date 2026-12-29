// components/site/SiteAnalytics.tsx
// Mesure d'audience des pages publiques : composant serveur qui lit le nonce de la requête et monte la bannière d'accord. Il ne rend RIEN tant
// qu'aucun identifiant de mesure n'est défini (variable NEXT_PUBLIC_GA_MEASUREMENT_ID, voir lib/site/analytics.ts et docs/ANALYTICS.md).
// Monté dans la mise en page des pages publiques (app/(site)/layout.tsx) et dans l'accueil (app/page.tsx), jamais dans les écrans connectés.
import { headers } from "next/headers";
import AnalyticsConsent from "@/components/site/AnalyticsConsent";
import { siteT, type SiteLang } from "@/lib/site/content";
import { GA_MEASUREMENT_ID } from "@/lib/site/analytics";
import { localizedPath } from "@/lib/site/paths";

export default async function SiteAnalytics({ lang }: { lang: SiteLang }) {
  if (!GA_MEASUREMENT_ID) return null;
  const nonce = (await headers()).get("x-nonce") ?? undefined;
  const t = siteT(lang);
  return (
    <AnalyticsConsent
      measurementId={GA_MEASUREMENT_ID}
      nonce={nonce}
      privacyHref={localizedPath("/privacy", lang) + "#cookies"}
      labels={{
        title: t("analytics.title"),
        text: t("analytics.text"),
        accept: t("analytics.accept"),
        refuse: t("analytics.refuse"),
        learnMore: t("analytics.learnMore"),
        region: t("analytics.region"),
      }}
    />
  );
}
