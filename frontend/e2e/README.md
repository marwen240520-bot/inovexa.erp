# Tests de bout en bout (Playwright)

## Lancer les tests

1. Démarrer PostgreSQL et l'API (`npm run start:dev` dans `backend/`, avec `.env` prêt).
2. Démarrer le site (`npm run dev`, ou mieux `npm run build && npm start` dans `frontend/` : c'est ce que fait la CI).
3. `npx playwright install chromium` (une fois), puis `npm run e2e`.

Variables : `E2E_BASE_URL` (site, défaut `http://localhost:3000`), `E2E_API_URL` (API, défaut `http://localhost:3001`),
`E2E_CHROME_PATH` (utiliser un Chrome déjà installé), `E2E_DEBUG=1` (journalise aussi les requêtes tierces qui échouent),
`E2E_PSQL` (facultative : commande qui exécute du SQL lu sur son entrée standard, par exemple `E2E_PSQL='su postgres -c "psql -p 5433 -d erp_navigateur -q"'` ;
elle sert uniquement à poser le rôle « administrateur de la plateforme » et « transporteur » sur deux comptes d'essai, pour que `mobile-pages` contrôle aussi
leurs écrans ; sans elle, ces dix pages sont ignorées).

Les tests créent leurs propres comptes par l'API : ils s'exécutent sur une base neuve ou existante sans rien casser, mais
**jamais sur la production**. L'inscription est limitée à **20 par 10 minutes et par IP** (HTTP 429 au-delà ; réglable côté API avec `AUTH_REGISTER_LIMIT` et
`AUTH_REGISTER_WINDOW_SECONDS`, utile pour enchaîner plusieurs séries de tests sur une API de développement) : chaque
processus de test n'inscrit qu'une société « avec données », une société « vide » et, pour les écrans du secteur, une société de
l'édition Hôtellerie (`sectorSession`), puis les réutilise.
Si le site exige la vérification de l'email à l'inscription, désactivez-la dans les réglages de la plateforme pour ce test.

## Les trois projets (`playwright.config.ts`)

| Projet | Fichiers | Écran | Contenu |
|---|---|---|---|
| `parcours` | `*.spec.ts` à la racine de `e2e/` | ordinateur (un test sur téléphone) | inscription allégée → assistant « Configurez votre compte » (profil, société, secteur, **modules**) → ERP (`inscription-configuration`), **listes à drapeaux « Langue » et « Pays » de l'étape « Profil » : 250 drapeaux, recherche en tapant, clavier, téléphone (`setup-drapeaux` : un seul compte d'essai, jamais configuré)**, accueil et page Produits (`inscription-edition`), **accueil : quatre cartes de modules de même taille et vidéo sans sous-titres, en FR/EN/ES (`accueil-cartes-video`, sans compte)**, **référencement : une adresse par langue, hreflang, redirections 307/308, vrais 404, `noindex`, robots.txt, plan du site, JSON-LD, image de fond, cache (`seo-langues-urls`, le site seul suffit, voir `docs/SEO.md`)**, inscription → facture → règlement → export TEIF, langues FR/EN/ES des factures, **langue des PDF : réglage de la société, choix à chaque téléchargement, `?lang=` demandé et PDF reçu (`pdf-langue`)**, cookie de session |
| `bureau` | `modules/**/*.spec.ts` (sauf `mobile-pages`) | 1280 × 800 | un fichier par module cœur (voir ci-dessous), plus `tableaux-ordinateur` |
| `mobile` | `modules/` : affichage, clients, produits, caisse, rh, devis-facture-reglement, secteur, accueil-bureau, accueil-graphiques, **accueil-presentation**, **guide-demarrage**, **mobile-pages** | Pixel 7 (412 × 915, tactile) | mêmes parcours, sur téléphone, et la mesure des pages (dont `/sectors`, une fiche secteur et la page 404 du site public) |

`npx playwright test --project=bureau` (ou `mobile`, `parcours`) ; `npx playwright test e2e/modules/rh.spec.ts` pour un fichier.

### Inscription et configuration du compte (`helpers.ts`)
L'inscription ne demande que l'email, le mot de passe et les conditions ; le reste se renseigne dans l'assistant `/setup` (quatre étapes : profil, société,
secteur, modules). Les aides : `submitRegistration(page, email, path?)` (inscription par l'écran, attend l'assistant), `completeSetup(page, { name?, phone?, company, edition?, modules? })`
(parcourt les quatre étapes ; `modules` = les clés à cocher exactement, sinon les modules conseillés de l'édition restent présélectionnés ; attend l'ERP), `modulePicker(page)`,
`revealModule(page, clé)` (ouvre la rubrique qui contient le module, fermée au départ, et rend sa case) et `pickSetupModules(page, clés)`, `registerCompany(page, stamp)` (les deux), `registerMinimalByApi(request, email)` (compte neuf par l'API, à
configurer) ; `fixtures.ts` configure ses sociétés d'essai par `POST /account/setup`. Ces aides ne dépendent pas de la langue d'affichage (champs `#su-*`,
bouton principal `form.su-root button[type=submit]`) : sans cookie `lang`, le site suit la langue du navigateur de test. Les parcours qui vérifient des
libellés français posent eux-mêmes le cookie `lang=fr`.

