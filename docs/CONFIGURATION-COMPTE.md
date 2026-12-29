# Inscription allégée et configuration du compte

Ce document décrit le parcours d'un **nouveau client** — inscription réduite à l'essentiel, puis assistant « Configurez votre compte » — et les
icônes de secteurs de la page d'accueil. Il complète `docs/SAAS-API.md` (routes) et `docs/BILAN-PHASES-2-A-8.md` (preuves).

## 1. Le parcours, avant et après

| | Avant | Maintenant |
|---|---|---|
| Inscription (`/auth/register`) | nom, nom de la société, secteur (liste d'éditions), téléphone, email, mot de passe, conditions | **email, mot de passe, conditions** (ou le bouton Google + les conditions) |
| Ensuite | l'ERP s'ouvrait directement | **l'assistant `/setup`** s'ouvre, puis l'ERP |
| Profil, société, secteur | demandés dans le formulaire d'inscription | demandés **dans l'assistant**, en quatre étapes (profil, société, secteur, **modules**) |

**Assistant `/setup`** (une seule fois, avant d'ouvrir l'ERP) :

1. **Profil** — photo de profil (facultative : JPEG, PNG, WebP ou GIF, 5 Mo), nom et prénom, téléphone, langue de l'application (français, anglais,
   espagnol : elle s'applique tout de suite), pays de la société et devise des comptes (dinar tunisien imposé pour la Tunisie ; ailleurs, la devise
   du pays est proposée et modifiable, et le numéro de téléphone s'écrit avec son indicatif). **La langue et le pays se choisissent dans une liste
   à drapeaux** (voir le § 5 bis).
2. **Société** — nom (seul champ obligatoire), forme juridique, identifiant fiscal (contrôlé selon le pays), adresse, ville.
3. **Secteur** — les 19 éditions d'Inovexa ERP (logo, nom, slogan, modules métier ; recherche par métier ou par module). Le bouton « Continuer »
   n'apparaît qu'une fois une édition choisie. (La case « Activer d'office les modules conseillés » de l'ancienne version est remplacée par l'étape 4.)
4. **Modules** (« Choisissez vos modules ») — la personne choisit **les modules de l'ERP qu'elle ouvre** ; voir le § 1 bis. « Terminer la
   configuration » n'est proposé qu'ici, à la dernière étape.

À la fin, le serveur enregistre **tout en une transaction** (profil, fiche société, secteur, modules) : une valeur refusée = rien d'enregistré. L'ERP
s'ouvre ensuite avec le nom saisi (le tableau de bord salue la personne, la visite guidée cite le nom de la société).

Détails de conduite :
- **Reprise** : la saisie est gardée dans l'onglet (`sessionStorage`) ; une page rechargée en cours de route retrouve ses étapes et sa sélection de modules (un brouillon de l'ancienne version, sans choix de modules, reste lisible). Le brouillon est
  effacé à la fin et ne sert qu'au même email.
- **Retour forcé** : tant que l'assistant n'est pas terminé, ouvrir l'ERP (adresse directe, rechargement, nouvelle connexion) ramène à `/setup` ;
  une fois terminé, `/setup` renvoie vers l'ERP.
- **Deux onglets** : si la configuration a été terminée ailleurs (autre onglet, autre appareil), le second envoi ne change rien et la personne voit
  « Votre compte est déjà configuré » avec un bouton pour ouvrir l'ERP.
- **Vérification de l'email** (réglage de la plateforme) : elle passe **avant** l'assistant (page `/auth/verify-email`, puis `/setup`).
- **Nom** : le nom provisoire que le serveur déduit de l'adresse (champ obligatoire en base) n'est **pas** proposé dans le champ : la personne tape
  son nom. Un nom donné par Google est gardé.
- **Édition choisie sur le site** : un lien `…/auth/register?sector=textile` (boutons « Choisir cette édition » de la page Produits) rappelle
  « Édition choisie : Inovexa ERP Textile » sur l'inscription, l'enregistre avec le compte, et l'assistant la propose déjà à l'étape 3 (modifiable) et l'étape 4 présélectionne ses modules conseillés.
  Un code inconnu est ignoré.

## 1 bis. L'étape « Modules ERP core »

La personne coche elle-même les modules qu'elle veut ouvrir, au lieu de recevoir d'office ceux de son secteur.

- **Rubriques FERMÉES à l'arrivée.** Les modules sont regroupés comme dans la barre latérale (Vente et relation client ; Achats, stock et livraison ;
  Finance et comptabilité ; Pilotage et analyses). Chaque rubrique est un bouton qui la déplie (`aria-expanded`, `aria-controls`), avec sa pastille
  « 2 / 6 » et sa case « Tout » (tri-état : tout, rien, une partie). Le composant est partagé avec la page « Modules et secteur » :
  `frontend/components/modules/ModulePicker.tsx` (logique pure : `frontend/lib/modulePicker.ts`).
