# Référencement (SEO) du site public (v15 et v16)

Ce document décrit comment le site public d'Inovexa ERP (accueil, produits, secteurs, blog, à propos, contact, mentions légales, inscription) est préparé pour les
moteurs de recherche, ce que la v15 a corrigé après l'audit SEO du 24 décembre 2026 (note de départ : 51/100), comment le vérifier, et ce qui reste à décider ou
à faire en dehors du code. **Tout ce qui est écrit ici a été relevé dans le code ou mesuré sur un site de test local ; rien n'a été mesuré sur la production** (le
site de production n'est pas joignable depuis l'environnement de développement) : les contrôles à faire après la mise en ligne sont au §11.

**Périmètre.** L'interface du site public change ; **aucune route de l'API, aucune migration, aucune table ni donnée n'est touchée, aucun fichier n'est supprimé.**
Les écrans de l'ERP (connexion, tableau de bord, compte, administration) ne sont pas du référencement : ils restent privés (§8).

**v16 (24 décembre 2026).** Suite au plan établi à partir de la Search Console (pages qui ont des impressions : `best-open-source-erp`, l'accueil, « Produits », `top-erp-tunisia`,
`best-erp-software`) : anciennes adresses « .html » redirigées en 301, six pages « pays et régions », contenu propre à chacune des 19 éditions, page « Produits » réécrite et allégée, sept nouveaux
articles en français, maillage interne par thèmes, écran de chargement racine retiré, et relecture de tous les textes contre le code. **Les §15 à §20 décrivent la v16 ; les §1 à §14 décrivent la v15,
mis à jour là où la v16 les change** (nombre d'adresses, `x-default`, articles, tests).

## 1. Ce que la v15 corrige

| Thème de l'audit | Correction | Où |
|---|---|---|
| **C1** — hôte unique | un seul hôte officiel, `https://www.inovexa-erp.com`, partout (liens canoniques, hreflang, plan du site, données structurées) ; redirection `inovexa-erp.com` → `www` (301) | §2 |
| **C2** — une adresse par langue | une adresse par langue : `/…` (français), `/en/…`, `/es/…` ; hreflang ; `<html lang>` ; sélecteurs de langue en vrais liens ; vrais statuts 404 et 308 | §3 |
| **H3, H4, M1, M2, M4** — métadonnées, JSON-LD, titres et descriptions de toutes les pages | titres ≤ 60 caractères et descriptions ≤ 160 sur **toutes** les pages (articles compris, par règle centrale), Open Graph et Twitter par langue, 3 images de partage, JSON-LD par type de page | §4, §5 |
| **H1, M5, M6** — image de fond, écran de chargement, images et cache | image de fond en AVIF/WebP (22 Ko au lieu de 1,2 Mo), écran de chargement plafonné, en-têtes de cache | §7 |
| **H5, H6, M9, M10** — pages de secteur, maillage du blog, FAQ, contenu | 19 pages de secteur × 3 langues + page « Secteurs », articles liés, questions fréquentes tirées du catalogue réel | §6 |
| **M3, M7, M8, L1 à L8** — `noindex` privé, plan du site, 404, manifeste, icônes, détails | `noindex` des écrans privés, plan du site complet et sincère, page 404 dans la langue, manifeste, icônes, fil d'Ariane, lien de confidentialité localisé… | §8 à §10 |
| **H2** — le HTML n'est pas mis en cache | **non corrigé, par construction** (nonce de sécurité par requête) : voir la décision 1 (§12) | §12 |

## 2. Un seul hôte (C1)

L'adresse officielle est **`https://www.inovexa-erp.com`** (avec « www »). Elle vient de `NEXT_PUBLIC_SITE_URL` (variable lue **au build** : la modifier demande un
nouveau déploiement ; valeur par défaut dans le code = la même). Le code de référence est `frontend/lib/site/siteHost.js` (lu aussi par `next.config.js`) et
`frontend/lib/site/siteUrl.ts` (adresses absolues).

- En production, `next.config.js` redirige `inovexa-erp.com/<chemin>` vers `www.inovexa-erp.com/<chemin>` (301). `SITE_HOST_REDIRECT=off` (lue au build) désactive
  cette redirection de l'application, à utiliser si l'hébergeur la fait déjà ou la fait dans l'autre sens.
- La redirection ne vise que l'hôte « jumeau » exact (`inovexa-erp.com`, adresse conservée : chemin et paramètres) et seulement en production ; les prévisualisations (`*.vercel.app`),
  `localhost` et les adresses IP ne sont pas concernés.
- **Attention à la configuration du domaine chez l'hébergeur** : si Vercel redirige déjà `www` vers l'apex (ou l'inverse), les deux redirections se contredisent et
  le site boucle. Le domaine principal du projet doit être `www.inovexa-erp.com` ; l'apex redirige vers lui. Voir `docs/MISE-EN-PRODUCTION.md` (variables et contrôle
  par `curl.exe -sI`).
- `robots.txt` et `sitemap.xml` désignent le même hôte.

## 3. Une adresse par langue (C2)

| Langue | Adresse | Exemple |
|---|---|---|
| Français (par défaut, sans préfixe) | `/…` | `/products`, `/sectors/commerce`, `/blog/<article>-fr` |
| Anglais | `/en/…` | `/en/products`, `/en/sectors/commerce`, `/en/blog/<article>` |
| Espagnol | `/es/…` | `/es/products`, `/es/sectors/commerce`, `/es/blog/<article>-es` |

**Règles** (code : `frontend/proxy.ts`, `lib/site/langRouting.ts`, `lib/site/paths.ts`, `lib/site/knownPaths.ts`, `next.config.js` pour les réécritures) :

1. **L'adresse décide de la langue** de la page (`<html lang>`, textes, titre, canonical, Open Graph, données structurées). Le cookie « lang » et la langue du
   navigateur n'y changent rien sur une adresse `/en/…` ou `/es/…`.
