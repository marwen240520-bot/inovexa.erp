# GEO_AEO_STRATEGY — être compris et cité par les moteurs de réponse, sans rien promettre

**GEO** (optimisation pour les moteurs génératifs) et **AEO** (optimisation pour les moteurs de réponse) désignent le même travail : faire en sorte que les réponses rédigées par une IA (aperçus IA et mode IA de Google, assistants conversationnels) puissent s'appuyer sur des pages fiables du site.
**Aucune technique ne garantit une citation.** Ce rapport mesure ce qui peut l'être, corrige ce qui dépend du site, et écarte ce qui n'a pas de preuve d'utilité.

## 1. État actuel

### 1.1 Ce que mesure Search Console (30 derniers jours disponibles chez Windsor.ai, au 25 décembre 2026)

| Indicateur | Valeur | Note |
|---|---:|---|
| Impressions dans les fonctions d'IA générative, total par page | **1 412** | 34 adresses |
| Clics depuis ces fonctions | **5** | taux de clic 0,35 % |
| Impressions, total par pays | 1 401 | 108 pays, 5 clics |
| Impressions sur d'anciennes adresses `.html` | **1 184** (84 %) | toutes redirigées en 301 par la v16 |
| Pour comparaison : impressions de recherche du rapport Performance, même période | 7 092 | autre agrégation de Google : ne pas diviser l'un par l'autre |

Limites de lecture, dites une fois pour toutes :

- Le champ utilisé couvre les aperçus IA, le mode IA **et** Discover (description du champ dans Windsor.ai) : on ne peut pas isoler les aperçus IA.
- Les totaux par page (1 412) et par pays (1 401) diffèrent : Google n'agrège pas les deux vues de la même façon. Ne pas les additionner.
- Ce champ ne se combine pas avec la requête : on voit **où** le site s'affiche, pas **pour quelle question**.
- 5 clics : trop peu pour tirer une conclusion sur un taux de clic.
- Données gratuites de l'essai Windsor.ai : 30 jours seulement. L'interface de Search Console garde plus d'historique.

### 1.2 Pages concernées

| Adresse vue par Google | Impressions IA | Clics | Destination aujourd'hui (v16, contrôlée sur le site local) |
|---|---:|---:|---|
| `/blog-best-open-source-erp.html` | 791 | 3 | 301 → `/en/blog/best-open-source-erp` |
| `/blog-erp-for-saas-companies.html` | 160 | 0 | 301 → `/en/blog/erp-for-saas-companies` |
| `/` | 158 | 2 | reste la page d'accueil (français, `/`) |
| `/products.html` | 70 | 0 | 301 → `/en/products` |
| `/blog-top-erp-france-fr.html` | 44 | 0 | 301 → `/blog/top-erp-france-fr` |
| `/blog-top-erp-tunisia.html` | 39 | 0 | 301 → `/en/blog/top-erp-tunisia` |
| `/blog-best-erp-software.html` | 20 | 0 | 301 → `/en/blog/best-erp-software` |
| `/blog-netsuite-alternatives.html` | 20 | 0 | 301 → `/en/blog/netsuite-alternatives` |
| 26 autres adresses | 110 | 0 | de 1 à 13 impressions chacune ; 10 anciennes adresses (`.html`, `/?lang=…`) et 16 articles déjà à leur adresse actuelle (`/blog/…`) |

Les 15 adresses `.html` de la liste complète (`data/gsc-30j-ia-generative-pages.csv`, dont une avec `?lang=fr`) redirigent toutes en 301 (contrôlé une par une sur le site local) ; les adresses `/?lang=fr` et `/?lang=es` (3 impressions) répondent 200 avec l'accueil.

Les adresses sont celles de **l'ancien site** (propriété Search Console `https://inovexa-erp.com/`, sans `www`). La v16 les redirige en 301 ; Google doit encore retraiter ces redirections, puis attribuer l'affichage aux nouvelles adresses. Tant que ce n'est pas fait, on ne sait pas si les nouvelles pages héritent de ces affichages (voir §2, G1).

### 1.3 Pays