- **Présélection** : les modules que l'édition choisie conseille sont déjà cochés (pastille « Conseillé »). Changer d'édition (bouton « Retour »)
  remet la sélection sur les modules conseillés de la **nouvelle** édition, jamais ceux de l'ancienne. Une sélection faite à la main survit à un
  aller-retour entre deux étapes.
- **Trois raccourcis** : « Modules conseillés pour <édition> », « Tout sélectionner », « Le strict minimum » (aucun module à choisir). Un compteur
  (« 7 modules sélectionnés sur 19 », annoncé aux lecteurs d'écran) suit la sélection.
- **Toujours ouverts** : tableau de bord, profil et paramètres ne se choisissent pas ; l'écran les rappelle. Une sélection vide est valable : seuls ces
  trois modules sont alors ouverts, et l'écran le dit.
- **Plus tard** : les modules s'ouvrent ou se ferment à tout moment dans « Modules et secteur » (même sélecteur, mêmes rubriques fermées).

Côté serveur, `POST /account/setup` reçoit la liste des clés choisies dans **`enabledModules`** (exemple : `["sales","invoices","stock"]`) :

| Envoi | Effet |
|---|---|
| `enabledModules: [...]` | exactement ces modules sont ouverts, plus les trois modules de base |
| `enabledModules: []` | seuls les trois modules de base sont ouverts |
| une clé inconnue (`["sales","xyz"]`) | **400** « Module inconnu : xyz », **rien n'est écrit** (ni profil, ni société, ni secteur, ni modules) |
| `applyModules` seul (anciens clients) | comme avant : modules conseillés du secteur (`true`, défaut) ou configuration inchangée (`false`) |
| les deux | `enabledModules` l'emporte |
| `modules: {...}` (objet), `role`… | toujours refusés (400) : la liste des champs reste fermée, seule la liste de clés passe |

Les doublons et espaces sont ignorés, un module de base dans la liste est sans effet. Le journal `setup_completed` garde les modules choisis
(`details.modules`, hors modules de base). Une société ne voit jamais la sélection d'une autre (tests `backend/test/e2e/account-setup.e2e.js`, section
« Étape Modules », rejoués avec la sécurité par société active).

**Ordre de mise en ligne : le serveur d'abord, l'interface ensuite (ou les deux ensemble).** L'interface neuve envoie toujours `enabledModules` à la fin de l'assistant ; un serveur ancien refuse ce champ qu'il ne connaît pas (400, la liste des champs est fermée) et la fin de la configuration échouerait pour les comptes neufs. Aucune migration, aucune donnée à reprendre : seul le code du serveur change.

## 2. Qui passe par l'assistant

Uniquement **le propriétaire d'un compte ouvert par inscription** (formulaire ou Google) qui n'a pas encore terminé la configuration
(`users.setupCompletedAt` vide). Jamais :

- les comptes **déjà existants** : la migration `1797660000000-AccountSetup` renseigne `setupCompletedAt` pour toutes les lignes présentes, et leur
  `signupSource` (`admin` par défaut) ne les désigne pas non plus ;
- les comptes **créés par l'administrateur** (`createClientByAdmin` les marque configurés), les **membres d'équipe** (le `POST` leur répond 403), les
  administrateurs de la plateforme et les transporteurs.

`account.setupRequired` (renvoyé par `/auth/login`, `/auth/register`, `/auth/google`, `/auth/me`, `GET /account`) indique la situation ; l'interface la
suit (`homeFor` dans `frontend/lib/session.ts`, et la barre de compte du tableau de bord). **Le serveur ne bloque aucune route** tant que l'assistant
n'est pas terminé : c'est un guidage de l'interface, pas un contrôle d'accès (voir § 6).

## 3. Routes

- `POST /auth/register` : **email, mot de passe, `acceptTerms`** suffisent. Les anciens champs (`name`, `companyName`, `phone`, `sector`, `city`,
  `address`, `legalForm`, `taxId`, `countryCode`, `currency`) restent acceptés et contrôlés comme avant ; un corps qui fournit à la fois `name`,
  `companyName` et `sector` est une inscription complète : le compte est marqué configuré tout de suite (compatibilité des intégrations et des tests).