2. `/fr/…` redirige définitivement (308) vers l'adresse sans préfixe : une seule adresse pour le français.
3. Une adresse **sans préfixe** est en français. **Depuis la v17, seule la racine `/`** est redirigée d'après la personne : si elle a déjà choisi une autre langue
   (cookie « lang ») ou si son navigateur la demande (`Accept-Language`), redirection **temporaire** (307) vers `/en` ou `/es`. Un français ou une langue non gérée n'est
   pas redirigé. Les **pages profondes** (`/products`, `/sectors/…`, `/markets/…`, `/blog/…`, `/about`…) ne sont **plus** redirigées d'après le navigateur ou le cookie :
   une personne qui arrive depuis un résultat de recherche a déjà choisi sa langue (Google lui propose l'adresse de sa langue grâce à hreflang), et beaucoup de navigateurs
   du Maghreb sont en anglais alors que la recherche se fait en français. Ces pages ne portent plus d'en-tête `Vary` (ni Accept-Language, ni Cookie, ni User-Agent).
4. **Les robots ne sont jamais redirigés** (moteurs de recherche, aperçus de liens des réseaux sociaux et messageries, outils d'audit : liste dans
   `langRouting.ts`) : ils voient toujours le français à l'adresse sans préfixe, et chaque langue à son adresse. Seules les requêtes GET et HEAD sont redirigées.
5. **Articles** : un article n'existe que dans sa langue ; sa langue se lit dans son adresse (suffixe `-fr` → français, `-es` → espagnol, sinon anglais). Sur le
   catalogue actuel (v18) : 88 articles = 18 publiés en anglais seulement + 21 sujets publiés dans les trois langues (21 × 3 = 63) + 7 publiés en français seulement (§18) ; la v18 a traduit en français et en espagnol les neuf articles cités par les pages de marché (18 fichiers). Un article demandé à une adresse qui ne
   porte pas sa langue (ancienne adresse `/blog/<article-anglais>`, par exemple) reçoit une **redirection 308** vers sa vraie adresse (`/en/blog/<article-anglais>`).
6. **Adresse inconnue** : `/sectors/<inconnu>`, `/blog/<inconnu>` (avec ou sans `/en`, `/es`) renvoient un **vrai statut 404**, page 404 dans la langue de l'adresse. Une
   adresse inconnue qui n'est pas une page du site (aucune langue dans l'adresse) s'affiche dans la langue mémorisée du visiteur (cookie), sinon en français, comme
   les écrans de l'application.
7. **hreflang** : chaque page publique déclare ses versions (`fr`, `en`, `es`) et `x-default`, y compris dans le plan du site. **Depuis la v16, `x-default` est la version anglaise
   (en v15 : le français ; §16)**. Un article qui n'existe qu'en anglais déclare seulement sa propre adresse ; un article publié en français seulement déclare `fr` et `x-default`, tous deux sur son adresse.
8. **Sélecteurs de langue** (en-tête et pied de page) : de vrais liens vers **la même page** dans l'autre langue (clic du milieu et « ouvrir dans un nouvel onglet »
   fonctionnent), navigation complète du navigateur (le serveur rend l'en-tête, le pied de page et `<html lang>` dans la langue choisie) ; le choix est mémorisé
   (cookie « lang » + `localStorage`) pour les visites suivantes sur les adresses sans préfixe.
9. Les pages sans version par langue (inscription, connexion…) gardent leur adresse unique ; leur langue vient du cookie, puis du navigateur, comme avant.

**Pourquoi le 404 et le 308 sont faits dans `proxy.ts` et non dans les pages.** L'écran de chargement du site (`app/loading.tsx`) fait partir la réponse
HTTP **« 200 » avant** que la page ne s'exécute : un `notFound()` ou un `permanentRedirect()` lancé dans une page arrive trop tard (statut 200 déjà envoyé,
« soft 404 », redirection par balise `meta refresh` côté navigateur). C'est le seul endroit où la décision précède le rendu ; la page garde ses `notFound()` en
filet de sécurité. **Depuis la v16, `app/loading.tsx` n'existe plus à la racine (§17)** ; la décision reste dans `proxy.ts`, qui ne dépend pas d'un écran de chargement et que les tests couvrent (statuts 404 et 308). Vérifié sur le site de test : 9 adresses inconnues → 404, y compris pour un robot ; les pages qui existent → 200.

**Articles publiés en anglais seulement.** Les listes du blog, la page Produits et les fiches secteur en français ou en espagnol peuvent renvoyer vers un article
anglais (`/en/blog/<article>`) : le lien porte `hreflang="en"`. C'est la seule exception voulue à « une page ne renvoie qu'à sa propre langue » ; la supprimer
demande de traduire les 18 articles encore publiés en anglais seulement (27 avant la v18 ; décision éditoriale, §12).

## 4. Titres, descriptions, Open Graph

- **Règles** : titre ≤ **60** caractères, description ≤ **160**, un seul `<h1>` par page, `canonical` absolu sur l'hôte officiel, `og:locale` par langue (`fr_FR`,
  `en_US`, `es_ES`), `og:url` = canonical, carte Twitter `summary_large_image`.
- **Règle centrale** : `buildPageMetadata` (`lib/site/seo.ts`) applique `fitMetaTitle` (retire d'abord le suffixe « – Inovexa » / « | Inovexa ERP », puis une parenthèse
  finale, puis le texte après le dernier « : » ou « – » s'il reste au moins 15 caractères, sinon coupe à une limite de mot avec « … ») et `fitMetaDescription`.
  Mesuré sur le contenu : 10 des 63 titres d'articles dépassaient 60 caractères (jusqu'à 70) et 1 description dépassait 160 : tous sont ramenés sous la limite
  **sans point de suspension** ; le contenu des articles n'est pas modifié.
- **Images de partage** : une par langue (`public/images/og/inovexa-erp-<fr|en|es>.png`, 1200 × 630), générées par `scripts/generate-seo-images.mjs`.
- **D'où viennent les textes** : accueil `components/home/homeSeo.ts` ; pages éditoriales `lib/site/pageSeo.ts` et `content/site/pages/*.json` ; secteurs
  `lib/site/sectorPages.ts` ; articles `content/site/posts/`.

## 5. Données structurées (JSON-LD)

Rendues côté serveur par `components/site/JsonLd.tsx`, construites dans `lib/site/seo.ts`, et **cohérentes avec ce que la page affiche** (exigence de Google).

