# INDEXING_PLAN — quelles pages indexer, lesquelles non, et quoi faire dans Search Console

**Aucune promesse d'indexation.** Un fichier de plan du site, un canonical et une balise `index` rendent une page *éligible* ; Google décide seul de l'indexer, après exploration, selon la qualité et l'utilité de la page. Les classements ci-dessous disent ce que le site *demande* aux moteurs, pas ce qu'ils feront.

## 1. Classement

| Classement | Adresses | Détail |
|---|---:|---|
| **À indexer** (MUST INDEX) | 172 | accueil ×3, produits ×3, hub des métiers ×3, 57 pages métier, hub des marchés ×3, 18 pages de marché, index du blog ×3, 70 articles, à propos ×3, contact ×3, confidentialité ×3, conditions ×3 |
| **À améliorer puis indexer** (IMPROVE THEN INDEX) | 1 | `/auth/register` : indexable, mais 23 mots seulement |
| **À ne pas indexer** (SHOULD NOT INDEX) | hors plan du site | écrans privés, API, anciennes adresses `.html` (redirigées), adresses à paramètres, 404 |

Le classement de chaque adresse est dans `data/plan-indexation.csv`.

### À indexer : pourquoi

| Type | Pages | Raison |
|---|---:|---|
| Accueil | 3 | entrée de la marque ; requête « inovexa » en position 3,2 |
| Produits | 3 | 2 427 à 2 599 mots : les 20 modules et les 19 éditions |
| Métiers (hub + 19 × 3 pages) | 60 | contenu propre à chaque métier, FAQ réelle, 764 à 910 mots ; ressemblance maximale entre deux métiers : 38 % |
| Marchés (hub + 6 × 3 pages) | 21 | contenu propre à chaque région, 578 à 708 mots ; ressemblance maximale : 18 % |
| Blog (index + 70 articles) | 73 | 894 à 3 431 mots ; ressemblance maximale entre articles : 10 % |
| À propos, contact | 6 | confiance et coordonnées vérifiées |
| Confidentialité, conditions | 6 | pages légales : indexables, jamais prioritaires |

### À améliorer puis indexer

| Page | Constat | Amélioration proposée | Pourquoi je ne l'ai pas faite |
|---|---|---|---|
| `/auth/register` | 23 mots, aucune donnée structurée ; elle recevrait des requêtes de marque (« inovexa erp inscription ») | trois phrases vraies sous le formulaire : gratuit, 100 % en ligne, sans carte bancaire, 19 éditions ; texte déjà vérifié dans `docs/SEO-AFFIRMATIONS-A-VALIDER.md` | page d'inscription : hors périmètre sans votre accord |

### À ne pas indexer

| Adresses | Mécanisme | Vérifié |
|---|---|---|
| `/auth/login`, `/auth/forgot-password`, `/reset-password`, `/setup`, `/account` | en-tête `X-Robots-Tag: noindex, nofollow` (explorables : un robot doit pouvoir lire le `noindex`) | oui (sondes) |
| `/dashboard`, `/admin`, `/transporteur` | `noindex, nofollow` et `Disallow` dans `robots.txt` | oui |
| `/api/*` | `Disallow` dans `robots.txt` | oui |
| 8 pages `.html` de l'ancien site et 63 articles `blog-<article>.html` | redirection 301 vers la page actuelle | oui (`/index.html`, `/products.html`) ; la liste complète est testée dans `frontend/tests/site-legacy-urls.test.ts` |
| `?utm_*`, `/?lang=…`, `/auth/register?sector=…` | canonical vers l'adresse propre | oui |
| adresse inconnue | vrai statut 404 avec `noindex` (pas de « soft 404 ») | oui |

## 2. Plan du site

- Un seul fichier `https://www.inovexa-erp.com/sitemap.xml` : 173 adresses (français 54, anglais 73, espagnol 46), alternates hreflang sur 172 d'entre elles, 3 entrées vidéo. `lastmod` seulement quand la date est vraie (160 sur 173).
- Déclaré dans `robots.txt` sur l'hôte `www`.
- Pas d'index de plusieurs plans : 173 adresses, la limite est 50 000.

## 3. Actions de votre côté (Search Console), dans cet ordre

1. **Confirmer que la v16 est en ligne** : `/markets/gulf` → 200 ; `/products.html` → 301 vers `/en/products` ; plan du site à 173 `<loc>`. Tant que ce n'est pas le cas, les anciennes adresses qui portent 91 % des impressions restent des 404.
2. **Ajouter une propriété de domaine** `inovexa-erp.com` (validation DNS) : elle couvre `www`, l'hôte sans `www`, `http` et `https`. La propriété actuelle (`https://inovexa-erp.com/`) ne voit que l'hôte sans `www`, qui redirige vers `www`.
3. **Soumettre `https://www.inovexa-erp.com/sitemap.xml`** dans cette propriété (l'ancienne soumission, 148 adresses, date d'avant la v16).
4. **Inspecter 10 adresses** (bouton « Inspecter l'URL », puis « Demander une indexation » pour les pages utiles) : `/`, `/en`, `/es`, `/products`, `/en/products`, `/markets/tunisia`, `/en/markets/gulf`, `/es/markets/south-america`, `/en/blog/best-open-source-erp`, `/en/blog/top-erp-france`. Pour les anciennes adresses (`https://inovexa-erp.com/blog-best-open-source-erp.html`) : l'inspection doit indiquer une redirection.
5. **Lire le rapport « Pages » deux fois, à 7 et à 28 jours** : motifs « Page avec redirection » (attendu pour les `.html`), « Introuvable (404) » (doit baisser), « Explorée, actuellement non indexée » et « Autre version avec canonical correct » (à comprendre page par page).
6. **Relever la date de première détection des 404** pour valider ou écarter l'hypothèse du remplacement de l'ancien site (voir [SEO_AUDIT.md](SEO_AUDIT.md) §5).
7. **Connecter Google Analytics 4** (et le relier à Search Console) : sans lui, aucune conversion n'est mesurable.
8. **Bing Webmaster Tools** : importer la propriété depuis Search Console. Bing alimente d'autres moteurs et certains assistants.

## 4. Critères de réussite, à mesurer sur 28 jours après la mise en ligne

| Indicateur | Point de départ (30 jours avant la v17) | Cible raisonnable | Comment le lire |
|---|---|---|---|
| Pages indexées dans le rapport « Pages » | à relever | augmentation vers les 172 adresses du plan du site | Search Console, rapport « Pages » |
| Impressions quotidiennes | 50 à 130 (depuis le 2 décembre) | retour vers 200 et plus | Search Console, performance |
| Clics | 46 en 30 jours | à suivre, sans cible chiffrée : l'autorité du domaine est nulle | idem |
| Erreurs 404 d'anciennes adresses | à relever | proche de zéro | rapport « Pages » |

Je ne donne pas de cible de classement : aucun outil de suivi de positions n'est connecté et le domaine n'a aucune autorité externe mesurée (Domain Rating 0).
