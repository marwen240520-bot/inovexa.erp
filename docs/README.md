# Documentation d'Inovexa ERP

## Développer
- [developer-guide.md](developer-guide.md) — installation locale, commandes, règles du projet, pull requests, protection de `main`.
- [../CONTRIBUTING.md](../CONTRIBUTING.md) — l'essentiel avant d'ouvrir une pull request.
- [SAAS-API.md](SAAS-API.md) — routes de la couche SaaS : authentification, compte, équipe, agenda, administration de la plateforme.
- [CONFIGURATION-COMPTE.md](CONFIGURATION-COMPTE.md) — inscription allégée et assistant de configuration du compte (profil, société, secteur), icônes de secteurs de l'accueil.
- [TABLEAU-DE-BORD.md](TABLEAU-DE-BORD.md) — tableau de bord unique (général + métier + indicateurs et graphiques de chaque module ouvert) : contenu, catalogue des 79 indicateurs et des 25 graphiques, règles de calcul, routes `/home/*`, mesures.
- [GUIDE-DEMARRAGE.md](GUIDE-DEMARRAGE.md) — guide « Bien démarrer avec Inovexa ERP » 100 % dynamique (v13) : six tâches choisies parmi les modules ouverts, complétées par les modules du métier ; règles, `GET/PATCH /onboarding?v=2`, tests, décisions à valider.
- [ACCUEIL-BUREAU.md](ACCUEIL-BUREAU.md) — barre latérale repliée (la grille « Vos modules » de la v8 et la rubrique « Votre métier » du menu sont retirées depuis la v11).
- [MOBILE.md](MOBILE.md) — version téléphone de toutes les pages : audit, couche commune `mobile.css`, tableaux en cartes, tiroir « Plus », vérifications.
- [SEO.md](SEO.md) — référencement du site public (v15 à v18) : hôte unique `www`, une adresse par langue (`/`, `/en`, `/es`), vrais 404 et 308, anciennes adresses `.html` en 301, titres et descriptions, données structurées, pages de secteur au contenu propre, pages de marché, blog en thèmes, page Produits allégée, plan du site (191 adresses depuis la v18, 173 avant), vérifications, actions de votre côté et décisions à valider.
- [SEO-MARCHES.md](SEO-MARCHES.md) — pages « pays et régions » (Tunisie, Afrique du Nord, Golfe, Moyen-Orient, Europe, Amérique du Sud) : ce qui est couvert et ce qui ne l'est pas, preuve dans le code de chaque phrase, mots-clés visés, accueil adapté au pays du visiteur, articles traduits, comment ajouter une région.
- [seo-rapports/README.md](seo-rapports/README.md) — référencement mondial (v17, mesuré sur 173 adresses ; le plan du site en compte 191 depuis la v18) : audit réel de 173 adresses, 14 rapports (audit, mots-clés, indexation, contenu, concurrents, langues et pays, hreflang, liens, Core Web Vitals, réponses IA), 17 fichiers de données, outil `npm run seo:audit`.
- [SEO-AFFIRMATIONS-A-VALIDER.md](SEO-AFFIRMATIONS-A-VALIDER.md) — ce que le site public peut affirmer (faits vérifiés dans le code), ce qui a été retiré (avant / après), le test qui l'interdit, et les points que vous devez valider.

## Sécurité
- [../SECURITY.md](../SECURITY.md) — signaler une faille, ce qui est en place, en cas de fuite de secret.
- [RLS.md](RLS.md) — cloisonnement par société dans PostgreSQL (Row-Level Security), rôle de connexion de l'API.
- [SESSION-COOKIE.md](SESSION-COOKIE.md) — session par cookie HttpOnly, domaine de l'API, rafraîchissement.

## Exploiter
- [MISE-EN-PRODUCTION.md](MISE-EN-PRODUCTION.md) — environnements, variables, ordre de mise en production, retour arrière.
- [OPERATIONS.md](OPERATIONS.md) — Docker, migrations, sauvegardes, secrets.
- [REPRISE-SINISTRE.md](REPRISE-SINISTRE.md) — plan de reprise après sinistre.

## Métier et conformité
- [ERP-PRO.md](ERP-PRO.md) — fonctionnalités « ERP professionnel » et règles métier.
- [EL-FATOORA.md](EL-FATOORA.md) — facture électronique tunisienne (TEIF, TTN).
- [INTERNATIONAL.md](INTERNATIONAL.md) — sociétés hors de Tunisie : devises, TVA, identifiants fiscaux, langue des documents PDF (français, anglais, espagnol).
- [DATES-FUSEAUX.md](DATES-FUSEAUX.md) — la date « du jour » est celle de la société (fuseau horaire par société, automatique selon le pays) : ce qui en dépend, comment le calculer dans le code, limites connues et tests (v18.6).
- [ANALYTICS.md](ANALYTICS.md) — mesure d'audience Google Analytics 4 du site public (éteinte tant que l'identifiant n'est pas fourni) : accord préalable, ce qui est chargé, comment l'allumer et la vérifier.
- [VALIDATION-PAIE-COMPTA.md](VALIDATION-PAIE-COMPTA.md) — dossier de validation de la paie et de la comptabilité.
- [CONFORMITE.md](CONFORMITE.md) — ce qui reste à faire par des tiers.
- [user-guide.md](user-guide.md) — guide d'utilisation.

## Suivi
- [FEUILLE-DE-ROUTE-10-SUR-10.md](FEUILLE-DE-ROUTE-10-SUR-10.md) — état d'avancement du durcissement.
- [../CHANGELOG.md](../CHANGELOG.md) — journal des modifications.
