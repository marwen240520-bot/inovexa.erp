# Inovexa ERP hors de Tunisie (phase 1)

Une société de n'importe quel pays peut ouvrir un compte et facturer dans **sa devise**, avec **ses taux de TVA** et **son identifiant fiscal**. Ce qui n'existe qu'en Tunisie (timbre, retenue à la source, facture électronique TEIF / El Fatoora) reste réservé aux sociétés tunisiennes. **La paie suit les lois de chaque pays** : elle n'est activée que pour les pays qui ont un *pack de paie* (aujourd'hui la Tunisie : CNSS, IRPP, CSS) ; RH (employés, congés) reste disponible partout. Les sociétés tunisiennes existantes ne changent pas : leur pays vaut `TN`, leur devise `TND`.

## 1. Ce que chaque société règle

À l'inscription (formulaire ou Google), puis dans **Paramètres › Société & fiscalité** :

| Réglage | Champ API | Règle |
|---|---|---|
| Pays | `countryCode` | Code ISO 3166-1 à 2 lettres (250 pays). Défaut `TN`. |
| Devise des comptes | `currency` | Code ISO 4217. **Tunisie : toujours `TND`.** Ailleurs : la devise usuelle du pays est proposée (modifiable). Elle ne peut plus changer dès qu'une pièce **numérotée** existe : une comptabilité se tient dans une seule devise. |
| Taux de TVA | `vatRates` (liste) et `defaultVatRate` | Tunisie, tant que rien n'est réglé : 0, 7, 13 et 19 %. Ailleurs : 0 % ; la société ajoute ses taux (par exemple 5,5 ; 10 ; 20). Le taux par défaut fait toujours partie de la liste. 20 taux au plus, 0 à 100 %, deux décimales. |
| Identifiant fiscal | `taxId` | Tunisie : matricule fiscal contrôlé (ou CIN à 8 chiffres). Ailleurs : format libre de 3 à 40 caractères (lettres, chiffres, espace, point, tiret, barre oblique) : n° de TVA, SIREN, ICE, NIF, EIN… |
| Téléphone | `phone` | Tunisie : 8 chiffres acceptés. Ailleurs : **avec l'indicatif du pays** (`+33 6 12 34 56 78`). |
| Langue des documents PDF | `documentLanguage` | `fr` (défaut), `en` ou `es`. Règle les libellés imprimés des devis, bons, factures et avoirs (titres, colonnes, totaux, TVA, échéances, mentions) ; s'applique aussi au PDF joint aux e-mails. Le client de l'API peut en demander une autre à chaque téléchargement : `GET /documents/:id/pdf?lang=fr|en|es` (autre valeur : 400 « Langue du PDF inconnue : choisissez fr, en ou es. »). À l'inscription par l'assistant de configuration, une société hors Tunisie reçoit la langue d'interface choisie ; une société tunisienne reste en français. |
| Fuseau horaire | `timezone` | Nom IANA (`Africa/Tunis`, `Asia/Dubai`…). Vide ou `null` = **automatique** : le fuseau du pays (Tunisie : `Africa/Tunis`). Il décide de la date « du jour » donnée par défaut aux factures, règlements, dépenses, tickets de caisse… : à Tunis, entre minuit et 1 h du matin, une facture n'est plus datée de la veille. Voir [DATES-FUSEAUX.md](DATES-FUSEAUX.md). |

Changer le pays d'une société existante : l'identifiant fiscal déjà enregistré doit rester valable dans le nouveau pays (sinon le serveur demande de le corriger en même temps). Passer à la Tunisie impose le dinar.

## 2. Décimales et arrondis

Les montants sont calculés en **unités mineures entières** (millimes, centimes…), arrondis **par pièce** à la précision de la devise :

- 3 décimales : TND, KWD, BHD, OMR, JOD, IQD, LYD ;
- 0 décimale : JPY, KRW, VND, CLP, ISK, PYG, RWF, UGX, XOF, XAF et autres ;
- 2 décimales : toutes les autres (EUR, USD, GBP, MAD…).

Les règlements sont arrondis de la même façon : un solde ne dérive jamais d'un centime. Le montant en toutes lettres des PDF est géré pour le dinar tunisien et 18 autres devises (EUR, USD, CAD, AUD, GBP, CHF, MAD, DZD, LYD, EGP, SAR, AED, QAR, KWD, JPY, CNY, TRY, XOF, XAF) ; pour les autres devises, la phrase est omise.

## 3. Ce qui reste propre à la Tunisie

`localFeatures(pays)` (`backend/src/common/countries.ts`) décide, côté serveur et côté interface :

| Fonction | Hors Tunisie |
|---|---|
| Droit de timbre sur les factures | jamais appliqué ; champ masqué |
| Retenue à la source (taux client, seuil) | jamais appliquée ; champs masqués |
| Facture électronique TEIF / El Fatoora | refusée par l'API (400, message explicite) ; carte et badges masqués |
| Paie (pack Tunisie : CNSS, IRPP, CSS) et n° CNSS employeur | pays sans pack de paie : génération des bulletins et réglages de paie refusés par l'API (400, « pas encore disponible pour le pays de cette société ») ; onglets « Bulletins de paie » et « Paramètres de paie » masqués ; fiches employés et **congés** restent disponibles |

## 4. API

- `GET /company/profile` → `{ countryCode, countryName, currency, currencyDecimals, defaultVatRate, vatRates, taxIdLabel, timeZone, features: { stampDuty, withholding, teif, payroll } }`. L'interface le charge à la connexion et s'y adapte (`frontend/lib/company-profile.ts`).
- `GET /company` et `PUT /company` renvoient aussi `profile`. `PUT /company` accepte `countryCode`, `currency`, `vatRates`, `defaultVatRate`, `timezone` (nom IANA, vide = automatique ; autre valeur : 400) et `documentLanguage` (`fr`, `en`, `es` ; autre valeur : 400 « Langue des documents invalide : choisissez fr, en ou es. »). `profile` contient `documentLanguage`.
- `GET /documents/:id/pdf?lang=fr|en|es` : PDF dans la langue demandée ; sans `lang`, la langue des documents de la société.
- `GET /documents/meta` → `vatRates` de la société, `withholdingPresets` (vide hors Tunisie) et `features`.
- `POST /auth/register`, `/auth/google` : `countryCode?`, `currency?`.

Migration : `1795720187386-CompanyCountry` (colonnes `companies.countryCode` — défaut `TN` — et `companies.vatRates`). Elle s'applique toute seule au démarrage de l'API.

Migration : `1797800000000-CompanyTimezone` (colonne `companies.timezone varchar(64) NULL` : vide = automatique, le fuseau du pays ; sociétés existantes inchangées ; `down` ne retire que la colonne).

Migration : `1797700000000-DocumentLanguage` (colonne `companies.documentLanguage varchar(2) NOT NULL DEFAULT 'fr'` et contrainte `CHK_companies_documentLanguage` : `fr`, `en` ou `es`). Les sociétés existantes restent en français ; `down` retire la contrainte puis la colonne. Libellés : `backend/src/modules/documents/pdf-labels.ts` (`PDF_LABELS`, `resolveDocLang`) ; dessin : `document-pdf.service.ts`. Tests : `backend/test/unit/pdf-labels.spec.ts`, `backend/test/e2e/pdf-language.e2e.js`, `account-setup.e2e.js` (§ 4c), `frontend/tests/company-profile.test.ts`.

## 5. Limites connues (à lire avant de vendre à l'étranger)

- **Le plan comptable reste tunisien** : les codes de comptes par défaut sont indicatifs et modifiables (`company.accountMap`), mais aucun plan national n'est fourni pour un autre pays. Un comptable local doit les adapter.
- **Pas de multi-devises** : une société = une devise, sans taux de change ; les factures en devise étrangère d'une société ne sont pas prévues.
- **PDF** : libellés en français (défaut), en anglais ou en espagnol, au choix de chaque société (voir § 1) et à chaque téléchargement ; caractères latins uniquement (pas de PDF en arabe, chinois, cyrillique…). Le montant en toutes lettres n'est imprimé que dans les PDF en français ; les textes saisis par la société (désignations, notes, pied de page) ne sont jamais traduits.
- **Aucune règle fiscale locale** au-delà de la TVA en liste libre : pas de TVA intracommunautaire (autoliquidation), pas de taxe de vente par État, pas de facturation électronique étrangère (Factur-X, XRechnung, SDI, FatturaPA…).
- **Inovexa ERP est gratuit et 100 % en ligne**, dans tous les pays : aucun abonnement, aucun paiement, aucune devise ni TVA d'abonnement à gérer.
- **Suggestions de produits par secteur** : leurs prix de départ sont en dinars ; une société étrangère les corrige à la main.
- **TEIF, timbre, retenue** : Tunisie uniquement, voir § 3.
- **Paie** : un pack par pays dans `PAYROLL_PACKS` (`backend/src/common/countries.ts`) ; `localFeatures(pays).payroll` vaut `hasPayrollPack(pays)`. Ajouter un pays = ajouter son pack (cotisations sociales et impôt sur le salaire **vérifiés auprès des textes du pays**, jamais approximés : un bulletin faux est pire qu'un bulletin absent), puis son calcul dans le module RH. Aujourd'hui seul `TN` existe.

## 6. Suite possible

1. **Packs pays** : taux de TVA usuels, format de l'identifiant fiscal, plan comptable, mentions légales et **pack de paie** (cotisations sociales, impôt sur le salaire) de quelques pays (France, Maroc, Algérie, Espagne…).
2. **Devises multiples et taux de change** (factures en devise étrangère, écarts de change), puis facturation électronique étrangère.
3. **Prestations de l'éditeur** (mise en service, formation, reprise de données) proposées à part, si besoin, dans la devise du client — l'ERP lui-même reste gratuit.
