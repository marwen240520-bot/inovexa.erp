// lib/site/pageDates.ts
// Dernière modification réelle du contenu des pages publiques (AAAA-MM-JJ), pour « lastmod » du plan du site (app/sitemap.ts).
// À mettre à jour quand le contenu d'une page change vraiment. Une page absente de la liste n'a pas de « lastmod » : mieux vaut
// pas de date qu'une date inventée (Google ignore un « lastmod » qui se révèle faux).
export const PAGE_UPDATED: Record<string, string> = {
  "/": "2026-12-24",
  "/products": "2026-12-24",
  "/sectors": "2026-12-24",
  "/markets": "2026-12-24",
  "/blog": "2026-12-24",
};
