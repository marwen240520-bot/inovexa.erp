# COMPETITOR_ANALYSIS — qui occupe les résultats, et ce que le site peut honnêtement revendiquer

## 1. Ce qui est mesuré et ce qui ne l'est pas

| Donnée | Disponible ? | Source |
|---|---|---|
| Domain Rating de chaque domaine | **Oui, réel** (25 décembre 2026) | Ahrefs, outil gratuit |
| Qui apparaît dans les résultats pour une requête | Oui, indicatif | recherche web (outil américain, **non localisé**) |
| Trafic estimé, mots-clés classés, liens entrants détaillés, pages les plus visitées d'un concurrent | **Non** | Ahrefs payant et Semrush (0 unité d'API) requis |
| Prix des concurrents | Seulement ce que leurs pages publiques annoncent, avec la date | à re-vérifier avant toute publication |

Aucune estimation de trafic, aucun nombre de mots-clés et aucun prix n'est inventé ici.

## 2. Autorité mesurée (Domain Rating Ahrefs, 0 à 100)

| Domaine | DR | Rôle observé |
|---|---:|---|
| inovexa-erp.com (et www) | **0** | le site |
| branex.ae | 59 | classement « Top 15 ERP Dubai » |
| kolonell.com | 63 | ERP tunisien, blog sur le stock |
| facturascripts.com | 65 | ERP libre espagnol |
| daftra.com | 67 | ERP cloud (Arabie saoudite, Égypte) |
| appvizer.fr | 72 | comparateur |
| holded.com | 76 | ERP espagnol |
| flowlu.com | 77 | ERP cloud gratuit |
| acumatica.com | 77 | ERP cloud |
| erpnext.com, dolibarr.org | 78 | ERP libres |
| tallysolutions.com | 79 | ERP comptable très recherché au Moyen-Orient |
| frappe.io | 83 | éditeur d'ERPNext |
| getapp.com | 86 | comparateur |
| netsuite.com | 88 | éditeur |
| sage.com | 89 | éditeur |
| sap.com | 91 | éditeur |
| capterra.com, g2.com | 91 | comparateurs |
| zoho.com | 92 | éditeur |
| odoo.com, sourceforge.net | 93 | éditeur / annuaire |
| dynamics.microsoft.com | 96 | éditeur |

