# Tests de bout en bout (Playwright)

## Lancer les tests

1. Démarrer PostgreSQL et l'API (`npm run start:dev` dans `backend/`, avec `.env` prêt).
2. Démarrer le site (`npm run dev`, ou mieux `npm run build && npm start` dans `frontend/` : c'est ce que fait la CI).
3. `npx playwright install chromium` (une fois), puis `npm run e2e`.

Variables : `E2E_BASE_URL` (site, défaut `http://localhost:3000`), `E2E_API_URL` (API, défaut `http://localhost:3001`),
`E2E_CHROME_PATH` (utiliser un Chrome déjà installé), `E2E_DEBUG=1` (journalise aussi les requêtes tierces qui échouent).

Les tests créent leurs propres comptes par l'API : ils s'exécutent sur une base neuve ou existante sans rien casser, mais
**jamais sur la production**. L'inscription est limitée à **20 par 10 minutes et par IP** (HTTP 429 au-delà) : chaque
processus de test n'inscrit qu'une société « avec données », une société « vide » et, pour les écrans du secteur, une société de
l'édition Hôtellerie (`sectorSession`), puis les réutilise.
Si le site exige la vérification de l'email à l'inscription, désactivez-la dans les réglages de la plateforme pour ce test.

## Les trois projets (`playwright.config.ts`)

| Projet | Fichiers | Écran | Contenu |
|---|---|---|---|
| `parcours` | `*.spec.ts` à la racine de `e2e/` | ordinateur (un test sur téléphone) | inscription allégée → assistant « Configurez votre compte » (profil, société, secteur) → ERP (`inscription-configuration`), accueil et page Produits (`inscription-edition`), inscription → facture → règlement → export TEIF, langues FR/EN/ES des factures, cookie de session |
| `bureau` | `modules/**/*.spec.ts` | 1280 × 800 | un fichier par module cœur (voir ci-dessous) |
| `mobile` | `modules/` : affichage, clients, produits, caisse, rh, devis-facture-reglement, secteur | Pixel 7 (412 × 915, tactile) | mêmes parcours, sur téléphone |

`npx playwright test --project=bureau` (ou `mobile`, `parcours`) ; `npx playwright test e2e/modules/rh.spec.ts` pour un fichier.

### Inscription et configuration du compte (`helpers.ts`)
L'inscription ne demande que l'email, le mot de passe et les conditions ; le reste se renseigne dans l'assistant `/setup` (trois étapes : profil, société,
secteur). Les aides : `submitRegistration(page, email, path?)` (inscription par l'écran, attend l'assistant), `completeSetup(page, { name?, phone?, company, edition? })`
(parcourt les trois étapes, attend l'ERP), `registerCompany(page, stamp)` (les deux), `registerMinimalByApi(request, email)` (compte neuf par l'API, à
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
- Les requêtes vers des services tiers (hors site et API) qui échouent ne font pas échouer le test (ex. les drapeaux de `flagcdn.com` derrière un pare-feu) ; `E2E_DEBUG=1` les journalise.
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

## Environnement bridé (sandbox sans Internet)
- `next build` télécharge Google Fonts : sans accès, utiliser `NEXT_FONT_GOOGLE_MOCKED_RESPONSES=<fichier>` (polices de substitution, uniquement pour tester ; non utilisé en CI ni en production).
- Les drapeaux du sélecteur de langue viennent de `flagcdn.com` : s'ils ne se chargent pas, ils sont masqués et le nom de la langue reste affiché.
