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
finit par le voir (retours rapides, avis). Chaque page contient donc : les **réglages du pays** (ce qu'on peut saisir), **ce qu'Inovexa gère** (uniquement des fonctions qui existent) et une foire aux questions
dont les réponses sont franches (« Non : il ne produit ni la facture XML signée ni le QR code exigés par ZATCA »).

**Le bloc « Ce qu'Inovexa ne fait pas (encore) » n'existe plus** (décision du 29 décembre 2026, v18) : il est retiré des six pages, des trois langues, du composant et de la page `/markets`. Ce qui est devenu vrai est dit dans « Ce qu'Inovexa gère »
(PDF en français, anglais ou espagnol, au choix de chaque société) ; ce qui reste faux (une devise par société, pas de taux de change, pas de facture électronique officielle hors Tunisie, pas d'arabe ni de portugais, pas de paie hors Tunisie, pas de plan
comptable national) **n'est pas promis** et reste dit dans l'introduction de la page et dans les réponses de la foire aux questions.
**Depuis la v18.1** (décision du 29 décembre 2026 au soir), le **résumé** (cartes de `/markets` et de la page Produits) et la **description Google** ne contiennent plus aucune formule de limite (« sans arabe », « pas de ZATCA », « à vérifier »…) : ils disent ce qui existe (devises, TVA, langues de l'interface, modules). Le test `site-markets.test.ts` vérifie les trois points (bloc absent partout ; limites encore dites dans l'introduction et dans les questions ; résumé et description sans formule de limite).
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
« Ce qu'Inovexa gère », six éditions de secteur utiles dans la région, cinq à six questions fréquentes, deux ou trois articles (dans la langue de la page : un article n'existe que dans sa langue), les cinq autres régions.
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
| Interface en français, anglais, espagnol ; pas d'arabe, pas de droite à gauche ; PDF en caractères latins, libellés en français (défaut), anglais ou espagnol au choix de la société et à chaque téléchargement ; montant en lettres en français seulement | `frontend/lib/i18n.ts`, `backend/src/modules/documents/pdf-labels.ts`, `document-pdf.service.ts`, `docs/INTERNATIONAL.md` |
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
- **Articles dans la langue de la page (v18)** : une page région n'affiche que les articles qui existent dans sa langue (`marketArticles` dans `lib/site/markets.ts`). Avant la v18, neuf des dix-huit articles cités n'existaient qu'en anglais : les pages en français et en espagnol en montraient moins. Les neuf (`cloud-erp-africa`, `erp-manufacturing-africa`, `tunisia-textile-erp`, `erp-small-business`, `erp-for-startups`, `cloud-erp-security`, `how-to-choose-erp`, `erp-implementation-guide`, `digital-transformation-sme`) sont traduits en français et en espagnol (`*-fr.json`, `*-es.json`) avec la même structure que l'original ; le test `tests/site-translations.test.ts` le vérifie et compare le nombre d'articles de chaque page région dans les trois langues. Traduire un autre article : voir `docs/SEO.md` §12 (liste des 50 traductions encore manquantes dans le CHANGELOG v18).

## 7. Ajouter ou modifier une région

1. Un nouveau code : `lib/site/marketCodes.ts` (`MARKET_CODES`, `MARKET_NAMES`) et un fichier `content/site/markets/<code>.json` sur le modèle des six autres (`code`, `currencies`, `sectors`, `articles`, puis `fr`, `en`, `es` avec
   `name`, `countries`, `summary`, `seoTitle`, `seoDescription`, `h1`, `lead`, `setup`, `can`, `faq` ; **pas de clé `cannot`** : le test la refuse).
2. L'adresse, la réécriture, l'adresse connue du proxy, le plan du site et le pied de page lisent déjà la liste : rien d'autre à brancher. Lancer `npx vitest run tests/site-markets.test.ts tests/site-claims.test.ts tests/site-seo.test.ts`.
3. **Écrire d'abord les limites, dans la foire aux questions** : pour chaque fonction annoncée, citer le fichier du dépôt qui la prouve (§3). Le test `site-claims.test.ts` refuse les formulations déjà fausses connues (« 12 pays », « 180 devises », « français et arabe »…). Le résumé et la description Google, eux, ne portent pas de formule de limite (v18.1) ; l'introduction garde la limite principale.
4. **Le résumé est recopié dans la page Produits** (`content/site/pages/products.{fr,en,es}.json` : une carte par région, pays et résumé) : le changer aux deux endroits ; le test `site-markets.test.ts` compare les deux et échoue si une copie diverge.