(`odoo.tn` et `sage.tn` ont aussi été interrogés : DR 0, c'est-à-dire aucune autorité mesurée ; ils ne sont pas retenus comme concurrents.)

**Lecture** : l'écart d'autorité est de 59 à 96 points. Se mesurer à ces domaines sur les requêtes génériques (« erp », « best erp ») n'est pas réaliste à court terme ; le plan ([CONTENT_STRATEGY.md](CONTENT_STRATEGY.md)) vise les requêtes où le site est déjà dans les 15 premiers résultats et des angles que l'écart d'autorité n'interdit pas (marque, gratuité en ligne, stock en Tunisie).

## 3. Concurrents par marché (résultats relevés, non localisés)

| Marché | Requête observée | Acteurs en tête |
|---|---|---|
| Tunisie | « logiciel ERP Tunisie PME » | Sage (version marocaine), partenaires Odoo (Sys-Expert Technology, partenaire officiel en Tunisie), Capterra FR, Appvizer, comparateurs d'outils |
| Tunisie | « logiciel gestion de stock Tunisie » | Kolonell (blog, prix annoncés de 40 à 180 TND par mois), partenaires Odoo, Sage Maroc |
| Tunisie | « swifto erp » | Swifto : ERP cloud tunisien, fiche GetApp « à partir de 59,9 TND par mois » ; applications CRM, vendeur, caisse en ligne et hors ligne ; interface arabe, anglais, français |
| Tunisie | autres | SMOFT ERP (jeune ERP cloud tunisien à IA), WinTask ERP, Swiver (facturation électronique agréée, septembre 2026), SAP Business One |
| Maroc | « ERP Maroc » | Sage (fr-ma), partenaires Odoo (Binteg, Eezee), AY Automate (guide, novembre 2026), Dolibarr |
| Émirats | « ERP software Dubai » | Branex (« Top 15 », avril 2026), TallyPrime (MENA), Sage (AE), Odoo, Juntrax, StackFX, Clutch |
| Arabie saoudite | « ERP software Saudi Arabia » | ERPNext (page dédiée), Tally MENA, Qeemah (ZATCA phase 2), Daftra, Seidor, Maqder, Juleb |
| Monde (EN) | « free ERP software small business » | Flowlu, SourceForge, ERPNext/Frappe, MRPeasy, G2, Softwaresuggest |
| France (FR) | « ERP gratuit en ligne » | Appvizer, Capterra FR, Odoo (une application gratuite), La Fabrique du Net, Dolibarr, ERPNext |
| Espagne (ES) | « ERP gratuito para pymes » | Holded, Capterra ES, Flowlu ES, Geekflare ES, Appvizer ES, softwaredoit.es, Listicler |

Ces listes sont des **photographies** d'un jour, depuis un outil non localisé : elles ne disent ni la position du site, ni celle d'un concurrent dans un pays donné.

## 4. Ce que le site peut revendiquer, parce que c'est vérifié

| Revendication | Vérifiée dans | Comparaison honnête |
|---|---|---|
| Gratuit, sans carte bancaire, sans formule, utilisateurs illimités | code et `docs/SEO-AFFIRMATIONS-A-VALIDER.md` | Swifto, Kolonell et Odoo annoncent des prix ou des formules ; Flowlu annonce un niveau gratuit |
| 100 % en ligne, 20 modules, 19 éditions par métier | `frontend/lib/catalog.ts`, `frontend/lib/editions.ts` | à comparer module par module, avec sources |
| Interface en français, anglais, espagnol | code | Swifto annonce aussi l'arabe : **ne pas prétendre être « multilingue » sans préciser les trois langues** |
| Isolation des données par société, journal d'audit, double authentification, permissions par membre | code, `docs/RLS.md` | — |
| Paie CNSS et IRPP pour la Tunisie | code | spécifique à la Tunisie |

**À ne pas revendiquer** (non vérifié ou faux) : open source (le produit n'est pas open source), conformité El Fatoora (export TEIF non signé), ZATCA, multi-société et multi-devise dans un même compte, déploiement sur site, réseau de revendeurs, avis ou notes.

## 5. Écarts et opportunités

| Constat | Opportunité | Risque |
|---|---|---|
| La plupart des concurrents locaux affichent un prix mensuel ; le site est gratuit | message « gratuit en ligne » (déjà en titre) | ne pas dénigrer ; ne citer un prix concurrent qu'avec source et date |
| Les comparateurs (Capterra, Appvizer, GetApp, G2, SourceForge) occupent les premières places des requêtes « gratuit » | y être référencé produit des liens et des visites qualifiées ([BACKLINK_STRATEGY.md](BACKLINK_STRATEGY.md)) | ne publier que de vrais éléments ; pas d'avis acheté |
| Swifto est en hausse en Tunisie | veille ; une comparaison factuelle datée pourrait être utile | ne rien affirmer sur ses fonctions sans vérification |
| L'écart d'autorité empêche de contester « erp » ou « best erp » | viser les requêtes déjà en position 6–15 | — |

## 6. Pour aller plus loin (avec des outils payants ou des accès)

1. Semrush (unités d'API) : « Domain overview », « Organic research » et « Competitors » sur 8 concurrents locaux, pour trafic et mots-clés réels.
2. Ahrefs payant : Site Explorer (liens entrants) pour construire la liste de sites qui pointent vers Odoo, Sage, Kolonell et Swifto et pas vers Inovexa.
3. Suivi de positions par pays pour les 20 mots-clés P1 et P2.