### Modules couverts (`e2e/modules/`)
- `clients` : liste vide, ajout, modification, suppression refusée (client utilisé par un document) puis désactivation.
- `produits` : liste vide, ajout, modification, archivage, liste des archivés, restauration, suppression ; validation du formulaire ; suppression refusée (409) puis archivage.
- `devis-facture-reglement` : devis → brouillon → validation → « Devis accepté » → conversion en facture → validation (numéro FA-AAAA-NNNNN, stock décrémenté) → encaissement → « Règlement enregistré » → facture payée, reste dû 0, journal des règlements ; trop-perçu refusé avec le message exact du serveur.
- `caisse` : caisse vide ; vente par carte avec ticket, stock décrémenté, `/pos/today` ; rupture de stock ; erreur serveur simulée (400) qui conserve le panier ; onglet « Achat » qui augmente le stock.
- `rh` : liste vide, validation, ajout / modification / suppression d'un employé ; refus serveur (nom de 130 caractères) avec le message exact.
- `achats-statut` (P3-1) : un changement de statut d'achat n'envoie qu'un `PATCH /purchases/:id/status` (jamais de `PUT /purchases/:id`), et un refus du serveur s'affiche tel quel.
- `affichage` : 20 écrans cœur avec données — pas de page d'erreur technique, un `h1`, **aucun débordement horizontal de la page** (`scrollWidth ≤ innerWidth`), capture d'écran.
- `secteur` : écrans du secteur (édition Hôtellerie, société `sectorSession` avec chambres, séjours, un départ dépassé, un client et une vente) — tableau de bord du métier (chiffres lus à l'écran : 2 clients en séjour, 1 chambre à nettoyer, 1 hors service, 1 réservation en retard), bloc « métier » du tableau de bord général, liste des réservations, création par le formulaire avec choix du client dans la liste de recherche, disponibilités des chambres. Il lit les **styles calculés** (tuile encadrée et arrondie, lien non souligné, barres de graphique de hauteur non nulle, liste de recherche superposée avec ombre, aucun lien à l'apparence brute du navigateur) : ces écrans utilisent des classes Tailwind, et sans `tailwind.config.js`, `postcss.config.js` et les directives de `app/globals.css` ils s'affichent sans mise en forme tout en passant le typage, la compilation et les contrôles réseau. Le test échoue dans ce cas (vérifié en retirant la configuration).
- `mobile-pages` (projet `mobile` seulement) : **les 123 pages sur téléphone** (site public, dont `/sectors`, une fiche secteur et la page 404 depuis la v15, accès, assistant, société Commerce avec données, société Hôtellerie, et — avec `E2E_PSQL` —
  administration et transporteur), mesurées dans la page par `e2e/mobile-checks.ts` : pas de page plus large que l'écran, pas d'élément qui dépasse, aucun texte sous 11 px, aucun
  champ sous 16 px, aucune zone à toucher sous 24 px (hors interrupteurs `role="switch"`), aucun tableau plus large que l'écran, aucune commande recouverte en bas de page, zoom non
  interdit, console et réseau sans erreur ; la forme des cartes (ventes) ; un **contrôle des mesures** (des défauts injectés doivent être vus). Une nouvelle page s'ajoute à la liste
  `ROUTES` de ce fichier. Données : `e2e/seed-commerce.ts`. Détail : `docs/MOBILE.md`. Les mesures attendent la fin des animations d'entrée (`settleAnimations`, `e2e/mobile-checks.ts` : les lignes des
  ventes glissent 0,3 s depuis la gauche ; sans l'attente, la première carte était mesurée à -7 px dans 9 essais sur 22). Dans un test de mesure de position, appeler `settleAnimations` avant.
- `tableaux-ordinateur` (projet `bureau`) : l'ordinateur n'a pas changé — à 1280 px aucun tableau n'est mis en cartes ; en rétrécissant la fenêtre à 390 px ils le sont ; en l'élargissant ils
  sont rendus comme avant.