## 8. Tests

`frontend/tests/site-markets.test.ts` (20 tests : six codes et noms identiques à `MARKET_NAMES` ; devises, éditions et articles qui existent ; titres ≤ 60 et descriptions de 110 à 160 dans les trois langues ; chaque page est unique d'une région à l'autre ;
bloc « ce que l'ERP ne fait pas encore » absent partout, limites encore dites dans les questions fréquentes, résumé et description Google sans formule de limite, introduction qui garde la limite principale, page Produits identique aux résumés, langues des PDF dites ; aucune promesse inventée ; décimales cohérentes avec `docs/INTERNATIONAL.md` ; TVA du Golfe « à valider » ; adresses, 404 d'une région inconnue, liens) ·
`frontend/tests/site-claims.test.ts` · `frontend/tests/site-clusters.test.ts` · `frontend/tests/site-translations.test.ts` (3 tests) · `frontend/e2e/seo-marches-redirections.spec.ts` (3 langues × 6 régions : `<html lang>`, canonical, hreflang, 404 d'une région inconnue, plan du site).

## 9. L'accueil parle au pays du visiteur (v18)

Demande du 29 décembre 2026 : « les titres et le H1 de la page d'accueil doivent viser chaque marché » (en Tunisie : ERP gratuit, El Fatoora… ; dans le Golfe : d'autres titres), retirer le **point vert** et son texte, et rendre les textes plus attractifs.

**Ce qui change selon le pays** (adresses `/`, `/en`, `/es`) : le titre de l'onglet (`<title>`, `og:title`, `twitter:title`), la description, le `<h1>`, le sous-titre et les trois puces de confiance. Le reste de la page est identique pour tous.
**Ce qui ne change jamais** : l'adresse, la langue du document, l'adresse canonique, les hreflang. Une seule version de chaque adresse existe pour les moteurs de recherche et pour les caches.

| Pays du visiteur | Texte de l'accueil |
|---|---|
| Tunisie (TN) | « ERP gratuit pour la Tunisie : intelligent, efficace et centralisé » |
| Maroc, Algérie, Libye, Égypte (MA, DZ, LY, EG) | « ERP gratuit pour l'Afrique du Nord : votre devise et vos taux de TVA » |
| Arabie saoudite, Émirats, Qatar, Koweït, Bahreïn, Oman (SA, AE, QA, KW, BH, OM) | « ERP gratuit pour le Golfe : gérez toute l'entreprise, en équipe » |
| Jordanie, Liban, Irak, Turquie (JO, LB, IQ, TR) | « ERP gratuit pour le Moyen-Orient : votre devise, vos projets » |
| France, Espagne, Italie, Portugal, Allemagne, Belgique, Royaume-Uni, Suisse (FR, ES, IT, PT, DE, BE, GB, CH) | « ERP gratuit pour l'Europe : de la facture au rapprochement bancaire » |
| Argentine, Chili, Colombie, Pérou, Uruguay, Équateur, Paraguay, Bolivie (AR, CL, CO, PE, UY, EC, PY, BO) | « ERP gratuit pour l'Amérique du Sud : paiements partiels et relances » |
| Tout autre pays, ou pays inconnu | texte général : « ERP gratuit en ligne : gérez toute votre entreprise » |

**Forme des titres (v18.5).** Le titre (`<h1>`) et le titre de l'onglet disent une **promesse en mots courants**, sans sigle ni liste de monnaies ou de pays : « intelligent, efficace et centralisé » pour la Tunisie (avant : « El Fatoora, TVA et paie CNSS »), et pour les cinq autres régions une promesse tirée de leur page (équipe sans limite d'utilisateurs, projets avec budget, rapprochement bancaire, paiements partiels et relances, votre devise et vos taux de TVA). Le détail technique (fichier TEIF pour El Fatoora, TVA 0, 7, 13 et 19 %, paie CNSS, codes de monnaie, identifiants fiscaux) reste dans le **sous-titre**, les trois puces et les cartes « Votre marché », juste en dessous. Le titre est écrit pour ≤ 70 caractères (H1) et ≤ 60 (onglet). Le test `home-markets.test.ts` garde la forme : aucun sigle dans un titre, titre qui commence par « ERP gratuit » et nomme la région, Tunisie en trois adjectifs dans les trois langues, détail tunisien présent dans le sous-titre.