| Page | Types |
|---|---|
| Toutes | `Organization` (nom, logo, adresse à Tunis, profils sociaux, contact), `WebSite`, `WebPage` (ou `AboutPage`, `ContactPage`, `CollectionPage`, `Blog` selon la page) |
| Accueil | `SoftwareApplication` (liste des modules, gratuit), `VideoObject` (vidéo de démonstration : miniature, durée 1 min mesurée sur le fichier) |
| Page « Secteurs », fiche secteur, article | `BreadcrumbList` (le même fil que le fil d'Ariane visible) |
| Fiche secteur | `SoftwareApplication` de l'édition + `FAQPage` (les questions affichées) |
| Liste du blog, page « Secteurs » | `ItemList` |
| Article | `BlogPosting` (titre, description, date de publication, image, section) |

**Ce que le balisage ne prétend pas** : aucune note, aucun avis, aucun nombre de clients, aucun auteur inventé. Les articles sont **signés par l'organisation** (Inovexa ERP),
pas par une personne : le site ne publie le nom d'aucun auteur. L'offre de `SoftwareApplication` est à `0` (produit gratuit) avec la devise `USD` du balisage
d'origine, sans effet sur un prix de 0 (décision 5, §12).

## 6. Pages de secteur, maillage, questions fréquentes (H5, H6, M9, M10)

- **`/sectors`** (liste des 19 éditions) et **`/sectors/<code>`** pour chaque édition (Commerce, Gros et distribution, Vente en ligne, Restauration, Santé, BTP, Textile…),
  dans les trois langues : 19 × 3 = 57 pages + 3 listes. Remplacent l'ancre `/products#sector-<code>` (qui reste en place sur la page Produits : rien n'est retiré).
- **Le contenu vient du catalogue réel** de l'ERP (`lib/catalog.ts`, `lib/editions.ts`, contrôlés contre le serveur par des tests) : nom, accroche, description, modules
  métier, modules de gestion inclus. Les phrases autour (titres, questions fréquentes) ne reprennent que ce que le site affirme déjà (ERP gratuit, 100 % en ligne, sans carte
  bancaire, modules ouverts à l'inscription et modifiables). **Aucun chiffre, client ni témoignage inventé.**
- **Maillage** : les tuiles et la couronne d'icônes de l'accueil, la page Produits, le pied de page et le plan du site mènent aux pages de secteur ; chaque page de secteur
  renvoie vers d'autres secteurs ; chaque article renvoie vers des articles liés.
- **Changement visible** : sur l'accueil, la tuile ou l'icône d'un secteur ouvre désormais `/sectors/<code>` (avant : l'ancre `/products#sector-<code>`). Les tests e2e
  correspondants (`inscription-edition.spec.ts`) ont été mis à jour.

## 7. Performance du premier écran (H1, M5, M6)

- **Image de fond de l'accueil** : AVIF et WebP en 4 largeurs (640, 960, 1 280, 1 672 px), servies par `<picture>` avec dimensions réservées, au lieu du PNG de 1,2 Mo
  (`public/images/3.png`, conservé). Sur ordinateur, l'AVIF de 1 672 px pèse 22 Ko ; sur téléphone, celui de 640 px 6,4 Ko. Fichiers : `public/images/hero/hero-<largeur>-<empreinte>.<avif|webp>` ;
  la liste est générée dans `lib/site/heroImages.ts`.
  **Pour changer l'image** : remplacer `public/images/3.png`, puis depuis `frontend/` : `node scripts/generate-seo-images.mjs` (demande `sharp`, installé avec Next.js, et la police Poppins installée sur la machine : elle sert au texte des images de partage) ; les nouveaux fichiers portent une nouvelle empreinte dans leur nom (donc un nouveau cache) ; supprimer les anciens à la main une fois le site déployé.
- **Écran de chargement** (`components/home/HomePage.tsx`) : il disparaît quand l'image est arrivée, **au plus tard 2,5 s** après le début (`BG_MAX_WAIT_MS`), et au bout de
  **4 s même si JavaScript ne démarre pas** (`BG_NO_SCRIPT_MS`, par CSS). L'écran de chargement ne peut donc plus rester affiché : ni par un réseau lent, ni par un script qui ne démarre pas.
- **En-têtes de cache** (`next.config.js`) : image de fond à empreinte `public, max-age=31536000, immutable` ; vidéos `public, max-age=604800, stale-while-revalidate=86400` ;
  images de partage, icônes et logo `public, max-age=86400, stale-while-revalidate=604800` ; `X-Robots-Tag: noindex, nofollow` sur les écrans privés (§8).
- **Mesures (Lighthouse 13, profil téléphone, build de production local)** : accueil français **69 → 93** (plus grand élément affiché : 8,7 s → 1,7 s ; octets transférés : 1 666 Ko →
  527 Ko) ; accueil anglais 93 ; fiche secteur 98 ; SEO 100, accessibilité 100, bonnes pratiques 96 sur les pages mesurées. Les pages dont le plus grand élément est un texte
  (articles, Produits) oscillent de 1,1 s à 4,3 s d'un passage à l'autre sur la machine d'essai : c'est du bruit de mesure, pas une régression. **Ces chiffres sont ceux d'un
  poste de test, pas de la production** : les données réelles des visiteurs (CrUX) ne se lisent dans Search Console qu'après plusieurs semaines de trafic.

## 8. Écrans privés et `robots.txt` (M3)

- `robots.txt` (`app/robots.ts`) : tout est ouvert sauf `/api/`, `/dashboard/`, `/admin/`, `/transporteur/` ; il désigne `https://www.inovexa-erp.com/sitemap.xml`. La ligne `Host:` (Yandex
  seulement, ignorée par Google et Bing) est supprimée.
- **Les écrans de connexion, de mot de passe oublié, de vérification d'e-mail, de réinitialisation, de configuration (`/setup`) et « Mon compte » ne sont pas interdits dans
  `robots.txt`** : un moteur ne peut lire la balise `noindex` d'une page que s'il a le droit de l'explorer ; une page interdite peut quand même être indexée, sans contenu, si un lien y mène.
  Ils portent donc `noindex` : en-tête `X-Robots-Tag: noindex, nofollow` (`next.config.js`, liste `NOINDEX_SOURCES` : `/auth/login`, `/auth/forgot-password`, `/auth/verify-email`,
  `/reset-password`, `/setup`, `/account/*`, `/dashboard/*`, `/admin/*`, `/transporteur/*`) **et**, pour ces six écrans d'accès, de configuration et de compte, la balise `meta robots` (`lib/site/privateMetadata.ts`, un
  `layout.tsx` par écran). Le tableau de bord, l'administration et l'espace transporteur sont en plus interdits dans `robots.txt` (ils sont derrière une connexion).
- `/auth/register` (inscription) reste **indexable** : une adresse unique, qui annonce l'édition choisie.

## 9. Plan du site (`/sitemap.xml`)