- `POST /auth/google` : `acceptTerms` suffit pour une inscription (société, secteur, téléphone facultatifs). Une valeur **fournie** reste contrôlée comme
  avant — nom de société vide ou d'une lettre, secteur inconnu, téléphone invalide : 400 ; il en va de même pour `name` et `companyName` sur `/auth/register`.
- `GET /account/setup` : état et valeurs déjà connues (de quoi préremplir). `POST /account/setup` : termine la configuration (**200** ; **400** valeur
  refusée, rien d'enregistré ; **409** déjà terminée ; **403** membre d'équipe). Détail des champs : `docs/SAAS-API.md`.
- Photo de profil : `POST /upload/avatar` (existant, contenu réel de l'image vérifié) ; `DELETE /upload/avatar` pour la retirer.

## 4. Garanties techniques

- **Une seule fois, même en cas de double clic** : le premier envoi gagne (`UPDATE … WHERE "setupCompletedAt" IS NULL … RETURNING`), les autres
  reçoivent 409 et ne changent rien. Un test envoie 5 requêtes simultanées, 4 fois de suite : toujours 1 réponse 200 et 4 réponses 409. Ce test a été
  vérifié **en retirant la correction** (5 réponses 200 sur 5 à chaque manche) : il voit bien le défaut qu'il protège.
- **Rien d'écrit à moitié** : toutes les valeurs sont contrôlées avant la première écriture (15 refus testés), puis écrites dans une transaction.
- **Multi-société et RLS** : tout est lu et écrit au nom du propriétaire authentifié ; la fiche société reste une seule ligne par compte ; l'isolation
  entre sociétés est testée, avec et sans le rôle de base soumis aux politiques RLS (`E2E_RLS=1`).
- **Données existantes préservées** : la migration ajoute une colonne nullable et renseigne les lignes existantes ; son `down` supprime la colonne
  (sans perte d'autre donnée). Aucune table ni donnée supprimée.
- **Audit et notifications** : `account_registered` (avec `setupPending`) à l'inscription, `setup_completed` à la fin ; l'email de support de la
  plateforme (s'il est réglé) reçoit « Nouvelle inscription » puis « Compte configuré ».

## 5. Page d'accueil : icônes des secteurs

La couronne d'icônes du premier écran montre maintenant **les 19 secteurs** (un pictogramme par édition, les mêmes que sur les cartes de la page
Produits : `frontend/components/site/SectorIcon.tsx`) à la place des icônes de modules. Chaque pastille est un lien vers la page du secteur
(`/sectors/<code>`, `/en/sectors/<code>`, `/es/sectors/<code>` depuis la v15 : une adresse que les moteurs de recherche peuvent explorer ; avant, une ancre de la
page Produits, qui reste en place), nomme le secteur au survol et au clavier, et reste accessible (`aria-label`). La section « Modules » plus bas sur la page
garde les pictogrammes des **modules** : seule l'orbite a changé. Comme avant, l'orbite est masquée sous 1200 px de large (tablette et téléphone).

## 5 bis. Drapeaux dans les listes « Langue » et « Pays » de l'assistant (v18.2)

À l'étape « Profil », les deux champs de choix montrent **le drapeau** dans le champ fermé et devant chaque option : trois drapeaux pour la langue
(français → France, anglais → Royaume-Uni, espagnol → Espagne : les mêmes pays que dans le menu de langue en haut de page, qui garde ses drapeaux dessinés), **250** pour le pays (un par
code de `COUNTRY_CODES`, Kosovo compris). Rien d'autre ne change : mêmes valeurs, même règle devise / téléphone / identifiant fiscal, même envoi au serveur.

- **Pourquoi une liste faite sur mesure** : une balise `<select>` native ne peut pas contenir d'images, et les drapeaux en émojis ne s'affichent pas
  sous Windows (Chrome et Edge montrent deux lettres à la place). Le composant (`frontend/components/setup/FlagSelect.tsx`) suit le motif ARIA
  « select-only combobox » : le champ est un `combobox`, la liste un `listbox`, chaque ligne un `option` (`aria-selected`, `aria-activedescendant`).
  Le drapeau est décoratif (`alt=""`) : un lecteur d'écran lit le **nom** du pays ou de la langue, pas une image.
- **Drapeaux hébergés par le site** : 250 fichiers SVG (≈ 165 Ko en tout, 5,3 Ko au plus) dans `frontend/public/flags/<code>.svg`, tirés du paquet npm
  `country-flag-icons` 1.6.22 (licence MIT, reproduite dans `frontend/public/flags/LICENSE.txt`). Aucune requête vers un site tiers, la politique de
  sécurité du contenu (`img-src 'self'`) est inchangée. Les drapeaux des lignes ne se chargent que lorsqu'elles approchent de l'écran
  (`loading="lazy"`) ; celui du champ se charge tout de suite. Cache : `public, max-age=604800, stale-while-revalidate=2592000` sur `/flags/*`
  (`frontend/next.config.js`).
- **Clavier** : ↓ ↑ Entrée ou Espace ouvrent la liste ; une fois ouverte, ↓ ↑ Début Fin PgPréc PgSuiv déplacent, Entrée ou Espace valident, Échap ferme,
  Alt+↑ valide, Tab valide puis passe au champ suivant. **Taper le début d'un nom** va à la ligne correspondante, sans tenir compte des accents ni de la casse
  (« etats » trouve « États-Unis », « mar » mène à « Maroc ») ; la même lettre répétée passe au nom suivant.
- **Écran et téléphone** : la liste s'ouvre vers le haut quand il manque de place en dessous ; sa hauteur suit la place disponible (trois tailles,
  sans style en ligne) ; sur téléphone les lignes font 48 px de haut. Thèmes clair et sombre : même fond opaque que les champs de l'assistant.
- **Ce qui est perdu (décision à valider)** : le champ « Pays » n'est plus un `<select>` natif, donc l'**autoremplissage du navigateur**
  (`autoComplete="country"`) ne le remplit plus ; le pays reste modifiable d'un clic. La page Paramètres, elle, garde ses propres listes.

## 6. Décisions prises par défaut, à valider

1. **L'assistant ne concerne que les nouveaux comptes.** Les comptes existants ne sont jamais renvoyés vers l'assistant.
2. **Le serveur ne l'impose pas.** Une application qui appelle l'API directement n'est pas bloquée tant que la configuration n'est pas faite ; seule
   l'interface Inovexa y conduit. Pour l'imposer côté serveur il faudrait un garde sur toutes les routes de l'ERP : non fait, car c'est un changement de
   comportement de l'API pour les intégrations.
3. **Le téléphone devient obligatoire dans l'assistant** (il l'était à l'inscription) ; hors Tunisie, avec l'indicatif du pays.
4. **Le nom se saisit dans un seul champ « Nom et prénom »** (comme avant : la fiche utilisateur n'a qu'une colonne `name`).
5. **La devise est imposée à TND pour la Tunisie** (règle existante de l'inscription et de Paramètres › Société).
6. **Le nom déduit de l'adresse email n'est pas proposé** (voir § 1).
7. **Les icônes de la section « Modules » de l'accueil sont inchangées** : la demande portait sur « les icônes des modules en page home » ; je l'ai
   lue comme l'orbite du premier écran. Si vous voulez aussi les icônes de la section « Modules », c'est un changement d'un seul composant.

## 7. Tests

| Niveau | Fichier | Contenu |
|---|---|---|
| Serveur, unitaires | `backend/test/unit/account-setup.spec.ts` | règles pures : qui doit configurer, inscription complète, nom provisoire, langue, DTO (25 tests) |
| Serveur, unitaires | `backend/test/unit/social-auth.spec.ts` | inscription Google avec de vrais jetons signés (clé de test) : valeurs fournies mais invalides refusées, inscription minimale, avec édition choisie, complète (4 tests d'inscription, dont 3 nouveaux ; 15 dans le fichier) |
| Serveur, bout en bout | `backend/test/e2e/account-setup.e2e.js` | inscription minimale, refus sans écriture, configuration complète, 409, **5 envois simultanés × 4**, société étrangère, ancien formulaire, comptes administrateur / équipe, isolation (82 contrôles ; rejoué avec RLS) |
| Interface, unitaires | `frontend/tests/setup.test.ts`, `frontend/tests/orbit.test.ts` | logique de l'assistant (étapes, validation, pays/devise, photo, brouillon, textes fr/en/es), orbite (19 secteurs, géométrie) : 33 + 7 tests |
| Navigateur | `frontend/e2e/inscription-configuration.spec.ts` | inscription allégée ; parcours complet (photo, langue, pays/devise, société, secteur, reprise après rechargement, Entrée dans la recherche) ; retour forcé et reconnexion ; édition choisie sur le site ; téléphone (390 × 844, sans défilement horizontal) ; configuration terminée dans un autre onglet : 8 parcours |
| Navigateur | `frontend/e2e/inscription-edition.spec.ts` | page Produits, accueil (tuiles et orbite des 19 secteurs), section « Modules » : 4 parcours |
| Interface, unitaires | `frontend/tests/flags.test.ts`, `frontend/tests/flag-select.test.ts` | drapeaux : un fichier par pays de `COUNTRY_CODES`, aucun fichier en trop, SVG sans script ni adresse externe, langue → drapeau (9 tests) ; logique de la liste : recherche en tapant, touches, placement (18 tests) |
| Navigateur | `frontend/e2e/setup-drapeaux.spec.ts` | listes à drapeaux de l'étape « Profil » : langue (trois drapeaux, souris et clavier, la langue de l'écran change), pays (250 lignes, recherche en tapant, devise qui suit, retour en Tunisie, fichiers servis en `image/svg+xml` avec cache), accessibilité, téléphone : 4 parcours |

`frontend/e2e/helpers.ts` et `fixtures.ts` (utilisés par toutes les séries navigateur) passent par l'inscription minimale puis la configuration, et ne dépendent
pas de la langue du navigateur.

## 8. Résultats de la vérification

Le ZIP a été appliqué sur une **copie neuve du commit de base `6ef2334`** (1 042 fichiers, aucun fichier interdit), après `npm ci` des deux projets.
Le fichier de la copie de travail qui n'y figure pas est le dossier `backend/uploads` (créé par les essais d'envoi de photo, ignoré par le dépôt).

| Contrôle | Résultat |
|---|---|
| Serveur : `tsc --noEmit` | 0 erreur |
| Serveur : lint | 0 erreur, 444 avertissements (plafond : 444, atteint sans le dépasser) |
| Serveur : tests unitaires | 33 suites, 468 tests réussis |
| Serveur : compilation | réussie |
| Base : migrations | 35 appliquées sur base neuve, `migration:generate` répond « Le schéma est déjà à jour » ; colonne `users."setupCompletedAt"` facultative |
| Serveur : 28 suites de bout en bout, **sécurité par société (RLS) active** | **2 192 contrôles, 0 échec** (dont `account-setup` : 82) |
| Interface : `tsc --noEmit` | 0 erreur |
| Interface : lint | 0 erreur, 157 avertissements (plafond : 157) |
| Interface : tests unitaires | 8 fichiers, 105 tests réussis |
| Interface : compilation de production | réussie (route `/setup` présente) |
| Navigateur, Chrome, API et site de production, base neuve, RLS actif : série « parcours » | **14 réussis**, 1 ignoré (le test du mode cookie, voir ci-dessous) |
| Navigateur : séries « bureau » et « téléphone » | **79 réussis** |
| Navigateur, mode cookie (API en cookie + rafraîchissement, site compilé pour ce mode) | `session-cookie` : 1 réussi, **3 fois sur 3** |
| Interface : `npm run quality` | **échoue**, comme avant ce travail : 3 563 styles en ligne pour une référence de 3 548 (3 559 sur le commit de base ; la hausse vient des phases précédentes, pas de l'assistant : il n'en ajoute aucun) ; appels `fetch` directs : 142, inchangés |

## 9. Ce qui n'est pas vérifié

- **Google, côté navigateur** : le serveur est testé avec de vrais jetons signés par une clé de test (inscription minimale, complète, valeurs invalides), mais
  le bouton Google de la page d'inscription n'a pas été essayé avec un vrai compte Google (aucun identifiant Google dans l'environnement d'essai).
- **Vérification de l'email activée** : l'ordre « vérification, puis assistant » est testé en logique (`homeFor`) et lu dans le code, mais aucun parcours
  navigateur n'a été rejoué avec ce réglage activé (les parcours tournent avec la vérification désactivée).
- **Interface en anglais et en espagnol** : les textes de l'assistant ont un test de parité des clés (fr/en/es) et le changement de langue est testé
  en français ↔ anglais ; aucune capture n'a été relue en espagnol.
- **Migration** : essayée sur base neuve (35 migrations) et sur une base avec lignes existantes (remplissage de `setupCompletedAt` vérifié, `down` puis
  `up`) ; **pas sur une copie de vos données de production**.
