# Référencement (SEO) du site public (v15)

Ce document décrit comment le site public d'Inovexa ERP (accueil, produits, secteurs, blog, à propos, contact, mentions légales, inscription) est préparé pour les
moteurs de recherche, ce que la v15 a corrigé après l'audit SEO du 24 décembre 2026 (note de départ : 51/100), comment le vérifier, et ce qui reste à décider ou
à faire en dehors du code. **Tout ce qui est écrit ici a été relevé dans le code ou mesuré sur un site de test local ; rien n'a été mesuré sur la production** (le
site de production n'est pas joignable depuis l'environnement de développement) : les contrôles à faire après la mise en ligne sont au §11.

**Périmètre.** L'interface du site public change ; **aucune route de l'API, aucune migration, aucune table ni donnée n'est touchée, aucun fichier n'est supprimé.**
Les écrans de l'ERP (connexion, tableau de bord, compte, administration) ne sont pas du référencement : ils restent privés (§8).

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
3. Une adresse **sans préfixe** (`/`, `/products`…) est en français, **sauf** pour une personne qui a déjà choisi une autre langue (cookie « lang ») ou dont le
   navigateur la demande (`Accept-Language`) : redirection **temporaire** (307) vers `/en/…` ou `/es/…`. Un français ou une langue non gérée n'est pas redirigé.
4. **Les robots ne sont jamais redirigés** (moteurs de recherche, aperçus de liens des réseaux sociaux et messageries, outils d'audit : liste dans
   `langRouting.ts`) : ils voient toujours le français à l'adresse sans préfixe, et chaque langue à son adresse. Seules les requêtes GET et HEAD sont redirigées.
5. **Articles** : un article n'existe que dans sa langue ; sa langue se lit dans son adresse (suffixe `-fr` → français, `-es` → espagnol, sinon anglais). Sur le
   catalogue actuel : 63 articles = 27 publiés en anglais seulement + 12 sujets publiés dans les trois langues (12 × 3 = 36). Un article demandé à une adresse qui ne
   porte pas sa langue (ancienne adresse `/blog/<article-anglais>`, par exemple) reçoit une **redirection 308** vers sa vraie adresse (`/en/blog/<article-anglais>`).
6. **Adresse inconnue** : `/sectors/<inconnu>`, `/blog/<inconnu>` (avec ou sans `/en`, `/es`) renvoient un **vrai statut 404**, page 404 dans la langue de l'adresse. Une
   adresse inconnue qui n'est pas une page du site (aucune langue dans l'adresse) s'affiche dans la langue mémorisée du visiteur (cookie), sinon en français, comme
   les écrans de l'application.
7. **hreflang** : chaque page publique déclare ses versions (`fr`, `en`, `es`) et `x-default` = le français, y compris dans le plan du site. Un article qui n'existe
   qu'en anglais déclare seulement sa propre adresse.
8. **Sélecteurs de langue** (en-tête et pied de page) : de vrais liens vers **la même page** dans l'autre langue (clic du milieu et « ouvrir dans un nouvel onglet »
   fonctionnent), navigation complète du navigateur (le serveur rend l'en-tête, le pied de page et `<html lang>` dans la langue choisie) ; le choix est mémorisé
   (cookie « lang » + `localStorage`) pour les visites suivantes sur les adresses sans préfixe.
9. Les pages sans version par langue (inscription, connexion…) gardent leur adresse unique ; leur langue vient du cookie, puis du navigateur, comme avant.

**Pourquoi le 404 et le 308 sont faits dans `proxy.ts` et non dans les pages.** L'écran de chargement du site (`app/loading.tsx`) fait partir la réponse
HTTP **« 200 » avant** que la page ne s'exécute : un `notFound()` ou un `permanentRedirect()` lancé dans une page arrive trop tard (statut 200 déjà envoyé,
« soft 404 », redirection par balise `meta refresh` côté navigateur). C'est le seul endroit où la décision précède le rendu ; la page garde ses `notFound()` en
filet de sécurité. Vérifié sur le site de test : 9 adresses inconnues → 404, y compris pour un robot ; les pages qui existent → 200.

**Articles publiés en anglais seulement.** Les listes du blog, la page Produits et les fiches secteur en français ou en espagnol peuvent renvoyer vers un article
anglais (`/en/blog/<article>`) : le lien porte `hreflang="en"`. C'est la seule exception voulue à « une page ne renvoie qu'à sa propre langue » ; la supprimer
demande de traduire les 27 articles (décision éditoriale, §12).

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

**145 adresses**, toutes sur l'hôte officiel, sans doublon : 8 pages × 3 langues (24) + 19 secteurs × 3 langues (57) + 63 articles (une adresse par article, dans sa langue) + l'inscription (1).
Chaque entrée porte ses versions dans les autres langues (`hreflang`, réciproques : une version qui en cite une autre est citée en retour) ; les 27 articles anglais seulement
n'ont pas d'alternative. Trois entrées de vidéo (accueil dans chaque langue).

