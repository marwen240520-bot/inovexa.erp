// app/auth/register/layout.tsx — « Créer un compte gratuit » : seul écran du dossier /auth à référencer (page d'atterrissage de tous les boutons « Commencer gratuitement »).
// Son adresse est unique (la langue dépend de la personne) : titre et description dans sa langue, adresse canonique, pas de hreflang.
import type { Metadata } from "next";
import type { ReactNode } from "react";
import { getRequestLanguage } from "@/lib/requestLanguage";
import { PAGE_SEO } from "@/lib/site/pageSeo";
import { buildPageMetadata } from "@/lib/site/seo";

export async function generateMetadata(): Promise<Metadata> {
  const lang = await getRequestLanguage();
  const { title, description } = PAGE_SEO.register[lang];
  return buildPageMetadata({ lang, title, description, paths: { [lang]: "/auth/register" }, singleUrl: true });
}

export default function Layout({ children }: { children: ReactNode }) {
  return children;
}