**191 adresses** (173 en v16 et v17, 145 en v15), toutes sur l'hôte officiel, sans doublon : 9 pages × 3 langues (27 : les 8 pages d'origine + « Pays et régions ») + 19 secteurs × 3 langues (57) + 6 régions × 3 langues (18)
+ 88 articles (une adresse par article, dans sa langue) + l'inscription (1).
Chaque entrée porte ses versions dans les autres langues (`hreflang`, réciproques : une version qui en cite une autre est citée en retour) ; les 18 articles anglais seulement et les 7 articles français seulement
n'ont pas d'alternative (leur propre langue et `x-default`). Trois entrées de vidéo (accueil dans chaque langue).

`lastmod` n'est donné que lorsqu'il est **vrai** : date de publication d'un article (ou sa date de mise à jour, champ `modified`, §19), ou date de la dernière modification réelle du contenu d'une page, lue dans
`lib/site/pageDates.ts` (`/`, `/products`, `/sectors`, `/blog` : 24/12/2026 ; les fiches secteur héritent de la date de « /sectors »). **Quand le contenu d'une page change vraiment, mettre
cette date à jour** ; une page absente de la liste n'a pas de `lastmod` (mieux vaut pas de date qu'une fausse : Google ignore un `lastmod` qui se révèle faux).

## 10. Page 404, manifeste, icônes (M8, L1 à L8)

- **Page 404** (`app/not-found.tsx`, `components/site/NotFoundContent.tsx`) : dans la langue de l'adresse, avec l'en-tête et le pied de page du site, des liens pour repartir
  (accueil, blog, contact), `noindex` ; statut réel 404. Les anciens styles « en ligne » de cette page sont retirés (le cliquet de qualité ne fait que baisser).
- **Manifeste** (`/manifest.webmanifest`, `app/manifest.ts`) et **icônes** (`public/images/icons/` : 192, 512, maskable 512, `apple-touch-icon`), logo allégé `logo-92.png` pour l'en-tête.
- **Fil d'Ariane** visible (`components/site/Breadcrumbs.tsx`) sur la page « Secteurs », les fiches secteur et les articles (le même que le `BreadcrumbList` ; les pages de premier niveau n'en ont pas).
- **Lien de la politique de confidentialité** du formulaire de contact : il suit la langue de la page (`/privacy`, `/en/privacy`, `/es/privacy`) ; avant, il menait toujours à la version française.
- **Images jamais utilisées** (aucune référence dans le dépôt, **non supprimées**) : `public/images/45.png` (1,14 Mo), `public/images/2.png` (234 Ko), `public/images/ai-chat-icon.png` (95 Ko).
  Elles n'alourdissent aucune page ; après avoir vérifié qu'aucun lien externe ne les utilise, on peut les retirer avec `git rm`.

## 11. Vérifier

**Avant de déployer** (poste de développement, depuis `frontend/`) :

```powershell
npx vitest run tests/site-paths.test.ts tests/site-routing.test.ts tests/site-seo.test.ts tests/site-sectors.test.ts tests/site-markets.test.ts tests/site-legacy-urls.test.ts tests/site-claims.test.ts tests/site-clusters.test.ts tests/site-sector-stories.test.ts
npm run build
```

