# CONTENT_STRATEGY — piliers, grappes et calendrier, sans rien inventer

## 1. Règles éditoriales (non négociables)

1. **Un fait de produit n'est écrit que s'il est vérifié dans le code.** La liste est dans `docs/SEO-AFFIRMATIONS-A-VALIDER.md` : gratuit, 100 % en ligne, utilisateurs illimités, sans carte bancaire, sans formule ni abonnement, 20 modules, 19 éditions par métier, interface en français, anglais et espagnol, une société et une devise par compte, paie CNSS et IRPP pour la Tunisie seulement, assistant IA en lecture seule, isolation des données par société, journal d'audit, double authentification, permissions par membre. Un fait absent de cette liste ne s'écrit pas.
2. **Aucun chiffre sans source** : pas de statistique de marché, de pourcentage de gain ni de prix de concurrent sans lien et date de consultation.
3. **Aucun client, témoignage, étude de cas, auteur ni avis inventés.** Les articles sont signés par l'organisation.
4. **Aucune promesse de conformité** (El Fatoora, ZATCA, fiscalité) : l'export TEIF est non signé ; la facturation électronique saoudienne n'est pas prise en charge.
5. **Une page = une intention.** Avant d'écrire, vérifier qu'aucune page existante ne vise déjà la requête (risque de cannibalisation).
6. **Pas d'article en arabe**, pas de mot-clé arabe.
7. **Pas de traduction automatique brute** : un article est relu par une personne qui lit la langue avant publication.
8. **Dates vraies** : `modified` n'est modifié que si le contenu change réellement.

## 2. Ce qui existe

| Langue | Articles | Remarque |
|---|---:|---|
| Anglais | 39 | 27 sujets existent *uniquement* en anglais |
| Français | 19 | 7 sujets existent *uniquement* en français |
| Espagnol | 12 | tous traduits d'un article qui existe en trois langues |
| Total | 70 | 46 sujets ; 12 sujets dans les trois langues |

Pages produit et marché : 19 métiers × 3 langues, 6 marchés × 3 langues, produits et accueil × 3 langues. Chaque article mène, par le bloc « Aller plus loin », à deux pages de marché et deux pages de métier du même thème, plus la page Produits ; depuis la v17, chaque article se termine aussi par un bouton d'inscription gratuite.

## 3. Piliers et grappes proposés

Chaque pilier est une page existante qui reçoit les liens des articles de la grappe ; **aucune nouvelle page n'est créée ici**, les articles listés existent déjà. Les « manques » sont des articles à écrire *quand un fait vérifié le permet*.