**Comment ça marche.** Vercel ajoute à chaque requête l'en-tête `x-vercel-ip-country` (code ISO à deux lettres du pays de l'adresse IP). `app/page.tsx` le lit (`lib/site/countryMarket.ts`, `marketForCountry`), choisit
le marché et le passe à `HomePage` (`components/home/HomePage.tsx`) et à `homeSeo` (`components/home/homeSeo.ts`). Les textes sont dans `components/home/homeMarkets.ts` (3 langues × 6 marchés) ; le texte général est dans `homeTexts.ts`.
En local, dans les tests et chez tout hébergeur sans cet en-tête, **le texte général s'affiche**.

**Garde-fous.**
- **Rien n'est mémorisé par le site** : ni cookie, ni stockage du navigateur, ni base de données. Le pays sert à choisir un texte pendant la requête, puis il est oublié (l'hébergeur, lui, traite l'adresse IP pour acheminer la requête, comme pour toute page web). La page de confidentialité le dit (§ 4).
- **Aucun cache partagé** : la page répond `Cache-Control: private, no-cache, no-store` (elle est dynamique à cause du nonce de la politique de sécurité) ; un cache de réseau ne peut donc pas servir le texte de la Tunisie à un visiteur du Golfe. Testé.
- **Les robots sont traités comme n'importe quel visiteur** du pays de leur adresse IP : pas de détection du « user-agent ». Googlebot explore surtout depuis les États-Unis : il voit le **texte général**. Le titre propre à un marché est donc **pour les visiteurs de ce pays** ; ce que Google
  affiche pour `/` n'est pas contrôlable pays par pays. Pour être trouvé sur un marché, c'est la page `/markets/<région>` (une adresse, un titre, une description propres) qui sert, et l'accueil y mène par la section « Votre marché ».
- **Rien d'inventé** : chaque texte reprend ce que prouve la page du marché (§ 3) : « El Fatoora », « TEIF » et « CNSS » n'apparaissent que pour la Tunisie ; aucun texte ne promet l'arabe, ZATCA, une facture électronique hors Tunisie ni le portugais ; le fichier TEIF est un **fichier** pour El Fatoora
  (la signature et l'envoi se font sur la plateforme de TTN). Le test compare chaque sigle cité aux pages du marché.
- **Titres ≤ 60 caractères, descriptions de 110 à 160**, uniques parmi les pages du site (vérifié dans les trois langues).

**Le point vert** (`hp-live-dot`) et son texte (clé `badge` de `homeTexts.ts`, classe `.hp-badge`, animation `hpPing`) sont **supprimés** de l'accueil. Le badge « IA intégrée » de la carte Nero (`why.ai.badge`) est un autre élément : il reste.

**Section « Votre marché »** (nouvelle, sous les secteurs) : six cartes (nom, pays, une phrase tirée de la page du marché, « Voir les détails ») qui mènent à `/markets/<région>`, plus un lien « Voir tous les marchés ». Elle s'affiche pour tout le monde, dans la langue de la page : c'est le lien interne
de l'accueil vers les six pages de région.

**Pas fait (proposition).** Un visiteur du Golfe dont le navigateur envoie seulement `Accept-Language: ar` arrive sur `/` en français : la règle de langue de l'accueil (`lib/site/langRouting.ts`) ne connaît que le français, l'anglais et l'espagnol. Choisir l'anglais pour les pays du Golfe quand
la langue du navigateur est l'arabe est possible (même en-tête, même fichier), mais c'est une décision de produit à valider : **non implémenté**.

**Tests.** `frontend/tests/home-markets.test.ts` (18 tests : correspondance pays ↔ marché comparée aux pays des pages de région, textes, longueurs, sigles prouvés, aucune promesse, absence du point vert, un seul `h1`, section et liens, aucune mémorisation) et, dans `frontend/e2e/seo-langues-urls.spec.ts`,
le test « accueil : titre, description et h1 suivent le pays de l'internaute » (11 cas dans les trois langues, avec et sans en-tête ; adresse, langue, canonical et hreflang inchangés ; pas de cache partagé ; pas de point vert ; six liens de région ; `/fr` → 308 vers `/`).