**Parcours navigateur** (le site seul suffit, pas besoin de l'API) : `npx playwright test e2e/seo-langues-urls.spec.ts e2e/seo-marches-redirections.spec.ts --project=parcours` avec `E2E_BASE_URL` pointé sur un site lancé (`npx next start`).

**Après la mise en ligne** (production) :

```powershell
curl.exe -sI https://inovexa-erp.com/products
curl.exe -sI https://www.inovexa-erp.com/products
curl.exe -sI -H "Accept-Language: en" https://www.inovexa-erp.com/
curl.exe -sI -H "Accept-Language: en" https://www.inovexa-erp.com/products
curl.exe -sI https://www.inovexa-erp.com/favicon.ico
curl.exe -sI https://www.inovexa-erp.com/en/products
curl.exe -s -o NUL -w "%{http_code}" https://www.inovexa-erp.com/sectors/inconnu
curl.exe -s https://www.inovexa-erp.com/robots.txt
curl.exe -s https://www.inovexa-erp.com/sitemap.xml
```

Attendu : le premier répond `301` vers l'adresse en `www` ; le deuxième `200` ; le troisième `307` vers `/en` (c'est un navigateur anglophone : un robot, lui, reçoit `200` en français) ; le quatrième `200` ;
le cinquième `404` ; `robots.txt` cite `https://www.inovexa-erp.com/sitemap.xml` ; le plan du site compte 191 `<loc>` (173 avant la v18). **v16** : `curl.exe -sI https://www.inovexa-erp.com/products.html` → `301` vers `/en/products` ; `curl.exe -sI https://inovexa-erp.com/blog-top-erp-tunisia-fr.html` → `301` **directement** vers
`https://www.inovexa-erp.com/blog/top-erp-tunisia-fr` (une seule étape) ; `curl.exe -s https://www.inovexa-erp.com/googleac117bf8beba79a1.html` → `200` et `google-site-verification: googleac117bf8beba79a1.html` ;
`curl.exe -s -o NUL -w "%{http_code}" https://www.inovexa-erp.com/markets/xyz` → `404`.
Puis : [test des résultats enrichis](https://search.google.com/test/rich-results) sur l'accueil, une fiche secteur et un article ; [validateur schema.org](https://validator.schema.org).

**À faire par vous dans Google Search Console et Bing Webmaster Tools** (je n'y ai pas accès) : ajouter la propriété `https://www.inovexa-erp.com` (ou le domaine), **envoyer `sitemap.xml`**,
demander l'indexation de l'accueil, de `/sectors` et de quelques fiches secteur, puis suivre le rapport « Pages » (les anciennes adresses sans `www` doivent passer en « Page avec redirection »)
et le rapport « Expérience » (Core Web Vitals) après quelques semaines.

## 12. Décisions à valider et limites

1. **Le HTML n'est pas mis en cache (H2) : non corrigé, volontairement.** Chaque page reçoit un `nonce` de sécurité (politique de contenu `strict-dynamic`, `proxy.ts`), donc chaque réponse est
   différente et rendue à la demande : `Cache-Control: private, no-cache, no-store`. Cela n'empêche ni l'indexation ni les bons scores mesurés au §7, mais un site qui servirait du HTML statique en
   cache serait plus rapide au premier octet. L'alternative est l'intégrité des sous-ressources (`experimental.sri` de Next.js, expérimentale) : à étudier séparément, car elle touche la
   sécurité. Je ne l'ai pas changée sans votre accord.
2. **Fenêtre d'invitation de l'accueil (Nero).** Un visiteur sans session voit, après l'écran de chargement, un message au centre de l'écran qui floute la page (`components/home/HomeWelcome.tsx`).
   Google déconseille les fenêtres qui masquent le contenu principal d'une page ouverte depuis ses résultats, surtout sur téléphone. Le contenu reste dans le HTML (la fenêtre s'ajoute côté
   navigateur) ; **non modifiée**, car c'est une fonction du produit : à vous de dire si elle doit être plus discrète (bandeau en bas, apparition après un défilement…).
3. **Une adresse par langue, 307 pour la langue du navigateur.** Un visiteur anglophone qui ouvre `/` arrive sur `/en` (307, jamais pour un robot). C'est le comportement conseillé, mais il
   change l'adresse affichée ; pour le supprimer il suffit de ne pas rediriger (`decideSiteLanguage`, `lib/site/langRouting.ts`) : chaque langue garde alors son adresse et son hreflang.
4. **Articles publiés en anglais seulement (18 sur 88 depuis la v18 ; 27 sur 70 avant).** Ils restent à leur adresse anglaise, liés avec `hreflang="en"` depuis les pages françaises et espagnoles. Les traduire est un travail éditorial.
5. **Devise de l'offre : `USD`.** Valeur du balisage d'origine, sans effet pour un prix de 0. À changer seulement si vous voulez une devise précise (par exemple `TND`).
6. **Ce que le code ne peut pas inventer** : un **auteur réel** (nom, fonction, photo) pour les articles, des **études de cas et témoignages de clients réels**, des **chiffres vérifiables**, de nouveaux
   articles réguliers, des liens entrants de sites réels. Ils pèsent sur la confiance perçue par les moteurs (E-E-A-T) mais ne s'écrivent pas à votre place ; le site n'affiche aucune fausse preuve.
7. **Aperçus de partage** : les trois images (1200 × 630) sont générées par script ; si vous changez la marque, relancer `node scripts/generate-seo-images.mjs`, puis vérifier l'aperçu dans
   les outils de partage (Facebook « Débogueur de partage », LinkedIn « Post Inspector ») : je ne peux pas les interroger depuis l'environnement de développement.
8. **(Réglée en v16, §17 : l'écran de chargement racine est retiré. Texte d'origine conservé ci-dessous.) Le contenu des pages arrive en flux, dans un bloc `hidden` que Next affiche par script.** L'écran de chargement de route (`app/loading.tsx`, antérieur à la v15, **inchangé**) enveloppe chaque
   page dans une zone d'attente. Quand le rendu prend un peu de temps (relevé sur le site de test : accueil, produits, secteurs, contact, blog, articles, écrans de connexion et d'inscription), le HTML
   brut contient d'abord la coquille, puis le contenu dans un `<div hidden id="S:0">` que le petit script de Next (`$RC`) affiche à la fin du flux (accueil : le bloc commence à l'octet 8 000, le script
   est à l'octet 91 000) ; la page « À propos », rendue plus vite, arrive en clair. **Les balises de l'en-tête (titre, description, canonical, hreflang, Open Graph) sont dans `<head>` pour tous les
   clients** (relevé avec trois identités : navigateur, Googlebot, curl, sur quatre pages). Google et Bing exécutent JavaScript pour indexer, d'après leur documentation, et voient donc la page complète ;
   un robot qui n'exécute pas JavaScript **et** qui ignore les éléments `hidden` ne lirait que l'en-tête et la coquille : je ne peux pas le mesurer d'ici. **Non modifié**, parce que l'écran de
   chargement est partagé par tout l'ERP. L'alternative est de retirer `app/loading.tsx` de la racine pour le placer dans chaque dossier privé (`dashboard/` en a déjà un) : à décider séparément.
   À vérifier après la mise en ligne avec l'outil d'inspection d'URL de Google (« page testée » → HTML).
   Conséquence pour les tests : un test qui mesure la page doit attendre que le contenu soit **affiché** (et pas seulement présent dans le document) ; voir `accueil-cartes-video.spec.ts` au §13.

## 13. Tests

| Fichier | Contenu |
|---|---|
| `frontend/tests/site-paths.test.ts` | adresses par langue, préfixes, langue des 88 articles (règle du suffixe vérifiée sur tout le catalogue), changement de langue d'une page |
| `frontend/tests/site-routing.test.ts` | décision de langue (adresse, cookie, navigateur, robots, méthodes), adresses inconnues (404), redirection des anciennes adresses d'articles (63 articles) |
| `frontend/tests/site-seo.test.ts` | longueurs des titres et descriptions (toutes pages, 88 articles), métadonnées et hreflang, JSON-LD, hôte, plan du site, `robots.txt`, fichiers publics (dimensions des images) |
| `frontend/tests/site-sectors.test.ts` | pages de secteur : catalogue réel, titres ≤ 60, descriptions ≤ 160, FAQ, trois langues |
| `frontend/e2e/seo-langues-urls.spec.ts` | 22 parcours navigateur sur le site réel : balises et hreflang de chaque page dans chaque langue, aucun lien vers une autre langue (sauf articles anglais), redirections 307 / 308, vrais 404, sélecteurs de langue, `noindex`, `robots.txt`, plan du site (191 adresses, réciprocité), JSON-LD, image de fond AVIF/WebP, en-têtes de cache, manifeste |
| `frontend/tests/site-markets.test.ts` · `site-sector-stories.test.ts` · `site-legacy-urls.test.ts` · `site-claims.test.ts` · `site-clusters.test.ts` (v16) | pages « pays et régions » (14 tests) ; contenu propre de chacune des 19 éditions ; anciennes adresses « .html » (301, fichier de vérification intact) ; aucune affirmation inventée sur Inovexa, dates de mise à jour cohérentes ; thèmes du blog, « Pour aller plus loin », listes du blog par langue |
| `frontend/e2e/seo-marches-redirections.spec.ts` (v16) | 12 parcours navigateur : 6 régions × 3 langues (`<html lang>`, canonical, hreflang), 404 d'une région inconnue, 301 des anciennes adresses « .html » et fichier de vérification servi tel quel, articles français (hreflang `fr` + `x-default`, « Pour aller plus loin », 308 d'une autre langue, absents des listes anglaise et espagnole), plan du site |
| `frontend/e2e/inscription-edition.spec.ts`, `frontend/e2e/modules/mobile-pages.spec.ts` | mis à jour : les tuiles de l'accueil mènent aux pages de secteur ; l'audit téléphone couvre `/sectors`, une fiche secteur et la page 404 |
| `frontend/e2e/accueil-cartes-video.spec.ts` | (test de la v14) corrigé : il attend maintenant que les quatre cartes soient **affichées** avant de les mesurer (décision 8). Avant : « largeur 0 » dans 3 essais sur 75 (langues `en` et `es`, machine au repos) ; après : 0 échec sur 75 essais, mêmes conditions |