| Zone | Impressions IA par pays (30 jours) | Total |
|---|---|---:|
| 1. Tunisie, Algérie, Maroc, Libye, Égypte | Tunisie 47, Égypte 28, Maroc 11, Algérie 6 | 92 |
| 2. Europe (principaux pays) | France 62, Allemagne 47, Royaume-Uni 37, Pays-Bas 35, Espagne 30, Autriche 17, Suisse 16, Italie 10, Portugal 7, Belgique 6 | 267 |
| 3. Golfe | Émirats 23, Arabie saoudite 19, Qatar 5 | 47 |
| 4. Moyen-Orient | Türkiye 12, Jordanie 3, Irak 2, Liban 1, Palestine 1 | 19 |
| 5. Amérique du Sud | Brésil 163, Argentine 7, Colombie 5, Équateur 5, Chili 4, Bolivie 3, Venezuela 2, Pérou 1 | 190 |
| Hors des cinq zones (les plus fortes) | États-Unis 275, Inde 81, Indonésie 43, Mexique 25, Canada 23, Pakistan 22, Australie 21 | 490 |

Aucune impression IA n'apparaît pour la Libye, le Koweït, Bahreïn ni Oman. Détail par page pour trois pays (impressions IA, 30 jours) :

- **Brésil : 163**, dont l'accueil 93 (1 clic), `/products.html` 53, l'article open source 15. Ce sont des pages vitrine, pas des articles : cela ressemble à des recherches sur un **nom de marque** plutôt qu'à une demande pour le produit. Les requêtes brésiliennes de Search Console vont dans le même sens (247 de 282 impressions sont des requêtes de marque, en portugais, par exemple « inovexa soluções »). **Hypothèse non vérifiée** : un homonyme brésilien (voir [COUNTRY_TARGETING_PLAN.md](COUNTRY_TARGETING_PLAN.md)). Ce n'est pas un marché à ouvrir.
- **Tunisie : 47** (52 en additionnant les pages), dont 32 sur `/blog-top-erp-tunisia.html` (0 clic). C'est la seule page que le marché prioritaire voit dans les réponses IA.
- **Inde : 81**, dont 40 sur l'article open source (1 clic) : la demande « open source » est mondiale et en anglais.

### 1.4 Ce que le site offre déjà aux moteurs de réponse

| Élément | Constat | Preuve |
|---|---|---|
| Texte lisible sans JavaScript | le contenu est dans le HTML reçu : 173 pages à 200, mots comptés dans la zone principale du HTML brut | `data/audit-apres-pages.csv` (colonne `mots`) |
| Exploration autorisée | `robots.txt` : `Allow: /` pour tous les robots ; seuls `/api/`, `/dashboard/`, `/admin/`, `/transporteur/` sont exclus ; **aucune règle propre à un robot d'IA** | `frontend/app/robots.ts` |
| Une adresse par langue | français sans préfixe, `/en`, `/es` ; la redirection automatique ne touche plus que la racine `/` et jamais les robots | `frontend/lib/site/langRouting.ts` |
| Entité « éditeur » | `Organization` : nom « Inovexa ERP », nom alternatif « MSAI Systems », Tunis (TN), courriel, téléphone ; `sameAs` : TikTok, X, Facebook | `frontend/lib/site/seo.ts` |
| Produit décrit en données structurées | `SoftwareApplication` (gratuit, `price` 0) sur 78 pages : accueil, 19 métiers, 6 marchés, dans 3 langues ; **aucune note, aucun avis** (contrôle `avis-ou-note`, 0 occurrence) | audit, colonne `donnees_structurees` |
| Questions fréquentes balisées | `FAQPage` sur 75 pages (métiers et marchés), à partir de la même liste que la FAQ **affichée** dans la page | `app/(site)/sectors/[sector]/page.tsx` |
| Articles datés et signés | `BlogPosting` sur 70 articles ; auteur = l'organisation (« Inovexa Team »), jamais une personne inventée ; date de publication et date de mise à jour visibles et en `<time>` | page d'article, `seo.ts` |
| Mises à jour réelles | les 63 articles d'origine portent la date de relecture, le 24 décembre 2026 : chacun a réellement été modifié dans la v16 (le contenu diffère entre les deux versions) ; les 7 articles français, nouveaux, n'ont pas de date de mise à jour | `docs/SEO.md` §19 et comparaison des fichiers avant/après |
| Structure des articles | 70 articles, 69 commencent par un paragraphe (médiane 78 mots) ; 768 intertitres dont 61 sous forme de question (8 %), répartis dans 22 articles (11 en anglais, 9 en français, 2 en espagnol) ; 14 tableaux dans 13 articles | lecture des fichiers `content/site/posts/*.json` |
| Transparence de l'éditeur | l'article « open source » précise dès son 2ᵉ paragraphe qu'Inovexa est un ERP hébergé, pas un produit libre ; une recherche automatique de formules type « nous vendons un ERP » en trouve 5 autres articles (**elle en rate sûrement d'autres** : relecture manuelle nécessaire) | idem |

### 1.5 Ce qu'on ne peut pas mesurer ici

