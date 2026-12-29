# SEO_AUDIT — audit technique et de contenu (v17)

Périmètre : le site public, 173 adresses du plan du site (français sans préfixe, `/en`, `/es`), plus 22 sondes sur des adresses particulières et 10 sondes de redirection de langue. Mesures du 25 décembre 2026 : build de la v16 (commit `556059a`, « avant ») et build de la v17 (« après »), servis en local ; audit par `frontend/scripts/seo-audit.mjs` ; Lighthouse 13 ; Search Console des 30 derniers jours.

## 1. Note

La note est **mon jugement chiffré sur des preuves**, pas une mesure de Google. Elle somme sept piliers.

| Pilier | Points | Avant (v16) | Après (v17) | Pourquoi |
|---|---:|---:|---:|---|
| 1. Exploration et indexabilité (robots, statuts, redirections, plan du site, canonical) | 20 | 18 | 19 | Avant : `/favicon.ico` en 404. Reste : propriété Search Console sur l'hôte sans `www`, mise en ligne de la v16 non confirmée |
| 2. Contenu et balises (titres, descriptions, H1–H3, contenu unique, maillage) | 20 | 17 | 18 | Avant : 4 sauts de niveau de titre, 29 articles sans lien d'inscription en fin de page. Reste : 20 paires de pages métier à 35–38 % de ressemblance |
| 3. International (adresses par langue, hreflang, marchés) | 15 | 12 | 14 | Avant : redirection de langue sur toutes les pages profondes. Reste : articles non traduits, portugais non couvert (décision) |
| 4. Données structurées et aperçus | 10 | 8 | 8 | Complet et sans note ni avis inventés. Aucun résultat enrichi attendu sans vrais avis |
| 5. Performance (laboratoire) | 10 | 9 | 9 | LCP médian de 1,06 à 1,74 s selon la page (une passe isolée à 2,65 s), CLS 0 ; temps de blocage variable sur l'accueil ; INP non mesurable en laboratoire |
| 6. Visibilité mesurée et conversion | 10 | 3 | 3 | 46 clics et 7 092 impressions en 30 jours, CTR 0,65 % ; impressions en chute depuis le 1ᵉʳ décembre ; aucune donnée de conversion (GA4 non connecté) |
| 7. Autorité (liens entrants, marque) | 15 | 0 | 0 | Domain Rating Ahrefs : 0 (concurrents : 59 à 96) |
| **Total** | **100** | **67** | **71** | |

Sur les cinq piliers qui dépendent du code (1 à 5, soit 70 points) : **64/70 avant, 68/70 après** (91 % → 97 %). La note de 83/100 donnée à la v15 mesurait seulement le site ; elle n'est pas comparable à ces 67 et 71, qui ajoutent la visibilité mesurée et l'autorité, où le code ne peut rien. **Les 29 points manquants sont presque tous hors du code** : autorité (15), visibilité mesurée (7) et le reste des piliers 1 à 3 (7).

## 2. Résultat de l'audit automatique

| Gravité | Avant (v16) | Après (v17) |
|---|---:|---:|
| Critique | 0 | 0 |
| Important | 1 | 0 |
| Mineur | 30 | 26 |
| Info | 14 | 14 |
| **Total** | **45** | **40** |

