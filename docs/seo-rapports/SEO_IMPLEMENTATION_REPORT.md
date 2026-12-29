# SEO_IMPLEMENTATION_REPORT — ce que la v17 change, et ce qu'elle ne change pas

Base : `origin/main` au commit `556059a` (v16). La v17 est livrée en fichiers complets (ZIP cumulatif) : rien n'est commité, poussé ni déployé par moi.

## 1. Garde-fous respectés

| Règle | Respect |
|---|---|
| Aucun commit, push, déploiement | Respecté : je livre un ZIP et les commandes ; vous les exécutez |
| Aucune modification de base de données, aucune migration | Respecté : ni `backend/`, ni migration, ni donnée touchés |
| Aucune fonction de l'ERP modifiée, aucune logique d'inscription, de connexion ou d'abonnement modifiée | Respecté : l'inscription n'est pas touchée ; seul un lien vers elle est ajouté en fin d'article |
| Aucune page, aucune langue, aucun lien supprimés | Respecté : aucun fichier supprimé ; le plan du site garde ses 173 adresses |
| Arabe | Le dépôt ne contient aucun caractère arabe ; rien n'est retiré et aucun mot-clé arabe n'est visé (voir [MULTILINGUAL_SEO_AUDIT.md](MULTILINGUAL_SEO_AUDIT.md)) |
| Aucune adresse existante changée sans plan de redirection | Respecté : aucune adresse ne change |
| Aucune donnée, note, avis, client ou volume inventés | Respecté ; les lignes sans mesure portent « n.d. » |
| Aucun secret exposé | Respecté |

## 2. Changements de code

| # | Changement | Fichiers | Pourquoi (preuve) | Test |
|---|---|---|---|---|
| 1 | `/favicon.ico` existe (16, 32, 48 px) et une icône PNG de 96 px est déclarée | `frontend/public/favicon.ico` (nouveau, 6 867 octets), `frontend/public/images/icons/favicon-96.png` (nouveau), `frontend/app/layout.tsx` | sonde « avant » : 404 ; « après » : 200 `image/x-icon` | audit « après » ; e2e « en-têtes de cache : … icônes » |
| 2 | L'article mis en avant de l'index du blog passe en titre H2 (3 langues) | `frontend/app/(site)/blog/page.tsx` | « avant » : 3 × saut H1 → H3 | audit « après » : 0 `hierarchie-titres` |
| 3 | 8 titres de pays d'un article passent de H4 à H3 | `frontend/content/site/posts/mediterranean-sme-erp.json` | « avant » : le seul saut H2 → H4 des 70 articles | audit « après » ; JSON valide |
| 4 | La redirection de langue (307, selon cookie puis navigateur) ne s'applique plus qu'à la racine `/` ; elle ne s'applique jamais aux robots | `frontend/lib/site/langRouting.ts`, `frontend/tests/site-routing.test.ts`, `frontend/e2e/seo-langues-urls.spec.ts`, `docs/SEO.md` | « avant » : `/products` avec un navigateur anglais → 307 `/en/products` ; « après » : 200 en français, sans `Vary` | 19 tests unitaires ; e2e réécrit |
| 5 | Toute fin d'article propose l'inscription gratuite (« Commencer gratuitement », « Get started free », « Empezar gratis »), sans doublon quand l'article en propose déjà une | `frontend/lib/site/postCta.ts` (nouveau), `frontend/app/(site)/blog/[slug]/page.tsx` | 29 articles sur 70 sans lien d'inscription dans leur contenu | `frontend/tests/post-cta.test.ts` (6 tests, dont les 70 articles réels) ; e2e « fin d'article » |
| 6 | Outil d'audit réutilisable : `npm run seo:audit` (liens, titres, canonical, hreflang, données structurées, contenu, **cohérence de la langue** de chaque page) | `frontend/scripts/seo-audit.mjs`, `frontend/scripts/seo-audit-core.mjs`, `frontend/package.json` | rend la mesure reproductible | `frontend/tests/seo-audit-core.test.ts` (27 tests) |
| 7 | 15 documents (un index et 14 rapports) et 17 fichiers de données | `docs/seo-rapports/**`, `docs/README.md`, `docs/SEO.md`, `CHANGELOG.md` | exigence de la mission | — |

### Détail du changement 4 (le plus sensible)