## 14. Fichiers principaux

`frontend/proxy.ts` · `frontend/next.config.js` · `frontend/lib/site/` (`siteHost.js`, `siteUrl.ts`, `paths.ts`, `langRouting.ts`, `knownPaths.ts`, `requestLanguage` via `lib/requestLanguage.ts`, `rememberLanguage.ts`,
`seo.ts`, `pageSeo.ts`, `pageDates.ts`, `sectorPages.ts`, `demoVideo.ts`, `heroImages.ts`, `privateMetadata.ts`) · `frontend/app/` (`robots.ts`, `sitemap.ts`, `manifest.ts`, `not-found.tsx`, `page.tsx`,
`(site)/sectors/`, `(site)/blog/`) · `frontend/components/site/` (`JsonLd`, `Breadcrumbs`, `LanguageLinks`, `NotFoundContent`, `useLocalizedHref`, `SiteHeader`, `SiteFooter`, `ContactForm`) ·
`frontend/scripts/generate-seo-images.mjs` · `frontend/public/images/{og,icons,hero,video}/`.
**v16** : `frontend/lib/site/` (`legacyUrls.js`, `markets.ts`, `marketCodes.ts`, `sectorStories.ts`, `clusters.ts`) · `frontend/content/site/` (`markets/`, `sectors/`, `posts/*-fr.json` des sept nouveaux articles, `pages/products.*.json`) ·
`frontend/app/(site)/markets/` · `frontend/components/site/PostNextSteps.tsx` · `frontend/components/ui/RouteLoading.tsx` + les `loading.tsx` des dossiers `auth`, `account`, `admin`, `setup`, `reset-password`, `transporteur` ·
`docs/SEO-MARCHES.md` · `docs/SEO-AFFIRMATIONS-A-VALIDER.md`.

## 15. v16 : le plan de la Search Console, point par point

| Point du plan | Ce qui a été fait | Où |
|---|---|---|
| **1.** Pages qui ont des impressions (`best-open-source-erp`, accueil, Produits, `top-erp-tunisia`, `best-erp-software`) | titres et descriptions réécrits (≤ 60 / ≤ 160, vérifié) ; contenu de `best-open-source-erp`, `top-erp-tunisia` (trois langues) et `best-erp-software` relu contre le code (`SEO-AFFIRMATIONS-A-VALIDER.md`) — **jamais « Inovexa est open source »** ; page Produits réécrite (1 370 à 1 500 mots selon la langue, aucun prix) et allégée (§17) ; date « Mis à jour le… » visible, dans les données structurées et dans `lastmod` | `components/home/homeSeo.ts`, `lib/site/pageSeo.ts`, `content/site/pages/products.<langue>.json`, `content/site/posts/` |
| **2.** 19 pages de secteur au contenu propre | 19 fiches × 3 langues : **2 paragraphes d'introduction, 3 scénarios (ce qu'on fait avec les modules du métier), 3 questions fréquentes, 1 à 2 articles liés** (la fiche « Hôtellerie » n'a pas d'article lié), tous propres au secteur (environ 5 600 mots en français, 4 900 en anglais, 5 400 en espagnol) ; aucun chiffre, aucun client ; vérifiés contre le catalogue | `content/site/sectors/<code>.json`, `lib/site/sectorStories.ts`, `app/(site)/sectors/[sector]/page.tsx`, `tests/site-sector-stories.test.ts` |
| **3.** Mots-clés par intention | six pages « pays et régions » (Tunisie, Afrique du Nord, Golfe, Moyen-Orient, Europe, Amérique du Sud) + sept articles en français (prix, choix, El Fatoora, stock, rupture, achats, cloud) ; tableau « intention → page » | `docs/SEO-MARCHES.md` §5, §18 |
| **4.** Titres et descriptions | règle centrale de la v15 conservée ; textes réécrits pour l'accueil, Produits, secteurs, régions ; 4 titres et 3 descriptions d'articles corrigés | `tests/site-seo.test.ts` |
| **5.** Blog : thèmes, appels à l'action, liens internes | 9 thèmes ; bloc « Pour aller plus loin » (deux régions et deux secteurs) à la fin des 88 articles ; 19 appels à l'action corrigés (32 restent à valider, §20) | §18 |
| **6.** Vitesse et mobile | écran de chargement racine retiré ; Lighthouse mobile : Produits **94 à 98**, le plus grand élément s'affiche à **1,2 s** | §17 |
| **7.** Confiance et liens entrants | **rien d'inventé** : ni avis, ni auteur, ni chiffre de clients, ni partenaire ; les affirmations que le code ne prouve pas sont retirées ou listées pour validation ; le travail d'autorité reste à faire de votre côté | §20, `SEO-AFFIRMATIONS-A-VALIDER.md` |
| **8.** Indexation : `www` / apex, anciennes adresses, canonical, plan du site, `noindex` | `www` et `noindex` : v15 (§2, §8) ; **anciennes adresses « .html » : 301** ; `x-default` en anglais ; plan du site à 191 adresses (173 avant la v18) ; fichier de vérification Search Console préservé | §16, §9 |

## 16. Anciennes adresses « .html » et `x-default`

**Le problème.** L'ancien site (statique ; son export du 25 novembre 2026 est dans `docs/contenu-site/`) avait des adresses `…/products.html`, `…/about.html`, `…/blog-<article>.html`. Google les connaît
(c'est d'elles que viennent les impressions de la Search Console) ; le nouveau site les laissait en **404** : le classement acquis se perdait.

**La correction** (`frontend/lib/site/legacyUrls.js`, lu par `next.config.js` et par les tests ; règles placées **avant** toute autre redirection) : chaque ancienne adresse connue répond **301, en une seule étape**,
vers la page qui la remplace.