| Code | Gravité | Avant | Après | Sens |
|---|---|---:|---:|---|
| `sonde-favicon` | important | 1 | 0 | `/favicon.ico` répondait 404 (corrigé en v17) |
| `contenu-tres-semblable` | mineur | 20 | 20 | deux pages de même type (métiers) partagent au moins 35 % de séquences de 5 mots ; volontaire : même structure |
| `hierarchie-titres` | mineur | 4 | 0 | saut de niveau de titre (corrigé en v17) |
| `sans-lien-contextuel` | mineur | 6 | 6 | page liée seulement depuis le menu ou le pied de page (« À propos » et « Conditions d'utilisation », chacune en trois langues) |
| `jsonld-absent` | info | 1 | 1 | pas de données structurées sur l'inscription (voulu) |
| `sitemap-sans-lastmod` | info | 13 | 13 | entrée du plan du site sans date de dernière modification |

Les 4 problèmes « titres » et le favicon sont corrigés ; les 26 « mineurs » restants sont des constats volontaires ou sous seuil (détail en §4). Les premiers essais de l'outil avaient signalé 72 problèmes « importants » : c'étaient des faux positifs de l'outil lui-même (nœuds JSON-LD de simple référence, racine avec ou sans barre finale), corrigés avant la mesure « avant » ci-dessus, qui a été refaite avec l'outil corrigé sur le build inchangé de la v16.

### Ce qui est conforme, sur les 173 adresses

| Contrôle | Résultat | Preuve |
|---|---|---|
| Statut HTTP | 173 × 200 | `audit-apres-pages.csv`, colonne `statut` |
| Un seul H1 par page | 173 / 173 | colonne `h1` |
| Titres | 27 à 60 caractères | `fitMetaTitle` (60 max) |
| Descriptions | 110 à 160 caractères | `fitMetaDescription` (160 max) |
| Canonical | 173 / 173 conformes (la racine renvoie `https://www.inovexa-erp.com`, sans barre finale, forme acceptée comme avec la barre) | audit |
| hreflang | 172 pages (la 173ᵉ, l'inscription, n'en a pas, voulu) ; auto-référence et réciprocité sans erreur | [HREFLANG_VALIDATION.md](HREFLANG_VALIDATION.md) |
| Liens internes cassés | 0 | audit |
| Pages orphelines | 0 | audit |
| Profondeur de clic | 0 : 1 page ; 1 : 27 ; 2 : 105 ; 3 : 40 (aucune page à 4 clics ou plus) | audit |
| Contenu mince | aucune page sous le seuil | mots dans `<main>` : accueil 1 155–1 247, produits 2 427–2 599, métiers 764–910, marchés 578–708, articles 894–3 431 |
| Rendu serveur | le HTML brut contient titre, H1, canonical, liens et JSON-LD ; le DOM rendu est identique (seule la racine diffère, parce que le navigateur de test est en anglais et reçoit la redirection voulue vers `/en`) | `rendu` dans `audit-apres-resume.json` |
| `robots.txt` | `Allow: /`, `Disallow` pour `/api/`, `/dashboard/`, `/admin/`, `/transporteur/`, plan du site déclaré sur `www` | audit |
| Pages privées | `noindex, nofollow` en en-tête sur `/auth/login`, `/auth/forgot-password`, `/reset-password`, `/setup`, `/dashboard`, `/admin`, `/account` | sondes |
| 404 | vrai statut 404 pour 5 adresses inconnues (page, métier, marché, article, page espagnole) | sondes |
| Redirections | `/products/` → 308 `/products` ; `/index.html` → 301 `/` ; `/products.html` → 301 `/en/products` | sondes |
| Paramètres | `/products?utm_source=…` a pour canonical `/products` ; `/?lang=es` a pour canonical la racine ; `/auth/register?sector=…` a pour canonical `/auth/register` | sondes |
| Fichiers | manifeste, logo, image de partage, vérification Search Console : 200 ; `/favicon.ico` : 200 après la v17 (404 avant) | sondes |

### Pages par type et par langue

| Type de page | Français | Anglais | Espagnol | Total |
|---|---:|---:|---:|---:|
| accueil | 1 | 1 | 1 | 3 |
| produits | 1 | 1 | 1 | 3 |
| à propos | 1 | 1 | 1 | 3 |
| contact | 1 | 1 | 1 | 3 |
| confidentialité | 1 | 1 | 1 | 3 |
| conditions | 1 | 1 | 1 | 3 |
| index du blog | 1 | 1 | 1 | 3 |
| articles | 19 | 39 | 12 | 70 |
| index des métiers | 1 | 1 | 1 | 3 |
| métiers | 19 | 19 | 19 | 57 |
| index des marchés | 1 | 1 | 1 | 3 |
| marchés | 6 | 6 | 6 | 18 |
| inscription | 1 | 0 | 0 | 1 |
| **Total** | **54** | **73** | **46** | **173** |

### Volume de texte par type de page

| Type de page | Pages | Minimum | Médiane | Maximum |
|---|---:|---:|---:|---:|
| accueil | 3 | 1 155 | 1 235 | 1 247 |
| produits | 3 | 2 427 | 2 585 | 2 599 |
| à propos | 3 | 347 | 359 | 360 |
| contact | 3 | 308 | 324 | 335 |
| confidentialité | 3 | 1 270 | 1 473 | 1 536 |
| conditions | 3 | 1 279 | 1 418 | 1 435 |
| index du blog | 3 | 1 668 | 1 783 | 2 066 |
| articles | 70 | 894 | 1 693 | 3 431 |
| index des métiers | 3 | 712 | 758 | 767 |
| métiers | 57 | 764 | 842 | 910 |
| index des marchés | 3 | 354 | 374 | 379 |
| marchés | 18 | 578 | 622 | 708 |
| inscription | 1 | 23 | 23 | 23 |

(Mots dans la zone principale `<main>`, hors menu et pied de page.)

## 3. Problèmes trouvés et corrigés dans la v17

| # | Problème | Gravité | Preuve | Correction | Statut |
|---|---|---|---|---|---|
| 1 | `/favicon.ico` répondait 404 : les navigateurs et plusieurs robots le demandent par défaut | important | sonde `favicon` : 404 (avant) → 200 `image/x-icon` (après) | `favicon.ico` 16/32/48 px et PNG 96 px ; `icons` du layout | corrigé |
| 2 | Index du blog (×3 langues) : un H1 suivi de titres H3 | mineur | audit « avant » : 3 × `hierarchie-titres` | l'article mis en avant passe en H2 | corrigé |
| 3 | Un article (`mediterranean-sme-erp`) saute de H2 à H4 | mineur | 1 × `hierarchie-titres`, le seul sur 70 articles | 8 titres H4 → H3 | corrigé |
| 4 | Toute page française sans préfixe était redirigée (307) vers `/en` ou `/es` selon cookie ou navigateur : une même adresse servait plusieurs langues | important pour le principe « pas de changement de langue par redirection sur une même adresse » | sondes « avant » : `/products` avec navigateur anglais → 307 ; « après » : 200 | la redirection ne s'applique plus qu'à la racine `/` (jamais aux robots) ; tests unitaires et e2e mis à jour | corrigé |
| 5 | 29 articles se terminaient sans lien d'inscription (seulement « Réserver un appel ») | mineur (conversion) | 41 articles sur 70 avaient un lien d'inscription dans `<main>` | bouton « Commencer gratuitement » ajouté en fin d'article quand l'article n'en propose pas ; texte des articles inchangé | corrigé |

## 4. Constats restants

| # | Constat | Gravité | Action | Pourquoi pas corrigé dans la v17 |
|---|---|---|---|---|
| 1 | Propriété Search Console = `https://inovexa-erp.com/` (sans `www`) ; plan du site soumis sous cette adresse (qui redirige en 308 vers `www`) | important | créer une propriété de domaine, soumettre `https://www.inovexa-erp.com/sitemap.xml` | action dans Search Console, hors du code |
| 2 | Mise en ligne de la v16 non confirmée (les `curl` du 25 décembre montraient encore l'ancien déploiement) | important | refaire les 4 vérifications de [INDEXING_PLAN.md](INDEXING_PLAN.md) | déploiement : à votre main |
| 3 | Impressions en chute depuis le 1ᵉʳ décembre (voir §5) | important | vérifier d'abord si l'ancien site a été remplacé vers cette date (§5), puis suivre la procédure du §5 | cause non démontrable avec les données disponibles ; les redirections 301 de la v16 sont le correctif, une fois en ligne |
| 4 | 20 paires de pages métier entre 35 % et 38 % de ressemblance (restaurant/hôtellerie, services/immobilier…) | mineur | surveiller ; réécrire les paragraphes communs seulement avec des faits vérifiés du catalogue | sous le seuil de 50 % ; aucun risque de doublon constaté |
| 5 | 6 pages (`/about` et `/terms`, chacune en trois langues) n'ont aucun lien dans le contenu, seulement dans le menu et le pied de page | mineur | aucune pour les conditions d'utilisation (normal pour une page légale) ; un lien vers « À propos » depuis l'accueil est possible | pas de changement de la mise en page de l'accueil sans votre accord |
| 6 | 13 adresses du plan du site sans `lastmod` | information | aucune : seules les dates vraies sont publiées | voulu |
| 7 | `/auth/register` : 23 mots, indexable, sans données structurées | mineur | ajouter une courte présentation | page d'inscription : hors périmètre sans votre accord |
| 8 | Articles non traduits : sur 46 sujets, 27 existent en anglais seulement, 7 en français seulement, 12 dans les trois langues | information | [CONTENT_STRATEGY.md](CONTENT_STRATEGY.md) | aucune traduction n'est inventée ; pas de hreflang vers une page inexistante |
| 9 | Aucune note ni avis : pas de résultat enrichi « application logicielle » possible | information | collecter de vrais avis avant tout balisage | interdit d'inventer |
| 10 | Autorité : Domain Rating 0 | important (hors code) | [BACKLINK_STRATEGY.md](BACKLINK_STRATEGY.md) | travail de fond hors code |

## 5. Visibilité réelle (Search Console, 25 novembre – 23 décembre 2026)

Source : Windsor.ai, propriété `https://inovexa-erp.com/`, 30 jours, recherche web.

- **46 clics, 7 092 impressions, CTR 0,65 %, position moyenne 14,2.** Appareils : ordinateur 30 clics sur 5 015 impressions ; mobile 16 sur 1 999 ; tablette 0 sur 78.
- **91 % des impressions portent sur d'anciennes adresses `.html`** (56 pages) : l'ancien site. La v16 les redirige en 301 vers les pages actuelles ; tant qu'elle n'est pas en ligne et recrawlée, ce capital n'est pas transféré.
- **Chute au 1ᵉʳ décembre** : 592 à 978 impressions par jour du 25 au 30 novembre, 242 le 1ᵉʳ décembre, puis environ 50 à 130 par jour jusqu'au 23. Une seule page, `/blog-best-open-source-erp.html`, faisait 377 à 875 impressions par jour avant la chute et 0 à 2 après le 2 décembre. Hors de cette page : 181 impressions par jour avant, 85 après.
- **Trois explications possibles, aucune démontrée** (l'historique de 16 mois et le journal de déploiement ne sont pas accessibles) :
  1. **Le remplacement de l'ancien site statique par la nouvelle application sur le même domaine.** Indices : l'export de l'ancien site date du 25 novembre (`docs/contenu-site`, 71 pages `.html`) ; les pages publiques actuelles apparaissent dans git pour la première fois le 8 décembre (commit `6ef2334`) ; le code des redirections note que « le nouveau site a laissé » les anciennes adresses « en 404 ». Si l'ancien site a cessé de répondre vers le 1ᵉʳ décembre, ses adresses ont renvoyé 404 jusqu'à la v16, et Google les retire de son index après quelques passages. **Hypothèse à vérifier en premier.**
  2. **Les mises à jour de Google.** Mise à jour de fond du 10 au 24 novembre 2026, autre mise à jour de fond à partir du 2 décembre 2026 (encore en cours le 16 décembre, terminée vers le 18 selon une seconde source), mise à jour anti-spam les 8 et 9 décembre (sources : Search Engine Roundtable, Marketing4eCommerce). C'est une coïncidence de dates, pas une preuve de cause.
  3. **La volatilité normale** d'une page placée entre la 6ᵉ et la 12ᵉ position (position 10,0 en moyenne sur 30 jours).
- **Pour établir la cause** : (1) Vercel : date d'affectation du domaine `inovexa-erp.com` à la nouvelle application et journal de déploiement du 25 novembre au 8 décembre ; (2) Search Console, « Inspection de l'URL » sur `https://inovexa-erp.com/blog-best-open-source-erp.html`, puis rapport « Pages » → « Introuvable (404) » avec la date de première détection ; (3) historique de 16 mois dans Search Console (la période d'essai du connecteur n'en donne que 30 jours).
- **Aucun résultat enrichi** : la seule apparence relevée est « résultat traduit » (24 impressions).
- **IA générative** : 791 impressions dans des fonctions de réponse générée pour `/blog-best-open-source-erp.html`, 158 pour la racine (2 clics), 160 pour `/blog-erp-for-saas-companies.html`.

Détail : [KEYWORD_RESEARCH.md](KEYWORD_RESEARCH.md) et `data/gsc-30j-*.csv`.

## 6. Ce que cet audit ne peut pas dire

- Le classement réel par pays et par requête : aucun outil de suivi de positions n'est connecté ; la position moyenne de la Search Console est la seule mesure.
- Les volumes de recherche et la difficulté des mots-clés : n.d. (Semrush sans unités, Ahrefs gratuit).
- L'expérience réelle des internautes (Core Web Vitals de terrain) : le trafic est trop faible pour qu'il existe un rapport, et PageSpeed Insights n'est pas accessible depuis l'environnement de test.
- Le comportement et la conversion : Google Analytics 4 n'est pas connecté.
- L'état de la production : le shell de test ne peut pas atteindre `www.inovexa-erp.com`.