Avant : chaque adresse publique sans préfixe était redirigée (307) vers `/en` ou `/es` d'après le cookie `lang`, puis `Accept-Language`, sauf pour les robots et les articles. Conséquence : une même adresse (`/products`) pouvait afficher le français à l'un et renvoyer vers une autre adresse à l'autre ; les moteurs qui n'annoncent pas un robot (ou les outils d'audit) voyaient un comportement variable.

Après : la page `/` reste redirigée pour les internautes qui ont une langue mémorisée ou un navigateur anglais ou espagnol (`Vary: Accept-Language, Cookie, User-Agent` seulement sur cette page). Toute autre adresse publique sert sa propre langue : l'adresse décide (`/products` en français, `/en/products` en anglais, `/es/products` en espagnol), et le sélecteur de langue ainsi que les balises hreflang font le reste. Les adresses `/en/…` et `/es/…` n'ont jamais été redirigées, et `/fr/…` garde son 308 vers l'adresse sans préfixe.

Inconvénient assumé : un anglophone qui reçoit un lien `/products` voit la page en français ; il passe à l'anglais avec le sélecteur de langue (lien ordinaire, mémorisé par cookie). Google, lui, présentera la bonne version aux anglophones grâce aux hreflang. Retour en arrière possible en restaurant l'ancien bloc de `langRouting.ts` (historique git de la v16).

## 3. Ce que j'ai évalué et **pas** fait, avec la raison

| Idée du plan | Décision | Raison |
|---|---|---|
| `llms.txt` | Non | Google Search indique que ce fichier n'est pas nécessaire pour les fonctions de recherche générative, et son responsable de la recherche a déclaré qu'aucun système d'IA ne l'utilisait ; aucun gain démontré ([GEO_AEO_STRATEGY.md](GEO_AEO_STRATEGY.md)) |
| Balise `max-image-preview:large` | Non | gain faible (aperçus larges, Discover) ; le contrat e2e actuel exige l'absence de balise `robots` sur les pages indexables ; à reconsidérer si un trafic Discover apparaît |
| Pages par pays (Arabie saoudite, Maroc, France…) | Non | sans fait local vérifié (fiscalité, facturation électronique, devise), elles seraient des pages minces ; les six pages de marché de la v16 couvrent les régions ([COUNTRY_TARGETING_PLAN.md](COUNTRY_TARGETING_PLAN.md)) |
| Version portugaise (Brésil, Portugal) | Non | consigne : étudier seulement, sans accord ; étude dans [COUNTRY_TARGETING_PLAN.md](COUNTRY_TARGETING_PLAN.md) |
| Pages et mots-clés en arabe | Non | consigne ; l'application n'a d'ailleurs pas de version arabe |
| Page « Tarifs » | Non | le produit est gratuit et sans formule : l'ancien `/pricing.html` redirige vers l'accueil anglais ; créer une page de prix inventerait une offre |
| Index de plans du site (plusieurs fichiers) | Non | 173 adresses, très loin de la limite de 50 000 ; un seul fichier avec les hreflang est plus simple |
| Données structurées `Product`, `AggregateRating`, `Review` | Non | aucun avis réel n'existe ; Google exige des avis authentiques pour ces balises |
| Réécriture des 19 pages métier pour baisser de 38 % à moins | Non | sous le seuil de 50 % ; une réécriture sans fait nouveau vérifié ajouterait du remplissage |
| Nouveaux articles | Non | aucun fait nouveau vérifié ; le plan éditorial est dans [CONTENT_STRATEGY.md](CONTENT_STRATEGY.md) |
| Modification de la page d'inscription (23 mots) | Non | la page d'inscription est hors périmètre sans votre accord ; proposition dans [INDEXING_PLAN.md](INDEXING_PLAN.md) |
| Création de comptes Search Console, Bing, GA4, fiches d'annuaires | Non | actions sur vos comptes ; marche à suivre dans [INDEXING_PLAN.md](INDEXING_PLAN.md) et [BACKLINK_STRATEGY.md](BACKLINK_STRATEGY.md) |

## 4. Avant / après (mesures locales du 25 décembre 2026)

| Mesure | Avant (v16) | Après (v17) |
|---|---|---|
| Problèmes critiques / importants / mineurs / information | 0 / 1 / 30 / 14 | 0 / 0 / 26 / 14 |
| `/favicon.ico` | 404 | 200 |
| Sauts de niveau de titre | 4 | 0 |
| `/products` avec un navigateur anglais | 307 vers `/en/products` | 200, français |
| Articles avec un lien d'inscription en fin de page | 41 sur 70 (dans le contenu) | 70 sur 70 |
| Adresses du plan du site | 173 | 173 |
| Pages avec le bon `canonical` | 173 sur 173 | 173 sur 173 |
| Pages dont la langue est cohérente (balise, titre, description, texte, `og:locale`) | 173 sur 173 | 173 sur 173 |
| Lighthouse (mobile, 8 pages × 3 passages) : SEO / accessibilité | 100 / 100 | 100 / 100 |

Lighthouse, performance et Core Web Vitals : aucun changement mesurable (les écarts sont ceux du bruit d'une machine de test à deux cœurs) ; voir [CORE_WEB_VITALS_REPORT.md](CORE_WEB_VITALS_REPORT.md).

## 5. Résultats des vérifications

Toutes les vérifications ont été rejouées le 25 décembre 2026 sur un **export neuf de `origin/main` (`556059a`) auquel on ajoute le ZIP** : rien de mon poste de travail n'a un autre chemin que le ZIP. La base de données utilisée est une base d'essai jetable, jamais la production.

| Contrôle | Résultat |
|---|---|
| Fichiers du ZIP · dont fichiers du serveur (`backend/`) | 51 · 0 (aucune migration, aucune route de l'API) |
| Différence entre ma copie de travail et l'export + ZIP | 1 : le dossier `backend/uploads/` (images de profil créées par mes essais locaux, ignoré par git, absent du ZIP) |
| `scripts/ci/forbidden-files.sh` | aucun fichier interdit (1236 fichiers vérifiés) |
| `npm ci` (interface) · `tsc --noEmit` | exit 0 · exit 0 |
| `npm run lint` | 0 erreur, 154 avertissements (plafond du dépôt : 157) |
| Vitest | 26 fichiers, **433 tests, tous verts** (dont 27 de `seo-audit-core`, 6 de `post-cta`, 19 de `site-routing`) |
| `npm run quality` (cliquet) | conforme : `rawFetchCalls` 135, `inlineStyles` 3468 (inchangés) |
| `npm run build` | réussi, 121 pages générées |
| Serveur : `npm ci` + build (non modifié, construit pour la pile des parcours) | exit 0 |
| Playwright `parcours` (58 tests) | **57 réussis**, 1 ignoré, 0 échec |
| Playwright `bureau` + `mobile` (304 tests) | **283 réussis**, 21 ignorés, 0 échec |

Les 22 tests ignorés le sont par des conditions écrites dans les tests eux-mêmes (`test.skip`) : écran propre à l'ordinateur ou au téléphone, `E2E_COOKIE=1` requis pour le test de cookie de session, `E2E_PSQL` requis pour les écrans administrateur et transporteur du test mobile (variable absente de mon poste d'essai).

**Premier passage complet, avant corrections des tests : 2 échecs sur les 58 tests `parcours`, aucun sur `bureau` et `mobile`.** Les deux sont des tests, pas le site :

1. `seo-langues-urls.spec.ts` (sélecteur de langue du pied de page) attendait encore l'ancienne redirection par cookie sur une page profonde (`/about` → `/es/about`), que la v17 a retirée volontairement. Test réécrit : le cookie espagnol ramène l'accueil `/` vers `/es`, tandis que `/about` reste en français ; les 21 tests du fichier passent.
2. `inscription-configuration.spec.ts` (connexion d'un compte neuf) : `net::ERR_ABORTED` sur le second `page.goto("/auth/login")`. Cause mesurée par une sonde jetable, trois fois de suite : après l'effacement de la session, l'ERP resté ouvert reçoit un 401 (environ 0,34 s) puis se renvoie lui-même vers la connexion (environ 0,38 s), en concurrence avec la navigation du test. Code existant, sans lien avec le référencement et non modifié ; le test quitte maintenant l'ERP avant d'effacer la session.

Le second passage complet (tableau ci-dessus) a été fait avec ces deux corrections de tests. Depuis, seuls trois fichiers de documentation ont changé : ce paragraphe, `CHANGELOG.md` et deux corrections de précision dans `SEO_AUDIT.md` (les six pages sans lien dans le contenu sont `/about` et `/terms`, chacune en trois langues ; les LCP médians vont de 1,06 à 1,74 s). Le ZIP envoyé a été comparé fichier par fichier au ZIP vérifié.

**Ce que ces vérifications ne prouvent pas** : le comportement de la production (la v16 n'y est pas confirmée), l'effet sur les classements, les clics ou l'indexation par Google, l'INP (non mesurable en laboratoire) ni les Core Web Vitals réels des visiteurs.

## 6. Mise en ligne et contrôles après déploiement

Les commandes `git` sont données dans le message qui accompagne le ZIP. Après le déploiement, contrôler depuis votre poste :

```powershell
curl.exe -sI https://www.inovexa-erp.com/markets/gulf                      # 200
curl.exe -sI https://www.inovexa-erp.com/products.html                      # 301 vers /en/products
curl.exe -sI https://www.inovexa-erp.com/favicon.ico                        # 200, image/x-icon
curl.exe -sI -H "Accept-Language: en" https://www.inovexa-erp.com/products  # 200, sans redirection
curl.exe -sI -H "Accept-Language: en" https://www.inovexa-erp.com/         # 307 vers /en
curl.exe -s https://www.inovexa-erp.com/sitemap.xml | Select-String "<loc>" | Measure-Object   # 173
```