| Ancienne adresse | Redirigée vers |
|---|---|
| `/index.html` | `/` (l'accueil en français) |
| `/pricing.html` | `/en` (l'accueil anglais : l'ERP est gratuit, il n'y a plus de page des tarifs) |
| `/products.html` | `/en/products` |
| `/about.html`, `/contact.html`, `/blog.html`, `/privacy.html`, `/terms.html` | `/en/about`, `/en/contact`, `/en/blog`, `/en/privacy`, `/en/terms` (les pages d'origine étaient en anglais) |
| `/blog-<article>.html` (63 articles de l'ancien site) | l'article **dans sa langue** : `/en/blog/<article>`, ou `/blog/<article>-fr`, `/es/blog/<article>-es` (même règle que §3) |

- **Votre commit `03b0e9d`** (« Redirections des anciennes pages .html », 14 lignes dans `next.config.js`, publié le 24 décembre 2026 après le plan) faisait déjà l'essentiel. La v16 le **remplace** : le `next.config.js`
  du ZIP n'a plus ces 14 lignes, il lit la table de `legacyUrls.js`. **Mêmes cibles pour les pages connues**, `/index.html` → `/` et `/pricing.html` → `/en` compris (vos choix sont conservés) ; en plus : (a) seules les adresses connues
  sont redirigées (avec la règle générale `/blog-:slug.html`, `/blog-n-importe-quoi.html` recevait un 301 vers une page 404 ; maintenant : 404 directement), (b) une seule étape depuis `inovexa-erp.com`, (c) une table testée (Vitest, Playwright).
- Sur `inovexa-erp.com` (sans `www`), la redirection mène **directement** à `www.inovexa-erp.com` : une étape au lieu de deux.
- **Le fichier de vérification de la Search Console** (`public/googleac117bf8beba79a1.html`) **n'est jamais redirigé** : seules les adresses connues sont touchées. Une autre adresse `.html` répond 404.
- Les articles publiés après l'export (champ `"legacy": false` dans `content/site/posts/index.json` : les sept articles en français) n'ont jamais eu d'adresse « .html » : aucune redirection n'est inventée pour eux.
- Les liens internes du site ne passent plus par ces redirections (ils pointent vers les pages actuelles).

**`x-default`.** Les pages déclarent `hreflang="x-default"` vers la **version anglaise** quand elle existe (sinon la française, sinon l'espagnole) : c'est la langue de repli pour un visiteur dont la langue n'est ni le
français, ni l'anglais, ni l'espagnol (Golfe, Moyen-Orient, Europe du Nord, Amérique du Sud lusophone…). En v15 c'était le français ; le changement est dans `hreflangMap` (`lib/site/seo.ts`) et dans le plan du site ; les tests sont mis à jour.

## 17. Premier écran : l'écran de chargement racine est retiré

**Constat (v15, décision 8).** `app/loading.tsx`, à la racine, enveloppait chaque page dans une zone d'attente : le contenu des pages publiques arrivait dans un bloc `<div hidden id="S:0">` que Next n'affiche qu'à la fin,
par un petit script placé **après** tout le bloc. Sur téléphone, le plus grand élément de la page « Produits » s'affichait tard (4,2 s d'après le plan SEO), et un robot sans JavaScript ne lisait que la coquille.

**Ce qui change.** `app/loading.tsx` est **supprimé** ; le même spinner (`components/ui/RouteLoading.tsx`) est posé dans un `loading.tsx` par dossier **privé** : `auth`, `account`, `admin`, `setup`,
`reset-password`, `transporteur` (le tableau de bord avait déjà le sien). Les écrans de l'ERP gardent donc leur indicateur ; les pages publiques (accueil, produits, secteurs, régions, blog, à propos, contact, mentions
légales) n'en ont plus et sont envoyées dans l'ordre normal du document.

**Mesuré sur le build de production local** (Chrome headless, profil téléphone par défaut de Lighthouse 13, 3 passages par page) :

| Page | Performance | Plus grand élément | Poids transféré | SEO / accessibilité / bonnes pratiques |
|---|---|---|---|---|
| Produits | 94, 98, 95 | 1,2 s | 405 Ko | 100 / 100 / 96 |
| Accueil | 94, 96, 81 (un passage bruité) | 1,7 s (2,1 s sur le passage à 81) | 524 Ko | 100 / 100 / 96 |
| Région (Tunisie) | 97, 99, 98 | 1,2 à 1,3 s | 355 Ko | 100 / 100 / 96 |
| Article en français | 100, 100, 100 | 1,1 s | 357 Ko | 100 / 100 / 96 |
| Fiche secteur (Commerce) | 96, 98, 98 | 1,2 s | 360 Ko | 100 / 100 / 96 |

Dans le HTML brut des neuf pages publiques contrôlées (accueil, produits en français et en anglais, secteur, région, article français, article anglais, à propos, contact), **aucun bloc `hidden id="S:…"`**, un seul `<h1>`
et le titre dans l'en-tête. **Ces chiffres sont ceux d'un poste de test, pas de la production** : les données réelles se lisent dans Search Console (« Expérience ») après quelques semaines de trafic.

**Compromis à connaître.** Sans écran de chargement sur les pages publiques, un clic sur un lien interne ne montre pas de spinner pendant que la page suivante est préparée par le serveur : le navigateur garde la page
actuelle jusqu'à l'arrivée de la suivante. Les pages sont rapides (§ ci-dessus), mais sur une connexion lente il peut y avoir un instant sans retour visuel ; un indicateur de navigation discret est possible si cela vous gêne (à décider).
Le site de l'ERP (connexion, tableau de bord…) n'est pas concerné.

## 18. Maillage du blog par thèmes et sept articles en français

- **Neuf thèmes** (`lib/site/clusters.ts`) : Tunisie, Europe, choisir un ERP, stock et achats, fabrication, IA, cloud, croissance, finance et RH. Chacun des 46 sujets du blog en a un (`POST_CLUSTER` ; un sujet nouveau
  sans thème tombe sur « choisir un ERP », et le test `site-clusters.test.ts` échoue tant qu'on ne l'a pas classé). Un thème désigne au plus **deux régions** et **deux secteurs**.
- **« Pour aller plus loin »** (`components/site/PostNextSteps.tsx`) : à la fin de chacun des 88 articles, après les articles liés, quatre cartes (deux pays ou régions, deux secteurs) dans la **langue de l'article**, et un bouton vers « Produits ».
- **Sept articles en français**, écrits à partir de ce que le code prouve (achats, stock, El Fatoora, cloud) et de conseils généraux ; chacun a des **limites dites sans détour** et des liens vers la page région ou les fiches secteur ; l'exemple chiffré de
  l'article sur les ruptures est présenté comme un exemple inventé :

  | Adresse | Titre (balise `<title>`) | Mots |
  |---|---|---|
  | `/blog/prix-erp-tunisie-fr` | Prix ERP Tunisie 2026 : coûts, pièges et ERP gratuit | ≈ 940 |
  | `/blog/comment-choisir-un-erp-pme-tunisie-fr` | Choisir un ERP en Tunisie : 9 critères pour une PME | ≈ 910 |
  | `/blog/el-fatoora-facture-electronique-erp-fr` | El Fatoora : facture électronique et ERP en Tunisie | ≈ 870 |
  | `/blog/logiciel-gestion-de-stock-fr` | Logiciel de gestion de stock : 10 fonctions à exiger | ≈ 810 |
  | `/blog/eviter-rupture-surstock-pme-fr` | Rupture de stock et surstock : 6 règles pour une PME | ≈ 720 |
  | `/blog/gestion-achats-fournisseurs-fr` | Gestion des achats et fournisseurs : le cycle complet | ≈ 690 |
  | `/blog/erp-cloud-ou-sur-site-fr` | ERP cloud ou sur site : lequel choisir pour une PME ? | ≈ 690 |

- **Un article écrit dans une seule langue n'est listé que dans cette langue** : les sept articles français sont dans la liste du blog en français, pas dans les listes anglaise et espagnole (`listPosts`, `lib/site/content.ts` ;
  avant, une liste affichait aussi les articles d'une autre langue avec un badge). Les articles anglais restent proposés dans les listes française et espagnole (« Plus d'articles (en anglais) »).
- Un article demandé à une adresse qui n'est pas la sienne (`/en/blog/prix-erp-tunisie-fr`) reçoit un **308** vers sa vraie adresse (§3, règle 5).

## 19. Dates de mise à jour (`modified`)

Un article peut porter une date de **mise à jour** (champ `modified`, ISO) dans son fichier **et** dans `content/site/posts/index.json` (le test vérifie qu'elles sont égales, valides et jamais antérieures à la date de publication).
Elle s'affiche (« Mis à jour le… »), devient `dateModified` du `BlogPosting` et le `lastmod` du plan du site. Les **63 articles d'origine** ont été relus et corrigés le 24 décembre 2026 (au moins un passage chacun, `SEO-AFFIRMATIONS-A-VALIDER.md` §2) :
ils portent cette date. Les sept articles français ont été écrits ce jour-là : pas de mise à jour. **Quand on retouche réellement un article, mettre cette date à jour ; sinon ne pas y toucher** (une fausse date est ignorée, voire sanctionnée).

## 20. À faire de votre côté, et décisions à valider (v16)

**Après le déploiement :**

1. Les contrôles du §11 (`curl.exe -sI …`, notamment `inovexa-erp.com` → `www` en 301 et quelques anciennes adresses « .html »).
2. **Search Console et Bing Webmaster Tools** : renvoyer `sitemap.xml` (191 adresses depuis la v18), inspecter et **demander l'indexation** de `/products`, de `/markets`, de `/markets/tunisia`, des sept articles en français et de quelques fiches secteur ;
   suivre le rapport « Pages » (les anciennes adresses « .html » doivent passer en « Page avec redirection » puis disparaître) et « Expérience » (Core Web Vitals) après quelques semaines.
3. [PageSpeed Insights](https://pagespeed.web.dev) en mode mobile sur `/` et `/products` : comparer au tableau du §17 (mesures d'un poste de test).
4. **Autorité** (ce que le code ne peut pas faire) : page LinkedIn de l'entreprise, fiche Google Business, présence sur des annuaires de logiciels (G2, Capterra, Product Hunt), **études de cas réelles avec l'accord du client**, **auteurs réels** (nom, fonction, photo)
   pour le blog, liens de partenaires réels. Rien de tout cela n'est simulé sur le site.
5. **Valider les affirmations restantes** : `SEO-AFFIRMATIONS-A-VALIDER.md` §5 (appels de 30 minutes, accompagnement, statistiques sans source ; et ce qui a été retiré et peut revenir avec une preuve : chiffrement, vitesse, année de création, chiffres de clients).
6. **Faire relire par votre comptable** le résumé d'El Fatoora (article `el-fatoora-facture-electronique-erp-fr`, page Tunisie), tiré de sources d'éditeurs et non des textes officiels.

**Décisions :**

- **L'arabe et le portugais** : les recherches du Golfe, du Moyen-Orient et de l'Afrique du Nord se font souvent en arabe, celles du Brésil en portugais. Le produit n'a ni l'un ni l'autre (pas d'écriture de droite à gauche, pas de PDF en arabe) : c'est une **phase de produit** à décider, pas du texte à ajouter (`SEO-MARCHES.md` §5).
- **Traduire** les sept articles français et les 18 articles anglais restants (9 ont été traduits en v18) : travail éditorial ; sans traduction, ils n'ont pas d'alternative `hreflang`.
- **Indicateur de navigation** sur les pages publiques (§17, compromis) : à décider si le retour visuel manque.
- **Appels à l'action « Réserver un appel »** : 32 articles ; à confirmer ou à réécrire (`SEO-AFFIRMATIONS-A-VALIDER.md` §5, point 1).
- **`x-default` en anglais** (§16) : si votre public principal est francophone, on peut revenir au français en une ligne (`hreflangMap`).

## 21. Rapports SEO mondiaux et outil d'audit (v17)

Les 14 rapports de la v17 (audit, mots-clés, indexation, contenu, concurrents, langues, pays, hreflang, liens, Core Web Vitals, réponses IA) et leurs données sont dans [`seo-rapports/`](seo-rapports/README.md). L'audit est reproductible :

```powershell
cd frontend
npm run build
npm run start
# dans un autre terminal :
npm run seo:audit -- --base http://localhost:3000 --out ../docs/seo-rapports/data --label ma-mesure --render true
```

À rejouer après chaque changement important du site public : il signale les titres, descriptions, canonical, hreflang, liens, données structurées, contenus trop proches et pages dans la mauvaise langue (gravités critique, important, mineur, information) et ne modifie rien. Ses fonctions d'analyse sont couvertes par `frontend/tests/seo-audit-core.test.ts`.
