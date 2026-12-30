# Affirmations du site public : ce qui a été retiré, ce qui reste à valider (v16)

Ce document accompagne `docs/SEO.md` (v16). Il répond à une question simple : **que dit le site public d'Inovexa ERP, et qu'est-ce qui est prouvé ?**
Un moteur de recherche (et un acheteur) comparent ce que le site promet à ce qu'ils peuvent vérifier ; une affirmation fausse ou invérifiable
fait plus de mal au référencement et à la confiance qu'une page plus courte. La v16 a donc relu **tout le texte public** (70 articles, pages, secteurs, marchés,
textes d'interface) contre le code, et retiré ou corrigé ce que le code ne soutient pas.

**Aucune donnée, aucune route, aucune fonction du produit n'est touchée** : seul du texte change. Le fichier `docs/contenu-site/` est l'**export de l'ancien site du
25 novembre 2026** (une photographie datée, utile comme archive) ; il n'est pas modifié et **contient encore les anciennes formulations** listées au §2 : ne pas le recopier dans le site.

## 1. La règle appliquée

> Une phrase qui décrit **Inovexa** (ses fonctions, ses chiffres, ses clients, ses services) n'est écrite que si le code ou un document du dépôt la prouve.
> Les explications générales sur « un ERP » (comment se calcule un coût, ce qu'est un taux de change, pourquoi chiffrer des données) restent libres : elles ne décrivent pas le produit.

Faits sur le produit utilisés partout dans le contenu, avec leur source dans le dépôt :

| Fait | Source |
|---|---|
| Gratuit, 100 % en ligne, utilisateurs illimités, sans carte bancaire ; aucune formule payante | inscription et pages du site ; aucune table de prix dans le code |
| 20 modules ; 19 éditions de secteur | `frontend/lib/catalog.ts`, `frontend/lib/editions.ts` (contrôlés contre le serveur par `tests/site-sectors.test.ts`) |
| Interface en français, anglais, espagnol seulement ; pas d'arabe, pas d'écriture de droite à gauche | `frontend/lib/i18n.ts` |
| Une société = un compte ; **une seule devise par société** (de 0 à 4 décimales) | `frontend/lib/company-profile.ts`, `backend/src/modules/company/` |
| TVA : liste de 1 à 20 taux par société (Tunisie : 0, 7, 13, 19 % proposés d'office, ailleurs 0 % tant que la société n'a pas saisi les siens) | `backend/src/common/fiscal.ts` (`parseVatRates`, `vatRatesFor`) |
| Identifiant fiscal : contrôle tunisien (matricule ou CIN à huit chiffres), format libre ailleurs (3 à 40 caractères) | `backend/src/common/fiscal.ts` (`validateTaxId`), DTO (`@MaxLength(40)`) |
| Droit de timbre, retenue à la source (taux de la fiche client ou fournisseur, seuil de la société) | `company.entity.ts`, `client.entity.ts`, `supplier.entity.ts`, `document.entity.ts` |
| Fichier TEIF 1.8.8 d'El Fatoora pour une facture ou un avoir validé ; référence TTN enregistrée ; **ni signature ni envoi** | `backend/src/modules/documents/teif.service.ts`, `docs/EL-FATOORA.md` |
| Achats : bon de commande → bon de réception (entrée en stock, réceptions partielles) → facture fournisseur → avoir fournisseur ; achat direct avec coût moyen pondéré (CMUP) | `backend/src/modules/documents/`, `backend/src/modules/purchases/` |
| Stock : dépôts, mouvements, fiche de stock, alertes, lots avec péremption, rotation, ajustements, transferts, inventaires ; **pas** de commande automatique, pas de stock de sécurité, pas d'appel d'offres | `backend/src/modules/stock/` |
| Assistant IA en lecture seule sur les données de la société ; prévision des ventes sur 6 mois (tendance linéaire, au moins 3 mois complets) | `backend/src/modules/ia/` |
| Isolation entre sociétés (RLS), journal d'audit, permissions par membre, double authentification | `docs/RLS.md`, `backend/src/modules/auth/` |

## 2. Ce qui a été retiré ou corrigé (avant → après)

Relevé par script sur les passages qui parlent d'Inovexa (paragraphes, éléments de liste, lignes de tableau, titre, description, appel à l'action) :
le commit de départ (`origin/main`, v15 + vérification Search Console) contre la v16.