| Pilier (page) | Langue | Articles existants de la grappe | Manque à combler |
|---|---|---|---|
| ERP gratuit en ligne : `/`, `/en`, `/es` | fr, en, es | `erp-small-business`, `erp-for-startups`, `what-is-erp`, `how-to-choose-erp` (en) | un guide « ERP gratuit : ce qui est inclus et ce qui ne l'est pas » en français et en espagnol, bâti sur la liste de faits vérifiés |
| Tunisie : `/markets/tunisia` | fr | `comment-choisir-un-erp-pme-tunisie-fr`, `prix-erp-tunisie-fr`, `top-erp-tunisia-fr`, `el-fatoora-facture-electronique-erp-fr`, `logiciel-gestion-de-stock-fr`, `gestion-achats-fournisseurs-fr`, `eviter-rupture-surstock-pme-fr` | angle **stock** (le plus demandé en Tunisie d'après Google Trends) : un article par module (stock, facturation, achats, paie) |
| Stock et gestion : `/products` | fr, en | `inventory-management-erp` (en), `logiciel-gestion-de-stock-fr` | version espagnole de l'article sur le stock |
| ERP open source : `/en/blog/best-open-source-erp` | en | aucun autre article ne traite directement l'open source ; `best-erp-software` (inclut Odoo et ERPNext) et `erp-for-startups` (inclut Odoo) s'en approchent | clarifier dans l'article la différence « gratuit en ligne » et « open source » (Inovexa n'est pas open source) ; c'est la plus forte demande observée |
| Alternatives et comparaisons : `/en/blog/netsuite-alternatives`, `/en/blog/best-erp-software` | en | `top-erp-france`, `top-erp-spain`, `top-erp-tunisia`, `top-erp-uk` | comparaisons factuelles datées, avec sources, **sans** page sur un concurrent précis tant que ses données ne sont pas vérifiées |
| Afrique du Nord et Méditerranée : `/markets/north-africa` | fr, en | `cloud-erp-africa`, `erp-manufacturing-africa`, `mediterranean-sme-erp`, `tunisia-textile-erp` | un article en français sur le Maroc et l'Algérie *si* des faits locaux vérifiés existent (devise, langue, comptabilité) |
| Golfe : `/en/markets/gulf` | en | `cloud-erp-security`, `erp-implementation-guide` (les deux articles liés par la page de marché) | rien tant que les faits locaux (devise unique par compte, pas de ZATCA) ne sont pas formulés honnêtement ; `multi-currency-erp` dit honnêtement qu'Inovexa n'est pas multi-devise : à ne pas faire pilier du Golfe |
| Espagne et Amérique latine : `/es`, `/es/markets/south-america` | es | `top-erp-spain-es`, `top-erp-france-es`, `top-erp-tunisia-es`, `top-erp-uk-es` + les articles « Actualité ERP » traduits | « ERP gratuito para pymes » : article d'entrée (concurrence relevée : Holded, Flowlu, comparateurs) |
| IA et ERP : `/en/blog/ai-erp-2026` | en, fr, es | `agentic-erp-2026`, `ai-finance-erp`, `ai-hr-erp`, `erp-news-*` | **ne pas viser** : demande non prouvée pour le site et sujet très concurrentiel ; sert de preuve d'expertise, pas de levier |

## 4. Priorités de rédaction (12 semaines)

Chaque ligne suppose qu'un fait vérifié existe ou sera vérifié avant écriture.

| Semaines | Livrable | Langue | Preuve de la demande | Page cible |
|---|---|---|---|---|
| 1–2 | Relire le titre et l'extrait de `/en/blog/top-erp-france` (« best erp in france » : position 2,5, 0 clic) et de `/en/blog/best-open-source-erp` (explication open source / gratuit) | en | Search Console | articles existants |
| 1–2 | Faire relire par une personne qui lit l'espagnol les titres et descriptions des pages métier et marché en espagnol | es | — | pages existantes |
| 3–4 | « ERP gratuit : ce qui est inclus » | fr | résultats relevés : Appvizer, Capterra, Odoo | `/` |
| 3–4 | « ERP gratuito para pymes : qué incluye » | es | résultats relevés : Holded, Flowlu | `/es` |
| 5–6 | Série stock : « gestion de stock : les 5 erreurs », « inventaire : méthode » | fr | Trends Tunisie : 100 | `/blog/logiciel-gestion-de-stock-fr` |
| 7–8 | Un article par module sur des fonctions vérifiées (facturation, achats, paie CNSS Tunisie) | fr | hypothèse : à valider par la Search Console | `/products` |
| 9–10 | Traduire en anglais les articles français sur le stock et les achats, utiles hors de Tunisie (pas celui d'El Fatoora, propre à la Tunisie), selon la Search Console | en | à mesurer | — |
| 11–12 | Mettre à jour les articles qui ont reçu des impressions et les republier avec `modified` vrai | fr, en, es | Search Console | articles existants |

## 5. Mesure

| Question | Outil | Fréquence |
|---|---|---|
| Quelles pages gagnent ou perdent des impressions ? | Search Console, comparer 28 jours à 28 jours | toutes les 4 semaines |
| Quelles requêtes sont en 8ᵉ à 20ᵉ position (marge de progression) ? | Search Console, filtre par position | idem |
| Quelles pages convertissent vers l'inscription ? | Google Analytics 4 (à connecter) | idem |
| Quel contenu est cité par les IA ? | Search Console (impressions « IA générative » du connecteur) | idem |

Aucun objectif de trafic n'est donné : la base de mesure (46 clics en 30 jours, domaine sans autorité) ne permet pas de le fixer honnêtement.
