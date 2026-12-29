# Rapports SEO mondiaux — Inovexa ERP (v17, 25 décembre 2026)

Audit réel du site public (code du dépôt, build local, Search Console) et plan de référencement par marché et par langue. Le périmètre est le site public `www.inovexa-erp.com` : accueil, produits, 19 éditions par métier, 6 pages de marché, blog, pages d'information. L'application connectée (tableau de bord, API) n'est pas concernée et reste fermée aux moteurs.


> **Note (v18, 29 décembre 2026).** Ces rapports décrivent le site de la v17 : **173 adresses, 70 articles**. Depuis la v18 le plan du site compte **191 adresses et 88 articles** (neuf articles traduits en français et en espagnol), les 20 paires de pages de métier trop proches ne le sont plus, et l'accueil adapte son texte au pays du visiteur. Les chiffres mesurés ci-dessous restent ceux du 25 décembre ; l'audit refait sur la v18 est dans le CHANGELOG (191 pages, 0 critique, 0 important, 0 mineur). Ces rapports ne sont pas réécrits : ils gardent la date de leurs mesures.

**Règle de ces rapports : aucune donnée inventée.** Chaque chiffre vient d'une mesure faite le 25 décembre 2026 et son origine est écrite à côté. Ce qui n'a pas pu être mesuré est écrit « n.d. » avec la raison.

## Les 14 rapports

| # | Rapport | Ce qu'il contient |
|---|---|---|
| 1 | [SEO_AUDIT.md](SEO_AUDIT.md) | Note initiale et finale, 173 pages auditées, problèmes trouvés, corrigés, restants |
| 2 | [SEO_IMPLEMENTATION_REPORT.md](SEO_IMPLEMENTATION_REPORT.md) | Chaque changement de la v17 : fichiers, raison, preuve, test ; ce qui n'a pas été fait et pourquoi |
| 3 | [KEYWORD_RESEARCH.md](KEYWORD_RESEARCH.md) | Demande réellement observée (Search Console), familles de requêtes, mots-clés par langue (FR, EN, ES) |
| 4 | [INTERNATIONAL_KEYWORD_RESEARCH.md](INTERNATIONAL_KEYWORD_RESEARCH.md) | Mots-clés et preuves marché par marché (Afrique du Nord, Europe, Golfe, Moyen-Orient, Amérique du Sud) |
| 5 | [INDEXING_PLAN.md](INDEXING_PLAN.md) | Quelles pages indexer, améliorer puis indexer, ne pas indexer ; actions Search Console |
| 6 | [CONTENT_STRATEGY.md](CONTENT_STRATEGY.md) | Piliers, grappes, calendrier de 12 semaines, règles éditoriales |
| 7 | [COMPETITOR_ANALYSIS.md](COMPETITOR_ANALYSIS.md) | Concurrents par marché, Domain Rating réel, ce que les résultats de recherche montrent |
| 8 | [INTERNATIONAL_SEO_STRATEGY.md](INTERNATIONAL_SEO_STRATEGY.md) | Architecture des langues et des marchés, règles, langue de l'application et langues de référencement |
| 9 | [COUNTRY_TARGETING_PLAN.md](COUNTRY_TARGETING_PLAN.md) | Un tableau par pays et région : priorité, langue, page, preuve, action |
| 10 | [MULTILINGUAL_SEO_AUDIT.md](MULTILINGUAL_SEO_AUDIT.md) | Audit des trois langues du site, parité des traductions, état de l'arabe |
| 11 | [HREFLANG_VALIDATION.md](HREFLANG_VALIDATION.md) | Validation des balises hreflang des 173 adresses |
| 12 | [BACKLINK_STRATEGY.md](BACKLINK_STRATEGY.md) | Autorité actuelle (DR 0) et plan de liens sans pratique risquée |
| 13 | [CORE_WEB_VITALS_REPORT.md](CORE_WEB_VITALS_REPORT.md) | Lighthouse avant et après, 8 pages × 3 passages, limites des mesures |
| 14 | [GEO_AEO_STRATEGY.md](GEO_AEO_STRATEGY.md) | Visibilité dans les réponses générées par IA, ce qui est utile et ce qui ne l'est pas |

## Données (dossier `data/`)