- `accueil-bureau` : barre latérale (**toutes les rubriques repliées au chargement, même celle de la page ouverte** qui reste désignée par un point et `aria-current="true"` ; ce qu'on ouvre à la main
  reste ouvert en changeant de page, un rechargement remet tout à fermé ; sur téléphone, le tiroir « Plus » montre ses rubriques fermées à chaque ouverture) ; visite guidée (elle ouvre la rubrique de Ventes, Stock, Finance et Guides) ;
  **tableau de bord unique** (un seul écran, sans grille « Vos modules » ni rubrique « Votre métier » dans le menu : chiffres clés, bloc « métier », activité, puis un bloc par module ouvert ; **au moins un indicateur pour chaque page de chaque module ouvert**,
  contrôlé contre le menu de chaque module et contre l'API `/home/overview` ; blocs repliés au chargement, « Tout déplier » ; fermer/rouvrir un module ; période de l'activité ; « Actualiser » ; anglais et espagnol ; ancienne adresse
  `/dashboard/sector` → `/dashboard#metier` ; édition Hôtellerie ; aucune lecture des sept listes de l'ancien tableau de bord). Voir `docs/ACCUEIL-BUREAU.md`.
- `accueil-graphiques` (bureau **et** téléphone) : les 25 graphiques de `GET /home/charts` dessinés dans la carte de leur module avec leurs valeurs exactes (barres, arcs, segments, parts) ; pastille de la légende de la même couleur que l'arc ou le segment ; texte ≥ 11 px, aucun débordement ; clic sur un titre, « Actualiser » ; anglais et espagnol ; états (chargement, panne de `/home/charts` avec « Réessayer », graphique indisponible) ; barres négatives, noms très longs. Voir `docs/TABLEAU-DE-BORD.md`.
- `accueil-presentation` (bureau **et** téléphone) : mise en page du tableau de bord quand beaucoup de modules sont ouverts — barre du haut (une pastille par bloc, dans l'ordre ; collée à 0 px ; clic et défilement ; aucun module ; anglais et espagnol ; règle `clip` du `<body>` seulement sur cette page), cartes de même hauteur et pieds alignés sans colonne vide, carte large, deux chiffres principaux alignés, courbes des chiffres clés, liste de pastilles défilante sur téléphone. Voir `docs/TABLEAU-DE-BORD.md`.
- `guide-demarrage` (bureau **et** téléphone) : carte « Bien démarrer avec Inovexa ERP » dynamique (v13) — trois sociétés Commerce (tous les modules : fiche société, client, produit, devis, vente, achat ; Clients + Stock + RH : modules ERP puis modules du métier ; aucun module : fiche société + cinq modules du métier), liste qui suit l'ouverture et la fermeture des modules, anglais et espagnol, « Passer » / « Reprendre » (le serveur reçoit `?v=2`), tâche cochée toute seule après une vraie création (`POST /categories`, puis `DELETE` : elle reste faite), **ancien serveur** simulé (réponse sans `?v=2` : liste d'origine) et **serveur plus récent** simulé (tâche inconnue ignorée), boutons qui ouvrent la bonne page (`/dashboard/pos?guide=1`, `/dashboard/sector/<module>`) ; la carte, la barre du haut et « Actualiser » ne dépassent pas du bord droit de l'écran. Écrit des captures de la carte dans `test-results/captures/guide-*.png`. Voir `docs/GUIDE-DEMARRAGE.md`.

## Mesure d'audience Google Analytics 4 (`analytics-consent.spec.ts`, projet `parcours`, sans compte)
Deux séries, selon la façon dont le site a été **construit** (la variable `NEXT_PUBLIC_GA_MEASUREMENT_ID` est figée au build) :
- **inactive** (build sans identifiant, cas normal) : aucune bannière, aucune requête vers Google, aucune règle de sécurité ajoutée, pas de lien « Gérer les cookies », et la
  politique de confidentialité ne parle pas de Google Analytics. Se lance sans variable.
- **active** : construire avec `NEXT_PUBLIC_GA_MEASUREMENT_ID=G-TEST123456`, démarrer ce site, puis lancer les tests avec `E2E_GA_MEASUREMENT_ID=G-TEST123456`
  (même valeur). Les 7 tests vérifient : aucune requête vers Google avant l'accord, règles de sécurité sur les pages publiques et pas sur `/auth/*`, « Accepter » (script
  chargé, aucune violation de sécurité, file `consent` → `js` → `config`), « Refuser », « Gérer les cookies » avec effacement des cookies `_ga`, bannière et pied de page en
  deux langues, texte de la politique de confidentialité, stockage du navigateur bloqué.
Les requêtes vers Google sont **interceptées** (faux script `gtag`) : ces tests n'ont jamais joint le vrai Google Analytics. Détail : `docs/ANALYTICS.md`.

## Écrire un test (`fixtures.ts`)

```ts
import { test, expect, capture } from "../fixtures";

test("…", async ({ page, session, guard }, testInfo) => {
  // session : société déjà inscrite, édition « commerce », données de base, connectée (jeton posé) ; emptySession : société vide
  guard.expect(/Achat non trouve/);          // ← AVANT l'action qui provoque l'erreur
  await page.getByRole("button", { name: "Supprimer" }).click();
  await capture(page, "achats-refus", testInfo.project.name === "mobile");
});
```