| Affirmation | Passages avant | Articles concernés | Passages après | Ce que dit le site maintenant |
|---|---:|---:|---:|---|
| « 340 entreprises / clients » | 3 | 3 | 0 | rien (aucun chiffre de clients : il ne peut pas être prouvé depuis le dépôt) |
| « plus de 12 pays » (articles) | 3 | 3 | 0 | rien ; les pages « marché » disent seulement qu'une société de n'importe quel pays peut ouvrir un compte |
| « en route en 48 heures » | 4 | 4 | 0 | rien : la durée dépend de la société |
| « 11 modules » (il y en a 20) | 5 | 4 | 0 | 20 modules, 19 éditions |
| formule « Starter » | 2 | 1 | 0 | gratuit, sans formule |
| chiffrement AES-256, redondance géographique | 1 | 1 | 0 | rien (voir §5, point 6) |
| résultats de clients (« nos clients constatent… ») | 1 | 1 | 0 | rien : aucun résultat de client n'est publié |
| taux de change en temps réel | 1 | 1 | 0 | une devise par société, pas de taux de change |
| interface en arabe (« français et arabe ») | 2 | 2 | 0 | français, anglais, espagnol ; pas d'arabe |
| conformité FEC / SII / MTD | 2 | 2 | 0 | rien : seule la Tunisie (TEIF, TVA, timbre, retenue, paie) est prise en charge |
| suivi d'atelier en temps réel, qualité, MRP | 1 | 1 | 0 | modules métier réels de l'édition Industrie |
| facturation d'abonnement native | 2 | 1 | 0 | rien : le produit ne facture pas d'abonnements |
| « accompagnement dédié de votre équipe » | 2 | 2 | 0 | rien (voir §5, point 3) |

En plus : **les 63 articles d'origine ont tous été relus** (250 blocs réécrits ou ajoutés, 225 remplacés ou supprimés ; au moins un bloc par article, 3 en médiane) ; 19 appels à l'action
reformulés (par exemple « nous examinerons vos processus, entités et devises » est devenu « nous examinerons vos processus »), 4 titres SEO et 3 descriptions. Ils portent donc la date **« mis à jour le 24 décembre 2026 »**
(champ `modified`, vérifié par `tests/site-claims.test.ts` : jamais antérieure à la date de publication, identique dans le fichier et dans `index.json`).
Les articles écrits le 24 décembre 2026 n'ont pas de date de mise à jour.

**Textes d'interface** (`content/site/i18n/*.json`) : ces fichiers contenaient des chaînes de l'ancien site que plus aucun écran n'affiche (les pages Produits, À propos et Contact lisent
désormais `content/site/pages/*.json`). Plusieurs annonçaient ce que le produit ne fait pas : « plus de 12 pays », « plus de 180 devises », un « taux de change en temps réel », une offre
« entreprise » avec hébergement sur site et garanties SLA, des « données patients conformes HIPAA », la maintenance prédictive, la planification automatique des tournées, une « estimation de ROI incluse », « Arrivée au Maroc, en France, en
Espagne et en Italie », un programme de partenaires, une réponse « sous 24 heures garantie ». **112 clés retirées par langue en deux passes** (33 : `products` 15, `index` 8, `about` 10 ; puis 79 : `cta` 6, `index` 8,
`products` 41, `contact` 13, `about` 11), soit 336 chaînes. **Chaque clé retirée a été vérifiée : son nom n'apparaît nulle part dans le code** (recherche par mot entier dans tout `frontend/`, hors `content/`,
`tests/` et `e2e/` ; le script s'arrête si une seule est encore citée) et `tsc` passe : **rien de ce qui est affiché n'a changé**, et le HTML servi ne contenait déjà aucune de ces phrases (contrôlé sur
8 pages : 0 occurrence). Elles auraient pu être réaffichées un jour par erreur. Il reste 151 chaînes (sur 333) dont le nom n'est cité nulle part dans le code (libellés, titres, textes du blog) ; celles de l'accueil, des produits, de « À propos », du contact et des boutons ont été relues une à une et n'affirment plus rien que le code ne prouve pas ; les autres sont des titres d'articles, des textes juridiques et de navigation : elles sont conservées.

## 3. Le garde-fou : `frontend/tests/site-claims.test.ts`

