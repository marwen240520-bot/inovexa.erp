// app/not-found.tsx — page 404 : toute adresse inconnue, et tout notFound() d'une page.
// Dans la langue de l'adresse (/…, /en/…, /es/…) et avec l'en-tête et le pied de page du site public ; le statut reste 404 (et Next ajoute « noindex »).
import type { Metadata } from "next";
import SiteLayout from "@/app/(site)/layout";
import NotFoundContent from "@/components/site/NotFoundContent";
import { getSiteLang, siteT } from "@/lib/site/content";

export async function generateMetadata(): Promise<Metadata> {
  const t = siteT(await getSiteLang());
  return { title: t("notFound.title"), robots: { index: false, follow: true } };
}

export default function NotFound() {
  return (
    <SiteLayout>
      <NotFoundContent />
    </SiteLayout>
  );
}