- `guard` (automatique) fait échouer le test sur toute **erreur console**, `pageerror`, requête échouée ou réponse HTTP ≥ 400 de l'API/du site. Une erreur *attendue* se déclare avec `guard.expect(regex)` **avant** l'action : le test échoue si elle n'a jamais eu lieu.
- `session`, `emptySession` et `sectorSession` sont des sociétés par processus de test. Une classe Tailwind écrite dans un fichier qui n'est pas listé dans `content` (`tailwind.config.js`) ne produit aucun style : ajoutez le fichier à la liste et complétez `secteur.spec.ts` si l'écran est nouveau.
- Les requêtes vers des services tiers (hors site et API) qui échouent ne font pas échouer le test (ex. une police ou une image hébergée ailleurs, derrière un pare-feu) ; `E2E_DEBUG=1` les journalise.
- `capture(page, nom, mobile)` enregistre `test-results/captures/<nom>-(bureau|mobile).png`. Le dossier `test-results/` est **vidé à chaque lancement de Playwright** : copiez les captures avant de relancer.
- Un test ne cible jamais un libellé qui dépend de la mise en page : les listes clients/RH sont en tableau sur ordinateur et en cartes sur téléphone, d'où les `data-testid` (`client-row`, `employee-row`) et les noms accessibles (`aria-label`, identiques dans le tableau et dans les cartes des lignes de l'éditeur de documents).

## Mode cookie de session (P3-5)
`E2E_COOKIE=1 npx playwright test session-cookie --project=parcours` vérifie les cookies HttpOnly, le rafraîchissement automatique
unique et la déconnexion. Sans `E2E_COOKIE=1` le test est ignoré (la CI ne le lance pas : il exige sa propre pile).

Pile dédiée :
- API : `AUTH_COOKIE=true AUTH_REFRESH=true AUTH_TOKEN_IN_BODY=false` ;
- site compilé avec `NEXT_PUBLIC_AUTH_COOKIE=true NEXT_PUBLIC_AUTH_REFRESH=true` (variables lues à la compilation) ;
- durée de vie du jeton : la valeur par défaut suffit, l'expiration est simulée en supprimant le cookie d'accès.

Le test échoue si l'API tourne avec `AUTH_REFRESH=false` (pas de cookie de rafraîchissement) : il discrimine bien.

**Attendre que la page ait fini de charger (v8).** `settle(page)` (dans `session-cookie.spec.ts`) attend qu'aucune requête vers l'API ne soit en cours
avant chaque étape qui touche à la session. `waitForLoadState("networkidle")` ne suffit pas : après une navigation interne (configuration → tableau de bord)
il revient tout de suite, et après un rechargement des requêtes tardives de la page (indicateurs du métier, guide) croisaient la déconnexion du test, qui échouait
avec « Execution context was destroyed » (3 essais sur 21 avant la correction, 0 sur 35 après ; ces totaux laissent de côté 6 essais lancés en rafale, sans pause,
qui ont échoué autrement, vraisemblablement à cause du limiteur de débit décrit plus bas, et 1 essai refusé par la limite d'inscriptions : « Too many attempts »). Aucune vérification n'est retirée.

**Limite connue, code client non modifié.** À l'étape 4 bis (cinq requêtes en même temps sans jeton), si la réponse 401 de l'une d'elles arrive **après** la fin du
renouvellement, `lib/cookieAuth.ts` en lance un second : le test voit `[200,200]` au lieu de `[200]`. Observé 2 fois sur 35 essais (machine à 2 cœurs chargée) ;
sans conséquence pour la personne connectée (le second renouvellement réussit). Correction possible, non faite ici parce qu'elle touche le code d'authentification :
compter les renouvellements réussis et ne pas renouveler pour une requête partie avant le dernier. `tests/cookie-auth.test.ts` couvre le partage d'un seul
renouvellement sans dépendre du temps. Pour répéter le test : espacer les essais d'une dizaine de secondes (`/auth/refresh` est limité à 30 par minute et
`/auth/register` à 20 par 10 minutes et par adresse, réglable avec `AUTH_REGISTER_LIMIT`) ou redémarrer l'API entre deux séries.

## Environnement bridé (sandbox sans Internet)
- `next build` télécharge Google Fonts : sans accès, utiliser `NEXT_FONT_GOOGLE_MOCKED_RESPONSES=<fichier>` (polices de substitution, uniquement pour tester ; non utilisé en CI ni en production).
- Les drapeaux (assistant de configuration, liste « Langue » de la page Paramètres) sont des fichiers du site (`public/flags`, voir `lib/flags.ts`) : aucune requête vers un service tiers, rien n'est masqué derrière un pare-feu (`e2e/modules/reglages-drapeau.spec.ts`).
