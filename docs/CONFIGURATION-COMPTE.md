# Inscription allégée et configuration du compte

Ce document décrit le parcours d'un **nouveau client** — inscription réduite à l'essentiel, puis assistant « Configurez votre compte » — et les
icônes de secteurs de la page d'accueil. Il complète `docs/SAAS-API.md` (routes) et `docs/BILAN-PHASES-2-A-8.md` (preuves).

## 1. Le parcours, avant et après

| | Avant | Maintenant |
|---|---|---|
| Inscription (`/auth/register`) | nom, nom de la société, secteur (liste d'éditions), téléphone, email, mot de passe, conditions | **email, mot de passe, conditions** (ou le bouton Google + les conditions) |
| Ensuite | l'ERP s'ouvrait directement | **l'assistant `/setup`** s'ouvre, puis l'ERP |
| Profil, société, secteur | demandés dans le formulaire d'inscription | demandés **dans l'assistant**, en trois étapes |

**Assistant `/setup`** (une seule fois, avant d'ouvrir l'ERP) :

1. **Profil** — photo de profil (facultative : JPEG, PNG, WebP ou GIF, 5 Mo), nom et prénom, téléphone, langue de l'application (français, anglais,
   espagnol : elle s'applique tout de suite), pays de la société et devise des comptes (dinar tunisien imposé pour la Tunisie ; ailleurs, la devise
   du pays est proposée et modifiable, et le numéro de téléphone s'écrit avec son indicatif).
2. **Société** — nom (seul champ obligatoire), forme juridique, identifiant fiscal (contrôlé selon le pays), adresse, ville.
3. **Secteur** — les 19 éditions d'Inovexa ERP (logo, nom, slogan, modules métier ; recherche par métier ou par module). Une case « Activer d'office
   les modules conseillés pour ce secteur » est cochée par défaut. Le bouton « Terminer la configuration » n'apparaît qu'une fois une édition choisie.

À la fin, le serveur enregistre **tout en une transaction** (profil, fiche société, secteur, modules) : une valeur refusée = rien d'enregistré. L'ERP
s'ouvre ensuite avec le nom saisi (le tableau de bord salue la personne, la visite guidée cite le nom de la société).

Détails de conduite :
- **Reprise** : la saisie est gardée dans l'onglet (`sessionStorage`) ; une page rechargée en cours de route retrouve les trois étapes. Le brouillon est
  effacé à la fin et ne sert qu'au même email.
- **Retour forcé** : tant que l'assistant n'est pas terminé, ouvrir l'ERP (adresse directe, rechargement, nouvelle connexion) ramène à `/setup` ;
  une fois terminé, `/setup` renvoie vers l'ERP.
- **Deux onglets** : si la configuration a été terminée ailleurs (autre onglet, autre appareil), le second envoi ne change rien et la personne voit
  « Votre compte est déjà configuré » avec un bouton pour ouvrir l'ERP.
- **Vérification de l'email** (réglage de la plateforme) : elle passe **avant** l'assistant (page `/auth/verify-email`, puis `/setup`).
- **Nom** : le nom provisoire que le serveur déduit de l'adresse (champ obligatoire en base) n'est **pas** proposé dans le champ : la personne tape
  son nom. Un nom donné par Google est gardé.
- **Édition choisie sur le site** : un lien `…/auth/register?sector=textile` (boutons « Choisir cette édition » de la page Produits) rappelle
  « Édition choisie : Inovexa ERP Textile » sur l'inscription, l'enregistre avec le compte, et l'assistant la propose déjà à l'étape 3 (modifiable).
  Un code inconnu est ignoré.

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
Produits : `frontend/components/site/SectorIcon.tsx`) à la place des icônes de modules. Chaque pastille est un lien vers la fiche du secteur
(`/products#sector-<code>`), nomme le secteur au survol et au clavier, et reste accessible (`aria-label`). La section « Modules » plus bas sur la page
garde les pictogrammes des **modules** : seule l'orbite a changé. Comme avant, l'orbite est masquée sous 1200 px de large (tablette et téléphone).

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
