// components/site/Breadcrumbs.tsx
// Fil d'Ariane visible (Accueil › Blog › Article). Le même fil est publié aux moteurs de recherche en JSON-LD (BreadcrumbList,
// lib/site/seo.ts) : Google exige que les données structurées correspondent à ce que la page affiche. Composant serveur.
import Link from "next/link";

export interface BreadcrumbItem {
  name: string;
  /** Adresse (préfixe de langue compris). Le dernier élément, la page courante, n'a pas de lien. */
  href?: string;
}

export default function Breadcrumbs({ items, label }: { items: BreadcrumbItem[]; label: string }) {
  return (
    <nav className="st-crumbs" aria-label={label}>
      <ol>
        {items.map((item, index) => {
          const last = index === items.length - 1;
          return (
            <li key={index}>
              {item.href && !last ? (
                <Link href={item.href}>{item.name}</Link>
              ) : (
                <span aria-current={last ? "page" : undefined}>{item.name}</span>
              )}
            </li>
          );
        })}
      </ol>
    </nav>
  );
}