| Fichier | Contenu | Origine |
|---|---|---|
| `audit-avant-*.csv` / `.json` | Audit des 173 adresses du site tel qu'il était à la v16 | `npm run seo:audit` sur le build de la v16 |
| `audit-apres-*.csv` / `.json` | Même audit après la v17 | `npm run seo:audit` sur le build de la v17 |
| `lighthouse-avant.json`, `lighthouse-apres.json` | 8 pages × 3 passages, mobile | Lighthouse 13 sur le build local |
| `gsc-30j-jour.csv`, `-requetes.csv` (les 200 premières requêtes), `-pages.csv`, `-pays.csv` | Search Console du 25 novembre au 23 décembre 2026 | connecteur Windsor.ai, propriété `https://inovexa-erp.com/` |
| `gsc-30j-ia-generative-pages.csv`, `-pays.csv` | Impressions et clics dans les fonctions d'IA générative (aperçus IA, mode IA, Discover), 30 jours | connecteur Windsor.ai, champs `gen_ai_*` |
| `google-trends-12m.json` | Intérêt relatif 12 mois, 15 pays, requêtes associées | connecteur Supermetrics, source Google Trends |
| `mots-cles.csv` | 58 mots-clés avec intention, concurrence, page cible, priorité, preuve | croisement des sources ci-dessus et des résultats de recherche relevés |
| `plan-indexation.csv` | Classement de chaque adresse : à indexer, à améliorer, à ne pas indexer | audit « après » |

## Outils réellement utilisés, et limites

| Outil | État le 25 décembre 2026 | Conséquence |
|---|---|---|
| Search Console (via Windsor.ai) | Connecté, **30 derniers jours seulement** (période d'essai) ; propriété `https://inovexa-erp.com/` (sans `www`) | Aucun historique de 16 mois ; aucune donnée pour `www` |
| Google Trends (via Supermetrics) | Fonctionne ; limite de 25 requêtes par jour atteinte | Émirats, Qatar, Koweït, Bahreïn, Oman, Jordanie, Irak, Liban, Brésil, Argentine, Chili, Colombie, Pérou, Mexique : **non mesurés** |
| Autres sources Supermetrics (Google Analytics 4, Google Ads, Planificateur de mots-clés…) | Non authentifiées | Aucune donnée de comportement ni de volume de recherche |
| Ahrefs | Plan gratuit : seul le Domain Rating est accessible | Aucun volume, aucune difficulté, aucun lien entrant détaillé, aucun suivi des citations IA (Brand Radar : offre « Lite » minimum) |
| Semrush | Abonnement actif mais **0 unité d'API** : toute requête est refusée ; le suivi des réponses IA exige l'offre Enterprise AIO (aucun droit d'accès) | Aucune donnée Semrush dans ces rapports |
| Lighthouse 13, `seo-audit.mjs` (outil de ce dépôt) | Utilisés en local | Mesures de laboratoire, pas de données de terrain |
| Résultats de recherche (WebSearch) | Outil américain, non localisé | Observations indicatives de concurrents, pas des classements par pays |
| PageSpeed Insights, Rich Results Test, Bing Webmaster Tools, Screaming Frog, Sitebulb, GTmetrix, WebPageTest | **Non utilisés** (inaccessibles ou non connectés) | Aucune affirmation sur leurs résultats |

Pour combler les manques : voir « Actions de votre côté » dans [INDEXING_PLAN.md](INDEXING_PLAN.md) (Search Console, GA4) et [BACKLINK_STRATEGY.md](BACKLINK_STRATEGY.md).

## Relancer l'audit

```powershell
cd frontend
npm run build
npm run start
# dans un autre terminal :
npm run seo:audit -- --base http://localhost:3000 --out ../docs/seo-rapports/data --label ma-mesure --render true
```

L'outil lit `robots.txt` et `sitemap.xml`, charge chaque adresse, contrôle titres, descriptions, canonical, hreflang (auto-référence et réciprocité), titres H1–H3, images, liens internes (cassés, orphelins, profondeur), données structurées, contenu mince et ressemblance, **cohérence de la langue** (balise `lang`, titre, description, texte de la page, `og:locale`), puis sonde les cas particuliers (404, redirections, pages privées, redirection de langue, favicon). Il ne modifie rien. Ses fonctions d'analyse sont testées (`frontend/tests/seo-audit-core.test.ts`).

## Décisions qui vous reviennent

1. **Redirection de langue limitée à l'accueil** (v17). Avant, toute adresse française sans préfixe (`/products`, `/about`…) était redirigée vers `/en` ou `/es` selon le navigateur. C'est maintenant la seule page `/` qui le fait ; une page profonde garde son adresse et sa langue. Raison : une même adresse ne doit pas servir plusieurs langues. Pour revenir en arrière : `frontend/lib/site/langRouting.ts` (un seul bloc).
2. **Arabe** : le code ne contient aucun caractère arabe (0 fichier sur le dépôt hors documentation) ; une migration antérieure avait déjà supprimé `sectors.nameAr`. La v17 ne retire rien et ne cible aucun mot-clé arabe.
3. **Portugais / Brésil** : étudié, non ajouté (voir [COUNTRY_TARGETING_PLAN.md](COUNTRY_TARGETING_PLAN.md)).
4. **Page d'inscription** : indexable, 23 mots seulement. Je n'y ai pas touché (inscription : hors périmètre sans votre accord).
5. **`llms.txt`** : non ajouté, avec les sources (voir [GEO_AEO_STRATEGY.md](GEO_AEO_STRATEGY.md)).