Un test échoue si l'une des formulations ci-dessus **revient** dans un passage qui parle d'Inovexa (liste `BANNED`, 18 motifs en trois langues), dans les articles, les pages, les marchés, les
fiches secteur ou les textes d'interface. Il vérifie aussi la cohérence des dates de mise à jour, que les pages Produits annoncent « gratuit » et ne citent aucun prix, et qu'il détecte
bien ce qu'il doit détecter (auto-test). **Quand on ajoute une nouvelle affirmation fausse dans le texte, ce test ne la connaît pas encore** : à l'ajouter à `BANNED` quand on la découvre.

## 4. Ce que les nouvelles pages ne disent pas

- **Pages marché** (`docs/SEO-MARCHES.md`) : chacune a une section « Ce qu'Inovexa ne fait pas » et une question « Peut-on l'utiliser en arabe ? / Est-il conforme à… ? » avec une réponse **non** quand c'est non
  (pas d'arabe, pas de ZATCA, pas de paie hors Tunisie, une seule devise par société, pas de signature El Fatoora). Aucun nom de client ni de partenaire local.
- **Pages secteur** (19 × 3 langues) : trois scénarios par secteur qui ne décrivent que des fonctions du module métier ou des modules de gestion de l'édition ; aucun chiffre ; vérifié contre le catalogue par
  `tests/site-sector-stories.test.ts`.
- **Sept nouveaux articles en français** : seulement des faits du code (achats, stock, El Fatoora, cloud) et des conseils généraux ; l'exemple chiffré de `eviter-rupture-surstock-pme-fr` est
  **écrit comme un exemple inventé** pour illustrer un calcul.
- **« Open source »** : Inovexa n'est pas open source ; l'article `best-open-source-erp` ne le laisse jamais entendre et la page Tunisie le dit explicitement.

## 5. Ce qui reste, et que **vous** devez valider

Je n'ai pas pu prouver ces points depuis le dépôt. Je les ai **laissés** parce que ce sont des décisions commerciales ou des faits que vous seul connaissez ; si l'un est faux, il se corrige dans le fichier indiqué.

1. **« Réserver un appel de 30 minutes » / « consultation gratuite »** : 32 articles ont un appel à l'action vers `/contact` qui parle d'un appel ou d'une consultation gratuite
   (`best-erp-software`, `best-open-source-erp`, `composable-erp-modular`, `erp-for-saas-companies`, `erp-for-startups`, `erp-hidden-costs` ×3 langues, `erp-implementation-failures` ×3,
   `erp-integrations-apps`, `erp-news-agentic-reality-check-2026` ×3, `erp-news-ai-finance-agents-2026` ×3, `erp-news-ai-governance-2026` ×3, `erp-news-autonomous-enterprise-2026` ×3,
   `erp-news-composable-api-2026` ×3, `erp-trends-2026`, `netsuite-alternatives`, `top-erp-tunisia` ×3). Le formulaire existe ; **quelqu'un répond-il vraiment, et sous quel délai ?** Sinon, remplacer le texte du
   bouton par « Nous écrire » dans le champ `cta` du fichier de l'article.
2. **« Une estimation transparente du coût sur 3 ans »** (`erp-hidden-costs`, 3 langues) : même question ; le produit étant gratuit, de quelle estimation s'agit-il ?
3. **« Mise en route, reprise des données et formation »** : la page « À propos » (`content/site/pages/about.<lang>.json`) dit que MSAI Systems accompagne la mise en route, la reprise de données et la
   formation ; la page Contact dit « une personne vous répond » ; les conditions d'utilisation parlent d'un « accord écrit distinct ». **Est-ce un service que vous rendez, payant ou non ?**
4. **Deux statistiques d'autres sources, sans source citée** : « les investissements directs étrangers dans l'industrie tunisienne : environ 246 M$ au premier semestre 2024 » (`tunisia-textile-erp`,
   `mediterranean-sme-erp`) ; le tableau de `mediterranean-sme-erp` cite aussi « Arcana Soft » (autre éditeur). À sourcer (API de l'agence de promotion de l'investissement, rapport de la banque centrale…) ou à retirer.
5. **« Built for founders, free for startups »** (`erp-for-startups`) : un slogan, pas un fait vérifiable ; l'ERP est gratuit pour tous, pas seulement pour les startups : à reformuler si la nuance compte.
6. **Ce qui n'est plus affirmé et peut revenir avec une preuve** (ce n'est pas un texte à valider, c'est une décision) : le **chiffrement au repos**, les **sauvegardes** et la redondance (« AES-256 » et « données chiffrées au repos et en transit » sont
   retirés : le code ne prouve que l'isolation entre sociétés, le journal d'audit, les permissions par membre et la double authentification ; le chiffrement du disque dépend de l'hébergeur de la base, à confirmer avec lui, voir `docs/MISE-EN-PRODUCTION.md`
   et `docs/REPRISE-SINISTRE.md`) ; une **promesse de vitesse** (« les écrans s'ouvrent en moins d'une seconde » : aucune mesure de production ne la soutient, `docs/PERFORMANCE.md` mesure un jeu de données d'essai) ; une **année de création**
   (« fondée à Tunis en 2024 » : aucune année n'est plus affichée) ; une **chronologie par pays** (« arrivée au Maroc, en France, en Espagne et en Italie »). Si l'un est vrai et prouvable, il peut être réécrit **avec** sa preuve.
7. **Les 340 entreprises et les 12 pays** : si ces chiffres sont **réels** et que vous pouvez les prouver (liste de clients, avec leur accord), ils peuvent revenir **avec** la preuve ou la précision
   « au 24 décembre 2026 » ; sinon ils restent absents. Le test `site-claims.test.ts` les bloque aujourd'hui : retirer le motif de `BANNED` en même temps.
8. **El Fatoora : le résumé de la réglementation** (article `el-fatoora-facture-electronique-erp-fr`, page Tunisie). Il vient de pages d'éditeurs et d'une plateforme administrative tunisienne
   (EDICOM, mise à jour le 3 juin 2026 ; idaraty.tn), pas des textes officiels : qui doit émettre, depuis quelle date, quelles sanctions (loi de finances 2025, art. 71, à partir du 1er juillet 2025 d'après ces
   sources), quel certificat (« ANCE » d'après idaraty.tn ; d'autres sources parlent de TunTrust). **À faire relire par votre comptable** avant de s'y appuyer ; l'article le dit à ses lecteurs.
9. **Les taux de TVA du Golfe** (page Golfe : 15 % en Arabie saoudite, 10 % à Bahreïn, 5 % aux Émirats et à Oman, aucune TVA au Koweït et au Qatar « en décembre 2026 ») : faits externes, avec la mention « à valider avec votre
   conseil fiscal » ; à relire de temps en temps.
10. **Règles générales des articles français** (ABC/Pareto, FIFO, CMUP, rotation, points de commande) : des définitions classiques, pas des mesures ; l'article sur les prix décrit des postes de coût sans montant.
11. **Deux articles qui érigent le multidevise en exigence de base** (`cloud-erp-africa`, section « Multi-currency and multi-language are non-negotiable », et `digital-transformation-sme`, ×3 langues depuis la v18) : un « ERP cloud qui gère nativement le multidevise,
    avec intégration des taux de change en temps réel » y est présenté comme un critère de choix. Les articles ne disent pas qu'Inovexa le fait, mais Inovexa travaille dans **une seule devise par société** (les questions fréquentes des pages de marché le disent) : un lecteur peut y voir une
    contradiction. À relire, reformuler ou retirer. `digital-transformation-sme` dit aussi « d'après des années de travail avec des PME de toute la région MENA » : **invérifiable depuis le dépôt**, à confirmer ou à retirer.
    **Corrigé en v18.3 pour un troisième article, `tunisia-textile-erp` (fr, en, es)** : la puce « Comptabilité multidevise (TND / EUR / USD) » de sa liste « Finance » est retirée (l'ERP ne la propose pas) ; son dernier paragraphe et son appel à l'action disent toujours « une devise par entreprise ». Les deux articles ci-dessus restent à décider.

## 6. Comment corriger un texte

- Un **article** : `frontend/content/site/posts/<identifiant>.json` (une ligne de JSON : modifier avec un éditeur qui préserve la ligne, ou un petit script) ; si le contenu change vraiment, mettre
  le champ `modified` (date ISO) à jour **dans le fichier et dans `posts/index.json`** (le test le vérifie).
- Une **page** : `frontend/content/site/pages/<page>.<langue>.json` ; **une fiche secteur** : `frontend/content/site/sectors/<code>.json` ; **une page marché** : `frontend/content/site/markets/<code>.json` ;
  un **texte d'interface** : `frontend/content/site/i18n/<langue>.json` (les trois langues ensemble).
- Après chaque correction : `npx vitest run tests/site-claims.test.ts tests/site-seo.test.ts` depuis `frontend/`.
