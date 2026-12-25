# Pages « pays et régions » (v16)

Demande : que le site parle aux entreprises de la **Tunisie, de l'Afrique du Nord, des pays du Golfe, du Moyen-Orient, de l'Europe et de l'Amérique du Sud**. La v16 ajoute
**six pages** (`/markets/<région>`) et une page d'ensemble (`/markets`), chacune dans les trois langues du site : 7 × 3 = **21 adresses**, toutes dans le plan du site.
Ce document explique comment elles sont faites, **ce qu'elles affirment et pourquoi c'est vrai**, ce qu'elles ne promettent pas, et comment les faire évoluer.
Voir aussi `docs/SEO.md` (§15 à §19) et `docs/SEO-AFFIRMATIONS-A-VALIDER.md`.

## 1. Le principe : dire d'abord ce qui marche, puis ce qui ne marche pas

Inovexa ERP est gratuit et 100 % en ligne : une société de n'importe quel pays peut ouvrir un compte, choisir **sa devise**, **ses taux de TVA** et **son identifiant fiscal**. Mais seule la
Tunisie a des règles intégrées (TVA 0 / 7 / 13 / 19 %, timbre, retenue à la source, fichier TEIF d'El Fatoora, paie CNSS et IRPP). Ailleurs, il n'y a **ni paie, ni facture électronique officielle,
ni plan comptable national, ni interface en arabe**.

Une page qui promettrait « ERP pour l'Arabie saoudite » sans le dire ferait perdre un visiteur qui découvre ensuite qu'il n'y a ni arabe ni ZATCA, et un moteur de recherche
finit par le voir (retours rapides, avis). Chaque page contient donc : les **réglages du pays** (ce qu'on peut saisir), **ce qu'Inovexa gère**, **ce qu'il ne fait pas** (en toutes lettres, avec le mot « Pas de… »)
et une foire aux questions dont les réponses sont franches (« Non : il ne produit ni la facture XML signée ni le QR code exigés par ZATCA »).

## 2. Les six pages

| Adresse (français) | Pays cités | Devises citées | Secteurs mis en avant | Articles liés |
|---|---|---|---|---|
| `/markets/tunisia` | Tunisie | TND | textile, agroalimentaire, commerce, hôtellerie, industrie, services | `top-erp-tunisia`, `tunisia-textile-erp` |
| `/markets/north-africa` | Maroc, Algérie, Libye, Égypte | MAD, DZD, EGP, LYD | gros, agroalimentaire, BTP, commerce, logistique, textile | `cloud-erp-africa`, `erp-manufacturing-africa` |
| `/markets/gulf` | Arabie saoudite, Émirats, Qatar, Koweït, Bahreïn, Oman | SAR, AED, QAR, KWD, BHD, OMR | BTP, hôtellerie, immobilier, logistique, commerce, restauration | `cloud-erp-security`, `erp-implementation-guide` |
| `/markets/middle-east` | Jordanie, Liban, Irak, Turquie | JOD, IQD, LBP, TRY | gros, commerce, santé, services, logistique, associations | `erp-small-business`, `how-to-choose-erp` |
| `/markets/europe` | France, Espagne, Italie, Portugal, Allemagne, Belgique, Royaume-Uni, Suisse | EUR, GBP, CHF | services, commerce, restauration, immobilier, vente en ligne, industrie | `top-erp-france`, `top-erp-spain`, `top-erp-uk` |
| `/markets/south-america` | Argentine, Chili, Colombie, Pérou, Uruguay, Équateur, Paraguay, Bolivie | ARS, CLP, COP, PEN, UYU, USD | commerce, agroalimentaire, restauration, services, vente en ligne, éducation | `erp-for-startups`, `digital-transformation-sme` |

`/markets` liste les six régions. Les pages anglaises et espagnoles sont à `/en/markets/<région>` et `/es/markets/<région>` ; une région inconnue répond **404** (décidé dans `proxy.ts`, comme les secteurs).
Titre ≤ 60 caractères et description ≤ 160 : vérifié par `tests/site-markets.test.ts` dans les trois langues.

Chaque page : fil d'Ariane, un seul `<h1>` (« ERP pour le Golfe : Arabie saoudite, Émirats, Qatar, Koweït, Bahreïn, Oman »), un bouton « Créer mon compte gratuit », le tableau « Réglages du pays » (devise, TVA, identifiant fiscal, langues),
« Ce qu'Inovexa gère », « Ce qu'Inovexa ne fait pas (encore) », six éditions de secteur utiles dans la région, quatre questions fréquentes, deux ou trois articles, les cinq autres régions.
Données structurées : `WebPage`, `BreadcrumbList`, `SoftwareApplication` (fonctions = la liste « ce qu'Inovexa gère »), `FAQPage` (les mêmes questions que la page). Google a restreint l'affichage enrichi des questions
fréquentes à quelques sites officiels (annonce d'août 2023) : le balisage reste valide et cohérent avec la page, mais **n'attendez pas d'extrait enrichi** ; à contrôler dans le test des résultats enrichis.

## 3. Ce que chaque affirmation repose sur

| Ce que la page dit | Où c'est prouvé dans le dépôt |
|---|---|
| La société choisit sa devise ; deux décimales par défaut, trois pour BHD, IQD, JOD, KWD, LYD, OMR, TND ; aucune pour CLP et PYG | `backend/src/common/countries.ts` (`THREE_DECIMALS`, `ZERO_DECIMALS`, devises connues), `frontend/lib/company-profile.ts` (0 à 4 décimales), `docs/INTERNATIONAL.md` |
| Le montant en toutes lettres des PDF est géré pour certaines devises seulement | `backend/src/common/number-words.ts` ; la liste de chaque page est celle que le code connaît |
| Liste de TVA libre, jusqu'à 20 taux | `backend/src/common/fiscal.ts` (`parseVatRates` : « Vingt taux de TVA au maximum ») |
| Identifiant fiscal libre de 3 à 40 caractères hors Tunisie | `backend/src/common/fiscal.ts` (`validateTaxId` → `foreignTaxId`), `@MaxLength(40)` dans les DTO |
| Matricule fiscal tunisien contrôlé (ou CIN à huit chiffres) | `validateTaxId` |
| TVA tunisienne 0 / 7 / 13 / 19 %, timbre, retenue à la source | `fiscal.ts` (`vatRatesFor`), `company.entity.ts`, `client.entity.ts`, `supplier.entity.ts` |
| Fichier TEIF 1.8.8 d'El Fatoora ; signature et envoi sur la plateforme de TTN | `teif.service.ts`, `docs/EL-FATOORA.md` |
| Paie CNSS et IRPP **uniquement** pour la Tunisie | module `hr` (aucun autre pack pour d'autres pays) |
| Interface en français, anglais, espagnol ; pas d'arabe, pas de droite à gauche ; PDF en caractères latins avec libellés en français | `frontend/lib/i18n.ts`, `docs/INTERNATIONAL.md` |
| Une seule devise par société, aucun taux de change | modèle de société (une devise) ; pas de table de taux dans le code |
| Utilisateurs illimités, gratuit, sans carte bancaire | `docs/SAAS-API.md` (« ni essai, ni formule, ni abonnement, ni paiement »), `GET /public/config` (`free: true`) |

**Faits externes** (les taux de TVA du Golfe, par exemple) : ils portent la mention « à valider avec votre conseil fiscal » et sont datés « décembre 2026 ». Voir `SEO-AFFIRMATIONS-A-VALIDER.md` §5, point 9.

## 4. Ce que les pages ne promettent pas (et le disent)

Pas de **facturation électronique officielle** hors Tunisie (ZATCA en Arabie saoudite, e-Fatura en Turquie, Factur-X ou XRechnung en Europe, DTE au Chili, DIAN en Colombie, NF-e au Brésil…) ;
pas de **paie** hors Tunisie ; pas de **plan comptable national** ; pas de **TVA intracommunautaire** (autoliquidation) ; pas d'**arabe**, de turc, d'allemand, d'italien ni de portugais ; pas de **taux de change** ni de factures
en devise étrangère ; Inovexa n'est **pas open source** et ne s'installe pas sur un serveur. **Aucun nom de client, de partenaire ni de revendeur local n'est cité** : il n'y en a aucun dans le dépôt.

## 5. Mots-clés et intentions

| Intention de recherche | Page qui y répond |
|---|---|
| « ERP Tunisie », « logiciel de gestion Tunisie », « ERP gratuit Tunisie » | accueil, `/markets/tunisia`, `/blog/top-erp-tunisia-fr` |
| « prix ERP Tunisie » | `/blog/prix-erp-tunisie-fr` |
| « comment choisir un ERP PME Tunisie » | `/blog/comment-choisir-un-erp-pme-tunisie-fr` |
| « facture électronique El Fatoora ERP » | `/blog/el-fatoora-facture-electronique-erp-fr` |
| « logiciel de gestion de stock », « éviter la rupture de stock » | `/blog/logiciel-gestion-de-stock-fr`, `/blog/eviter-rupture-surstock-pme-fr`, secteurs Commerce et Gros |
| « gestion des achats fournisseurs » | `/blog/gestion-achats-fournisseurs-fr` |
| « ERP cloud ou sur site » | `/blog/erp-cloud-ou-sur-site-fr` |
| « ERP Maroc / Algérie / Égypte » | `/markets/north-africa` |
| « ERP Arabie saoudite / Émirats / Golfe » | `/markets/gulf` |
| « ERP Jordanie / Liban / Turquie » | `/markets/middle-east` |
| « ERP France / Espagne / Europe » | `/markets/europe`, `top-erp-france`, `top-erp-spain`, `top-erp-uk` |
| « ERP Chili / Colombie / Amérique du Sud », « ERP en español » | `/markets/south-america`, `/es/markets/south-america` |
| « ERP pour <métier> » (19 métiers) | `/sectors/<code>` |
| « best open source ERP » (page déjà vue en Search Console) | `/en/blog/best-open-source-erp` (ne dit jamais qu'Inovexa est open source) |

**Limite à connaître.** Les recherches des pays arabophones (Golfe, Moyen-Orient, Afrique du Nord) se font très souvent en **arabe** ; le site n'a pas d'arabe, et ces pages sont écrites en français, en anglais
et en espagnol : elles visent les professionnels qui cherchent dans ces langues. Une version arabe suppose de décider d'une phase à part (traductions, écriture de droite à gauche, polices et PDF en arabe : rien de cela
n'existe aujourd'hui) ; je ne l'ai pas simulée avec des pages qui n'auraient d'arabe que le titre.

## 6. Maillage

- Pied de page : colonne « Pays et régions » (six liens + toutes les régions) dans les trois langues (`components/site/SiteFooter.tsx`, `nav.markets` et `footer.markets` dans `content/site/i18n/*.json`).
- Chaque **article** se termine par « Pour aller plus loin » : **deux régions et deux secteurs** choisis selon son thème (`lib/site/clusters.ts`, `components/site/PostNextSteps.tsx`) ; neuf thèmes : Tunisie, Europe, choisir un ERP,
  stock et achats, fabrication, IA, cloud, croissance, finance et RH. Le thème de chaque article est fixé dans `POST_CLUSTER` (le test échoue si un article n'en a pas).
- Chaque page région renvoie vers ses articles, ses secteurs et les cinq autres régions ; la page d'ensemble renvoie vers les six.

## 7. Ajouter ou modifier une région

1. Un nouveau code : `lib/site/marketCodes.ts` (`MARKET_CODES`, `MARKET_NAMES`) et un fichier `content/site/markets/<code>.json` sur le modèle des six autres (`code`, `currencies`, `sectors`, `articles`, puis `fr`, `en`, `es` avec
   `name`, `countries`, `summary`, `seoTitle`, `seoDescription`, `h1`, `lead`, `setup`, `can`, `cannot`, `faq`).
2. L'adresse, la réécriture, l'adresse connue du proxy, le plan du site et le pied de page lisent déjà la liste : rien d'autre à brancher. Lancer `npx vitest run tests/site-markets.test.ts tests/site-claims.test.ts tests/site-seo.test.ts`.
3. **Écrire d'abord les limites** : pour chaque fonction annoncée, citer le fichier du dépôt qui la prouve (§3). Le test `site-claims.test.ts` refuse les formulations déjà fausses connues (« 12 pays », « 180 devises », « français et arabe »…).

## 8. Tests

`frontend/tests/site-markets.test.ts` (14 tests : six codes et noms identiques à `MARKET_NAMES` ; devises, éditions et articles qui existent ; titres ≤ 60 et descriptions de 110 à 160 dans les trois langues ; chaque page est unique d'une région à l'autre ;
limites dites sans détour ; aucune promesse inventée ; décimales cohérentes avec `docs/INTERNATIONAL.md` ; TVA du Golfe « à valider » ; adresses, 404 d'une région inconnue, liens) ·
`frontend/tests/site-claims.test.ts` · `frontend/tests/site-clusters.test.ts` · `frontend/e2e/seo-marches-redirections.spec.ts` (3 langues × 6 régions : `<html lang>`, canonical, hreflang, 404 d'une région inconnue, plan du site).