- **Les citations dans ChatGPT, Gemini, Perplexity, Claude, Copilot ou Grok** : aucun outil disponible. Brand Radar d'Ahrefs exige au minimum l'offre « Lite » (documentation de l'outil) alors que le compte est sur l'offre gratuite ; le suivi des réponses IA de Semrush exige un abonnement Enterprise AIO (la réponse de l'outil : aucun droit d'accès, aucun rapport disponible) ; Supermetrics : seule la source Google Trends est connectée ; Windsor.ai ne donne que Search Console.
- **Les journaux du serveur de production** (passages des robots d'IA) : pas d'accès depuis l'environnement de travail.
- **Les questions qui déclenchent l'affichage** : Google ne les donne pas pour ces fonctions.

## 2. Problèmes et risques constatés

| # | Constat | Preuve | Gravité |
|---|---|---|---|
| G1 | **84 % des affichages IA portent sur d'anciennes adresses.** Après le déploiement, ils doivent passer aux nouvelles adresses ; si Google tarde, le site peut perdre ces affichages un temps | 1 184 sur 1 412 ; redirections 301 vérifiées | important (temporaire) |
| G2 | **Les affichages IA se concentrent sur un sujet hors offre** : l'article « open source » (791 impressions, 3 clics) alors qu'Inovexa n'est pas open source | §1.2 ; fait vérifié : produit non libre | moyen |
| G3 | **Ambiguïté du nom « Inovexa »** : au Brésil, 146 des 163 affichages IA tombent sur l'accueil et la page produits, probablement pour un homonyme | §1.3 ; requêtes « inovexa soluções » | moyen |
| G4 | **Peu de signaux de l'entité hors du site** : 3 profils seulement dans `sameAs` (pas de LinkedIn), Domain Rating 0, aucune fiche d'annuaire | [BACKLINK_STRATEGY.md](BACKLINK_STRATEGY.md) | moyen |
| G5 | **Peu d'intertitres sous forme de question** : 22 articles sur 70 en ont ; parmi les articles les plus affichés, `erp-for-saas-companies`, `top-erp-tunisia` et `top-erp-france-fr` n'en ont aucun | §1.4 | faible |
| G6 | **Transparence de l'éditeur non uniforme** dans les 21 articles repérés comme classements ou comparaisons (par leur titre ou leur adresse) : certains l'annoncent, d'autres non, et la recherche automatique ne permet pas de les distinguer | §1.4 | moyen (confiance) |
| G7 | **Pas de résultat enrichi à attendre** des données structurées : `SoftwareApplication` exige une note ou un avis pour être éligible, et le site n'en a (et ne doit en inventer) aucun ; l'affichage « FAQ » n'existe plus selon la documentation Google | pages de documentation, 25 décembre 2026 | information |
| G8 | **Aucune mesure des citations dans les assistants** | §1.5 | moyen |

## 3. Principes retenus

1. **Rien de spécial n'est requis** pour apparaître dans les fonctions d'IA de Google. D'après la page de documentation consultée le 25 décembre 2026 : pas de fichier ni de balisage dédié, Google Search n'utilise pas `llms.txt`, les données structurées ne sont pas obligatoires ; la page doit être indexée et pouvoir s'afficher avec un extrait ; l'indexation et l'affichage ne sont jamais garantis. Le travail utile est celui de tout le reste du plan : pages indexables, contenu exact et utile, adresses stables.
2. **Une réponse claire en tête de page**, puis les détails : un paragraphe d'ouverture de 40 à 80 mots qui répond à la question du titre, des intertitres qui sont des questions réelles, des tableaux et des listes là où la matière s'y prête. C'est utile au lecteur avant d'être utile à une IA.
3. **Des faits vérifiés, jamais d'invention** : gratuit, 100 % en ligne, 20 modules, 19 métiers, interface en 3 langues. Aucune note, aucun avis, aucun client, aucun chiffre non sourcé.
4. **L'éditeur dit qui il est** dans les articles où il parle de ses concurrents.
5. **Une entité cohérente** : même nom, même description, mêmes coordonnées sur le site et sur chaque fiche externe.
6. **Mesurer avant de conclure**, et ne pas réécrire un contenu uniquement pour « plaire aux IA ».

## 4. Ce qui est fait

| Action | Version | Effet attendu | Preuve |
|---|---|---|---|
| Une adresse = une langue ; la redirection ne concerne plus que la racine, jamais les robots | v15, v17 | une page citée garde la même langue pour tous les lecteurs ; les robots voient toujours le français à la racine sans redirection | `frontend/tests/site-routing.test.ts` (19 tests) |
| Les 71 anciennes adresses `.html` redirigent en 301 | v16 | les affichages et liens existants peuvent passer aux nouvelles adresses | `frontend/tests/site-legacy-urls.test.ts` |
| Affirmations vérifiées dans les 63 articles d'origine, dates de mise à jour réelles | v16 | des textes exacts et datés | `docs/SEO-AFFIRMATIONS-A-VALIDER.md` |
| Hiérarchie des titres corrigée (index du blog, un article) | v17 | des passages bien délimités par leurs intertitres | audit : 4 `hierarchie-titres` → 0 |
| `/favicon.ico` répond 200 (404 avant) | v17 | condition pour que l'icône du site puisse s'afficher dans les résultats | audit : `sonde-favicon` important → 0 |
| Fin d'article : bouton « Commencer gratuitement » ajouté à chaque article | v17 | un lecteur arrivé par une citation peut agir | `frontend/tests/post-cta.test.ts` (6 tests) |
| Contrôle automatique de la langue (balise, titre, description, texte, `og:locale`) sur les 173 pages | v17 | pas de passage dans une mauvaise langue susceptible d'être cité | `npm run seo:audit` ; 173 pages sur 173 cohérentes |
| Contrôle automatique des données structurées (champs obligatoires ; note ou avis interdits) | v17 | aucune donnée trompeuse | `frontend/scripts/seo-audit-core.mjs` |

## 5. Ce qui n'est pas fait, et pourquoi

| Idée | Décision | Raison |
|---|---|---|
| Fichier `llms.txt` | **non créé** | Google dit que sa Recherche ne l'utilise pas (documentation lue le 25 décembre 2026). John Mueller (Google) a écrit le 17 juin 2025 qu'aucun système d'IA ne l'utilisait alors, et a ensuite expliqué que ce type de fichier ne peut pas aider un moteur à choisir entre des sites ; il lui voit au mieux un rôle étroit une fois l'agent déjà sur le site. Coût faible, bénéfice non démontré : à reconsidérer si un moteur important documente son usage |
| Pages en Markdown « pour les robots » | **non créées** | Mueller en déconseille l'idée ; le HTML reste la base de l'exploration et de la découverte |
| `FAQPage` ajouté aux articles | **non fait** | l'affichage « FAQ » n'existe plus selon la documentation Google : aucun gain visible. Le balisage existant sur 75 pages est valide et correspond à la FAQ affichée : conservé, sans le multiplier |
| Note ou avis (`aggregateRating`, `review`) | **jamais** sans avis réels | le résultat enrichi des logiciels exige l'un des deux ; en inventer est une infraction aux règles de Google. Le contrôle `avis-ou-note` bloque tout ajout accidentel |
| Règles `robots.txt` propres aux robots d'IA | **non faites** | aucune raison d'en bloquer : l'objectif est d'être cité. Autoriser ou refuser l'entraînement des modèles est une **décision de l'éditeur**, hors du périmètre du SEO |
| Ajout d'un profil `sameAs` | **non fait** | aucun profil LinkedIn ou d'annuaire n'est connu ; on n'en déclare pas qu'on ne peut pas vérifier |
| Pages en portugais pour le Brésil | **non faites** | consigne : étude seulement, et l'hypothèse d'un homonyme rend l'effort risqué |
| Auteurs nommés, biographies | **non faits** | aucune personne réelle n'a été désignée ; on ne crée pas d'auteur fictif |
| Mesure des citations (Brand Radar, suivi Semrush) | **impossible ici** | offres non disponibles (§1.5) |

## 6. Plan d'action

Légende : **Effort** (faible, moyen), **Dépend de** (ce qu'il faut avant).

| # | Action | Pourquoi | Effort | Dépend de | Priorité |
|---|---|---|---|---|---|
| 1 | Déployer v16 + v17, puis contrôler les redirections (liste dans `docs/SEO.md`) | G1 | faible | votre autorisation | **P1** |
| 2 | Créer la **propriété de domaine** dans Search Console et renvoyer `sitemap.xml` ; suivre chaque semaine « Pages » et le rapport « IA générative » | G1, G8 | faible | déploiement | **P1** |
| 3 | Noter chaque semaine, pour les 8 pages du §1.2, les impressions IA (ancienne et nouvelle adresse) : vérifier que l'héritage se fait | G1 | faible | 2 | **P1** |
| 4 | Relire les 21 articles de classement ou de comparaison (liste établie par titre et adresse) et y mettre, dans les premières lignes, une phrase du type « Inovexa est un ERP en ligne gratuit édité par MSAI Systems ; nous l'avons inclus » (modèle : l'article `best-erp-software`) | G6 | moyen (3 langues) | décision éditoriale | P2 |
| 5 | Ajouter un intertitre-question et une réponse de 40 à 80 mots aux articles `erp-for-saas-companies`, `top-erp-tunisia`, `top-erp-france-fr` | G5 | faible | 4 | P2 |
| 6 | Si une page LinkedIn de l'entreprise existe : l'ajouter à `sameAs` ; faire la fiche gratuite d'un ou deux annuaires logiciels avec **le même nom et la même description** ([BACKLINK_STRATEGY.md](BACKLINK_STRATEGY.md) §4) | G4 | faible | votre accord | P2 |
| 7 | Le jour où des utilisateurs réels donnent un avis public sur une plateforme : seulement alors envisager `review` | G7 | — | avis réels | P3 |
| 8 | Si vous voulez des auteurs nommés : désigner des personnes réelles, avec leurs fonctions | confiance | moyen | décision | P3 |
| 9 | Revoir `llms.txt` si Google, OpenAI, Anthropic ou Perplexity en documentent l'usage | veille | faible | nouvelle information | P3 |

## 7. Protocole de mesure, sans promesse

**Chaque semaine** (15 minutes) : dans Search Console, rapport « IA générative » (ou le connecteur Windsor.ai), relever par page les impressions et les clics ; les consigner dans un tableur avec la date. Comparer **les mêmes pages** d'une semaine à l'autre, et ne conclure qu'après plusieurs semaines.

**Chaque mois** : poser les mêmes questions à trois assistants (par exemple Gemini, ChatGPT, Perplexity), dans les langues du site, et noter pour chacune : Inovexa est-il cité ? par quelle page ? les faits sont-ils exacts (gratuit, 20 modules, en ligne) ? Les questions de départ sont de **vraies requêtes** vues dans Search Console. Ce sont des questions de suivi : elles ne disent pas qu'Inovexa y répond.

| # | Requête réelle (Search Console) | Impressions | Position moyenne |
|---:|---|---:|---:|
| 1 | `who offers reliable erp solutions with open apis?` | 12 | 3,2 |
| 2 | `what inventory software works best for manufacturers that need custom workflows and local data control?` | 9 | 5,2 |
| 3 | `quels sont les meilleurs logiciels erp pour les pme et entreprises de taille intermédiaire (eti) en france ?` | 8 | 8,9 |
| 4 | `what erp platforms offer open api access?` | 6 | 7,7 |
| 5 | `best erp for saas companies` | 32 | 16,4 |
| 6 | `best erp in france` | 25 | 2,5 |
| 7 | `open source erp software` | 78 | 12,5 |
| 8 | `netsuite alternatives for uae businesses` | 97 | 41,8 |
| 9 | `online project erp software` | 431 | 6,8 |

À ne pas faire : modifier un texte uniquement pour y apparaître, multiplier les pages quasi identiques, acheter des mentions.

## 8. Résultats et tests

| Contrôle | Résultat |
|---|---|
| Impressions IA lues dans Search Console | 1 412 par page, 1 401 par pays, 5 clics ; fichiers `data/gsc-30j-ia-generative-pages.csv` et `data/gsc-30j-ia-generative-pays.csv` |
| Redirections des 8 pages du §1.2 | 301 vers la bonne adresse, contrôlées sur le site local (la racine reste la racine) |
| Données structurées sur les 173 pages | 0 problème critique ; aucune note ni avis ; `jsonld-absent` (information) seulement sur la page d'inscription, voulu |
| Cohérence de langue des 173 pages | 173 sur 173 |
| Citations dans les assistants | **non mesurées** (outils indisponibles) |

## Sources

- Google, [AI features and your website](https://developers.google.com/search/docs/appearance/ai-features) (consulté le 25 décembre 2026).
- Google, [Données structurées FAQPage](https://developers.google.com/search/docs/appearance/structured-data/faqpage) (consulté le 25 décembre 2026 ; la page indique que le résultat enrichi n'est plus affiché).
- Google, [Données structurées des applications logicielles](https://developers.google.com/search/docs/appearance/structured-data/software-app) (consulté le 25 décembre 2026).
- Search Engine Roundtable, [Google: No AI System Currently Uses LLMs.txt](https://www.seroundtable.com/google-llms-txt-39607.html) (18 juin 2025).
- Search Engine Journal, [Google's Mueller Says llms.txt Can't Help LLMs Differentiate Sites](https://www.searchenginejournal.com/googles-mueller-says-llms-txt-cant-help-llms-differentiate-sites/).