`lastmod` n'est donné que lorsqu'il est **vrai** : date de publication d'un article, ou date de la dernière modification réelle du contenu d'une page, lue dans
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
npx vitest run tests/site-paths.test.ts tests/site-routing.test.ts tests/site-seo.test.ts tests/site-sectors.test.ts
npm run build
```

**Parcours navigateur** (le site seul suffit, pas besoin de l'API) : `npx playwright test e2e/seo-langues-urls.spec.ts --project=parcours` avec `E2E_BASE_URL` pointé sur un site lancé (`npx next start`).

**Après la mise en ligne** (production) :

```powershell
curl.exe -sI https://inovexa-erp.com/products
curl.exe -sI https://www.inovexa-erp.com/products
curl.exe -sI -H "Accept-Language: en" https://www.inovexa-erp.com/
curl.exe -sI https://www.inovexa-erp.com/en/products
curl.exe -s -o NUL -w "%{http_code}" https://www.inovexa-erp.com/sectors/inconnu
curl.exe -s https://www.inovexa-erp.com/robots.txt
curl.exe -s https://www.inovexa-erp.com/sitemap.xml
```

Attendu : le premier répond `301` vers l'adresse en `www` ; le deuxième `200` ; le troisième `307` vers `/en` (c'est un navigateur anglophone : un robot, lui, reçoit `200` en français) ; le quatrième `200` ;
le cinquième `404` ; `robots.txt` cite `https://www.inovexa-erp.com/sitemap.xml` ; le plan du site compte 145 `<loc>`.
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
4. **Articles publiés en anglais seulement (27 sur 63).** Ils restent à leur adresse anglaise, liés avec `hreflang="en"` depuis les pages françaises et espagnoles. Les traduire est un travail éditorial.
5. **Devise de l'offre : `USD`.** Valeur du balisage d'origine, sans effet pour un prix de 0. À changer seulement si vous voulez une devise précise (par exemple `TND`).
6. **Ce que le code ne peut pas inventer** : un **auteur réel** (nom, fonction, photo) pour les articles, des **études de cas et témoignages de clients réels**, des **chiffres vérifiables**, de nouveaux
   articles réguliers, des liens entrants de sites réels. Ils pèsent sur la confiance perçue par les moteurs (E-E-A-T) mais ne s'écrivent pas à votre place ; le site n'affiche aucune fausse preuve.
7. **Aperçus de partage** : les trois images (1200 × 630) sont générées par script ; si vous changez la marque, relancer `node scripts/generate-seo-images.mjs`, puis vérifier l'aperçu dans
   les outils de partage (Facebook « Débogueur de partage », LinkedIn « Post Inspector ») : je ne peux pas les interroger depuis l'environnement de développement.
8. **Le contenu des pages arrive en flux, dans un bloc `hidden` que Next affiche par script.** L'écran de chargement de route (`app/loading.tsx`, antérieur à la v15, **inchangé**) enveloppe chaque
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
| `frontend/tests/site-paths.test.ts` | adresses par langue, préfixes, langue des 63 articles (règle du suffixe vérifiée sur tout le catalogue), changement de langue d'une page |
| `frontend/tests/site-routing.test.ts` | décision de langue (adresse, cookie, navigateur, robots, méthodes), adresses inconnues (404), redirection des anciennes adresses d'articles (63 articles) |
| `frontend/tests/site-seo.test.ts` | longueurs des titres et descriptions (toutes pages, 63 articles), métadonnées et hreflang, JSON-LD, hôte, plan du site, `robots.txt`, fichiers publics (dimensions des images) |
| `frontend/tests/site-sectors.test.ts` | pages de secteur : catalogue réel, titres ≤ 60, descriptions ≤ 160, FAQ, trois langues |
| `frontend/e2e/seo-langues-urls.spec.ts` | 20 parcours navigateur sur le site réel : balises et hreflang de chaque page dans chaque langue, aucun lien vers une autre langue (sauf articles anglais), redirections 307 / 308, vrais 404, sélecteurs de langue, `noindex`, `robots.txt`, plan du site (145 adresses, réciprocité), JSON-LD, image de fond AVIF/WebP, en-têtes de cache, manifeste |
| `frontend/e2e/inscription-edition.spec.ts`, `frontend/e2e/modules/mobile-pages.spec.ts` | mis à jour : les tuiles de l'accueil mènent aux pages de secteur ; l'audit téléphone couvre `/sectors`, une fiche secteur et la page 404 |
| `frontend/e2e/accueil-cartes-video.spec.ts` | (test de la v14) corrigé : il attend maintenant que les quatre cartes soient **affichées** avant de les mesurer (décision 8). Avant : « largeur 0 » dans 3 essais sur 75 (langues `en` et `es`, machine au repos) ; après : 0 échec sur 75 essais, mêmes conditions |

## 14. Fichiers principaux

`frontend/proxy.ts` · `frontend/next.config.js` · `frontend/lib/site/` (`siteHost.js`, `siteUrl.ts`, `paths.ts`, `langRouting.ts`, `knownPaths.ts`, `requestLanguage` via `lib/requestLanguage.ts`, `rememberLanguage.ts`,
`seo.ts`, `pageSeo.ts`, `pageDates.ts`, `sectorPages.ts`, `demoVideo.ts`, `heroImages.ts`, `privateMetadata.ts`) · `frontend/app/` (`robots.ts`, `sitemap.ts`, `manifest.ts`, `not-found.tsx`, `page.tsx`,
`(site)/sectors/`, `(site)/blog/`) · `frontend/components/site/` (`JsonLd`, `Breadcrumbs`, `LanguageLinks`, `NotFoundContent`, `useLocalizedHref`, `SiteHeader`, `SiteFooter`, `ContactForm`) ·
`frontend/scripts/generate-seo-images.mjs` · `frontend/public/images/{og,icons,hero,video}/`.
