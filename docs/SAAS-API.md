# API de la couche SaaS

Référence des routes ajoutées par `backend/src/modules/saas`, `backend/src/modules/auth`, `backend/src/modules/appointments` et
`backend/src/modules/projects`. Toutes les réponses sont en JSON.
Les erreurs suivent le format NestJS : `{ "statusCode": 400, "message": "…" | ["…"], "error": "Bad Request" }`, avec en plus un `code`
lisible par l'interface quand le cas est connu (`ACCOUNT_BLOCKED`, `MODULE_DISABLED`, `CODE_INVALID`, `SLOT_TAKEN`…).

> **Inovexa ERP est gratuit et 100 % en ligne.** Il n'y a ni essai à durée limitée, ni formule, ni abonnement, ni paiement : tous les
> modules sont inclus, les utilisateurs sont illimités. Un compte est **ouvert** (`ACTIVE`), **suspendu** (`SUSPENDED`) ou **fermé**
> (`CANCELLED`) par l'administrateur. Les anciennes routes de paiement (`/billing/*`, `/public/plans`, notifications Flouci et Paddle,
> `/admin/plans`, `/admin/payments`, `/admin/online-payment`) ont été retirées et répondent 404. Les tables de l'ancien modèle payant
> (`plans`, `subscription_payments`, `paddle_subscriptions`, `payment_webhook_events`) et les colonnes correspondantes de `users` et de
> `platform_settings` sont **conservées telles quelles** (historique, aucune migration) : le code ne les lit plus.

- **Dates** : chaînes ISO 8601 (UTC). L'interface les affiche à l'heure de Tunis.
- **Jeton** : `Authorization: Bearer <access_token>` sur toutes les routes marquées 🔒.

## Codes de réponse à connaître

| Code | Signification | Que fait l'interface |
| --- | --- | --- |
| 400 | Données refusées, avec un message lisible (« Nom : champ obligatoire. », « Montant : nombre attendu, de 0 à 99 999 999,99. »…). Les valeurs que la base ne peut pas stocker (identifiant « abc », date invalide, nombre trop grand, texte trop long) donnent aussi 400, jamais 500. Code de vérification : `{ code: "CODE_INVALID" \| "CODE_EXPIRED" \| "CODE_LOCKED", remainingAttempts? }` | Affiche le message du serveur |
| 401 | Pas de session, ou session fermée | Retour à `/auth/login` |
| 403 | **Accès au compte fermé** : `{ code: "ACCOUNT_BLOCKED", status, reason, message }` | Redirection vers `/account` (ou vers `/auth/verify-email` pour `EMAIL_NOT_VERIFIED`), faite une fois pour toutes dans `frontend/lib/apiCache.ts` |
| 403 | Droit insuffisant, ou `{ code: "MODULE_DISABLED", module }` (module fermé par le client lui-même) | Affiche le message du serveur |
| 409 | Conflit (email déjà utilisé, `{ code: "SLOT_TAKEN", conflictId }` pour un rendez-vous, élément en double ou encore utilisé ailleurs…) | Affiche le message du serveur |
| 429 | Trop de demandes : `{ code: "CODE_TOO_SOON", retryInSeconds }` pour un nouveau code, trop de tentatives de connexion… | Affiche le message, attend |

`reason` vaut `SUSPENDED`, `CANCELLED` ou `EMAIL_NOT_VERIFIED`. Il n'y a plus de 402 : l'ERP étant gratuit, un compte n'est jamais
fermé faute de paiement. Un compte bloqué garde l'accès à `/auth/*`, `/public/*`, `GET /account`, `GET /users/profile` et
`GET /users/:id/modules`.

## Objet `account` (état du compte)

Renvoyé par `/auth/login`, `/auth/register`, `/auth/google`, `/auth/me`, `/auth/verify-email-code` et `GET /account`.
`null` pour un administrateur ou un transporteur.

```json
{ "status": "ACTIVE", "blocked": false, "reason": null, "message": null, "free": true, "sector": "restaurant", "emailVerified": true, "setupRequired": false }
```

`setupRequired` vaut `true` pour le **propriétaire d'un compte ouvert par inscription (formulaire ou Google) qui n'a pas encore terminé l'assistant
« Configurez votre compte »** (`POST /account/setup`, voir plus bas) : l'interface l'y conduit avant d'ouvrir l'ERP. Jamais `true` pour un compte
déjà existant, créé par l'administrateur, un membre d'équipe, un administrateur de la plateforme ou un transporteur. Ce n'est qu'un indicateur :
le serveur ne bloque aucune route tant que l'assistant n'est pas terminé (voir `docs/CONFIGURATION-COMPTE.md`).

`status` vaut `ACTIVE`, `SUSPENDED` ou `CANCELLED`. Les anciens états `TRIAL` et `EXPIRED` encore présents en base sont lus comme
`ACTIVE` : un compte inscrit pendant l'ancien essai, ou dont l'essai avait expiré, retrouve son ERP sans aucune action.
`message` explique le blocage (en français) quand `blocked` vaut `true`.

## Authentification (sans jeton, sauf mention)

| Méthode | Route | Corps | Réponse |
| --- | --- | --- | --- |
| POST | `/auth/register` | **Inscription allégée : `email`, `password`, `acceptTerms: true`** (le nom, la société, le téléphone, le pays, la devise et le secteur se renseignent ensuite dans l'assistant, `POST /account/setup`). Facultatifs, acceptés comme avant : `name`, `companyName`, `phone`, `sector` (une édition choisie sur le site, qui préremplit l'assistant), `city`, `address`, `legalForm`, `taxId`, `countryCode` (défaut `TN`), `currency`, contrôlés comme avant ; un corps qui fournit **à la fois** `name`, `companyName` et `sector` est une inscription complète : le compte est marqué configuré tout de suite — voir `docs/INTERNATIONAL.md` | 201 `{ access_token, user, account, emailSent, verification: { required, sent, expiresInMinutes: 15, resendInSeconds: 60 } }`. Tout autre champ (`role`, `modules`…) → 400. Le compte est créé `ACTIVE` (ERP gratuit, sans essai ni échéance). Quand `verification.required` est vrai, `account.blocked` vaut `true` (`reason: "EMAIL_NOT_VERIFIED"`) jusqu'à la saisie du code |
| POST | `/auth/login` | `email`, `password`, `otp?` | 200 `{ access_token, user, account }`. Double authentification active et pas de code : 401 `{ requires2fa: true }`. Un compte dont l'adresse n'est pas confirmée reçoit un nouveau code |
| POST 🔒 | `/auth/verify-email-code` | `code` (6 chiffres) | 200 `{ success, account, alreadyVerified? }` : l'accès s'ouvre. 400 `CODE_INVALID` (avec `remainingAttempts`), `CODE_EXPIRED` ou `CODE_LOCKED` (5 essais par code) |
| POST 🔒 | `/auth/resend-verification` | — | 200 `{ success, emailSent, required, sent, expiresInMinutes, resendInSeconds, message }`, ou `{ success, alreadyVerified: true }`. Un envoi par minute : 429 `CODE_TOO_SOON` `{ retryInSeconds }` |
| POST 🔒 | `/auth/change-email` | `email` (nouvelle adresse), `password` (mot de passe actuel), `language?` | 200 `{ success, changed, email, reverify, emailSent, verification }`. Corrige une faute de frappe faite à l'inscription, ou change d'adresse : le mot de passe est exigé (401 s'il est faux), 409 si l'adresse est déjà prise, 429 au-delà de 5 essais par 10 minutes. Un compte inscrit en libre-service reçoit un nouveau code à la nouvelle adresse et son accès se referme jusqu'à sa saisie (`reverify: true`) ; l'ancienne adresse reçoit un avis de changement |
| POST | `/auth/verify-email` | `email`, `token` | **Ancien lien de confirmation**, conservé pour les emails déjà envoyés. 200 `{ success, message, alreadyVerified? }` |
| POST | `/auth/google` | `credential` (jeton d'identité Google), `intent?: "login" \| "register"`, et pour une inscription `acceptTerms: true` (`companyName`, `sector`, `phone?`, `countryCode?`, `currency?` deviennent facultatifs : l'assistant les demande ensuite ; fournis, ils restent contrôlés : un nom de société vide, un secteur inconnu ou un téléphone invalide donnent 400), `otp?` | 200 `{ access_token, user, account, created }`. Aucun compte et `intent` ≠ `register` : 404 `{ code: "ACCOUNT_NOT_FOUND", email, name }`. Google non configuré : 503 |
| POST | `/auth/forgot-password` | `email` | 200 (même réponse que le compte existe ou non) |
| POST | `/auth/reset-password` | `email`, `token`, `newPassword` | 200 `{ success, message }` |
| GET 🔒 | `/auth/me` | — | profil + `account`, `sector`, `emailVerified`, `googleLinked`, `permissions` |
| POST 🔒 | `/auth/logout-all` | — | ferme toutes les sessions |
| POST 🔒 | `/auth/2fa/setup` | — | 200 `{ secret, otpauthUrl, qrCodeDataUrl }` : nouvelle clé TOTP (RFC 6238, 6 chiffres, 30 s) à scanner ; 400 si la double authentification est déjà activée. 10 appels par 10 minutes |
| POST 🔒 | `/auth/2fa/enable` | `code` (6 à 8 chiffres) | 200 `{ success, twoFactorEnabled: true }` : confirme la clé avec un code de l'application ; 400 `Code invalide…` sinon. Le titulaire est prévenu par email. 10 appels par 10 minutes |
| POST 🔒 | `/auth/2fa/disable` | `password`, `code` | 200 `{ success, twoFactorEnabled: false }` ; 401 `Mot de passe incorrect`, 400 `Code invalide.`. Le titulaire est prévenu par email. 10 appels par 10 minutes |
| PATCH 🔒 | `/users/change-password` | `oldPassword`, `newPassword` | `{ success, message, access_token }` — **remplacer le jeton enregistré** par `access_token` |

`user` : `{ id, email, name, role, companyName, modules, isTeamMember, ownerId, twoFactorEnabled, permissions, sector }`.
Mot de passe : voir « Sécurité » ci-dessous.

## Sécurité

**Mots de passe.** 8 à 128 caractères, avec au moins une lettre et un chiffre. Sont aussi refusés (400, message en français : `trop faible`,
`trop courant ou trop prévisible`, `ne doit pas contenir votre adresse email`) : les mots de passe parmi les plus répandus (`Password1`,
`Azerty123`, `Inovexa2026`… même avec une autre casse ou de la ponctuation), ceux qui ne répètent que quelques caractères (`aaaa1111`) et
ceux qui contiennent la partie de l'adresse email avant `@` (4 caractères au moins). La règle s'applique à l'inscription, à la
réinitialisation, au changement depuis le profil, aux comptes créés par l'administrateur et aux comptes transporteurs ; elle ne
refuse jamais un mot de passe déjà enregistré. Les mots de passe sont hachés avec bcrypt (coût 10).

**Blocage des tentatives de connexion.** Cinq échecs en 15 minutes pour un même couple *adresse + machine* : 429 `Trop de tentatives.
Réessayez dans N min.` pendant 15 minutes, même avec le bon mot de passe. Un compte visé depuis de nombreuses machines (30 échecs en
15 minutes) est bloqué pour tout le monde : c'est le prix à payer contre une attaque répartie. Les erreurs de code de double
authentification comptent comme des échecs ; une connexion réussie remet les compteurs à zéro. L'adresse de la machine vient de
`X-Forwarded-For` : un seul relais est supposé (Render, Railway…), réglable avec `TRUST_PROXY` (voir ci-dessous). S'y ajoutent les
limites par route (inscription, mot de passe oublié, codes de vérification) et la limite générale (120 requêtes par minute et par
adresse sans session, 900 avec session). La limite d'inscription — 20 par 10 minutes et par adresse sans réglage — se règle avec
`AUTH_REGISTER_LIMIT` et `AUTH_REGISTER_WINDOW_SECONDS` (atelier ou formation sur une même adresse ; `docs/MISE-EN-PRODUCTION.md`).

**Taille des requêtes.** Corps limité à 200 ko sur `/auth`, `/public` et pour toute requête sans session valide (413 au-delà) ;
50 Mo seulement avec une session valide (import de fichiers, pièces jointes).

**Fichiers envoyés.** La photo de profil est relue octet par octet : le contenu doit être un vrai JPEG, PNG, WebP ou GIF qui correspond
à l'extension ; sinon 400 `Ce fichier n’est pas une image valide` et le fichier est supprimé.

**Sessions.** Jeton de 12 h (`JWT_EXPIRES_IN`) ; le rôle est relu en base à chaque requête (un jeton falsifié ou périmé ne donne
aucun droit) ; changement de mot de passe, réinitialisation et « se déconnecter de tous les appareils » ferment toutes les autres sessions.

**Double authentification (TOTP).** Activable par chaque utilisateur depuis Profil › Sécurité (et par l'administrateur depuis
Réglages › Sécurité). Une fois active, `/auth/login` répond 401 `{ requires2fa: true }` tant que `otp` manque ou est faux. Il n'y a
pas de codes de secours : un client qui perd son téléphone demande au support, qui utilise `POST /admin/accounts/:id/reset-2fa`
(sessions fermées, client prévenu par email, action journalisée `two_factor_reset_by_admin`). Pour un compte administrateur,
la route répond 403 : la réinitialisation se fait depuis le serveur (`ADMIN_RESET_2FA=true`, voir `docs/OPERATIONS.md`).

**Alertes par email** (dans la langue du compte, jamais bloquantes) : mot de passe changé, double authentification activée,
désactivée ou réinitialisée, adresse email remplacée (envoyée à l'ancienne adresse).

**Contrôle de la configuration.** `GET /admin/security` (administrateur) renvoie `{ ok, errors, warnings, production, checks: [{ key,
ok, level, message }] }` : clé de session assez longue, HTTPS public, schéma géré par les migrations, documentation Swagger fermée,
emails, double authentification des administrateurs, sauvegardes. Jamais de valeur secrète dans la réponse. Le même
rapport est écrit dans les journaux au démarrage ; en production, une clé de session faible, des adresses locales (http) ou une base en
`synchronize` sont des erreurs (niveau `error`) à corriger. Le rapport informe : il n'empêche pas le serveur de démarrer.

**Langue des emails** : `language` (`fr`, `en` ou `es`) peut accompagner `/auth/register`, `/auth/forgot-password`, `/auth/change-email` et `PATCH /users/profile` ; elle est enregistrée sur le compte (`users.language`) et sert à tous les emails suivants (code de vérification, alertes de sécurité, avis de suspension). Une valeur inconnue — l'arabe a été retiré — donne le français. L'espace d'administration reste en français.

`PATCH /users/profile` : changer d'adresse exige `currentPassword` (401 s'il est faux, 409 si l'adresse est prise) et répond `emailChange: { codeSent, verificationRequired }` ; le nom, le téléphone et la société se modifient sans mot de passe.

**Code de vérification** : 6 chiffres envoyés par email à l'inscription ; seule son empreinte (HMAC-SHA256 avec `JWT_SECRET`) est gardée en base.
Valable 15 minutes, 5 essais, un nouveau code par minute au plus. Le code n'est réellement exigé que si l'administrateur ne l'a pas
désactivé **et** que l'envoi d'emails (`SMTP_*`) est configuré : sans serveur d'envoi, l'inscription ouvre l'ERP tout de suite plutôt
que d'enfermer le client (`GET /public/config` → `requireEmailVerification` reflète l'état réel). Les comptes créés avec Google
sont déjà vérifiés.


## Site public (sans jeton)

| Route | Réponse |
| --- | --- |
| `GET /public/config` | `{ free: true, requireEmailVerification, supportEmail, supportPhone, supportWhatsapp, googleClientId, modules }` — `googleClientId: null` = ne pas afficher le bouton ; `requireEmailVerification` reflète l'état réel (réglage actif **et** envoi d'emails configuré) |
| `GET /public/sectors` | `Sector[]` (avec `itemCount` et la liste `modules` conseillée) |
| `GET /public/sectors/:code` | `{ sector, categories, items, serviceOffers, disclaimer }` |
| `GET /public/service-offers?sector=` | `ServiceOffer[]` publiées (prestations de l'éditeur proposées à part : mise en service, formation, reprise de données) |
| `POST /public/contact` | Formulaire « Écrivez-nous » (page Contact) : `{ firstName, lastName, company, email, phone?, size?, message?, language?, website? }` → `{ sent: true }`. Le message part par email à l'équipe (adresse de support des paramètres, sinon `CONTACT_EMAIL`, sinon `contact@inovexa-erp.com`) ; « répondre » écrit au visiteur ; aucune réponse automatique n'est envoyée. **503** quand l'envoi d'emails n'est pas configuré (le site propose alors d'écrire par sa messagerie). `website` est un champ piège : rempli, le message est ignoré sans erreur. Limite : 5 envois par 10 minutes et par adresse IP |

Types : voir `frontend/lib/saas.ts` (`PublicConfig`, `Sector`, `SectorCategory`, `SectorItem`, `ServiceOffer`).
Une sous-catégorie est une `SectorCategory` dont `parentId` désigne sa catégorie (deux niveaux au maximum).

## Compte de la société 🔒 (`/account`)

| Méthode | Route | Corps | Réponse |
| --- | --- | --- | --- |
| GET | `/account` | — | `AccountView` : `{ account, company: { name, email }, users: { used }, modules, support: { email, phone, whatsapp }, canManage, emailEnabled }`. Seule route de `/account` ouverte à un compte bloqué : la page `/account` explique pourquoi l'accès est fermé et comment joindre le support |
| GET | `/account/setup` | — | État de l'assistant de configuration : `{ required, completedAt, profile: { name, email, phone, language, avatarUrl, signupSource }, company: { name, legalForm, taxId, address, city, countryCode, currency }, sector }` — de quoi préremplir les champs ; `required` est `false` pour un membre d'équipe |
| POST | `/account/setup` | `name`, `phone`, `companyName`, `sector` (obligatoires) ; `language` (`fr`, `en`, `es`), `countryCode` (défaut `TN`), `currency` (imposée à `TND` en Tunisie), `legalForm`, `taxId`, `address`, `city`, `applyModules` (défaut `true`), **`enabledModules`** (liste de clés de modules choisies à l'étape « Modules » ; l'emporte sur `applyModules` ; clé inconnue → 400 sans rien écrire ; `[]` = seuls les modules de base) | **Le propriétaire termine la configuration : profil, société et secteur sont enregistrés ensemble dans une seule transaction** (une valeur refusée = rien d'enregistré, 400 avec le message). 200 `{ success, completedAt, user: { id, email, name, companyName, sector, modules, language }, account }`. **409** si la configuration est déjà terminée (aussi pour le second de deux envois simultanés : le premier gagne, le second ne change rien) ; **403** pour un membre d'équipe. Journal `setup_completed`. La photo de profil, facultative, passe par `POST /upload/avatar` |
| GET | `/account/modules` | — | `{ sector, modules: [{ key, enabled, recommended }], sectors: [{ code, name, nameEn, modules }] }` — `recommended` = conseillé par le secteur (un simple conseil), `enabled` = ouvert par le client. Tableau de bord, profil et réglages sont toujours ouverts et ne figurent pas dans la liste |
| PUT | `/account/modules` | `{ modules: string[] }` | Le propriétaire ouvre ou ferme ses modules — **tous sont gratuits**, aucune limite. Module inconnu : 400. Renvoie la même vue que `GET /account/modules` |
| PUT | `/account/sector` | `{ sector, applyModules?: boolean }` | Le propriétaire change de secteur ; `applyModules: true` ouvre les modules conseillés par le nouveau secteur |
| GET | `/account/suggestions?sector=` | — | `{ sectors: [{ code, name, nameEn, itemCount }], current, sector, categories, items, serviceOffers, disclaimer }` |
| POST | `/products/suggestions/import` | `itemIds: number[]`, `overrides?: { [itemId]: { price } }` | `{ created, skipped, products: [{ id, name }], details: [{ name, reason }], disclaimer }` |

Seul le propriétaire du compte modifie le secteur et les modules (403 pour un membre de l'équipe). L'équipe est illimitée.

> **Modules : conseillés et ouverts — deux notions séparées.**
>
> | Notion | D'où elle vient | Qui la décide | Champ API |
> |---|---|---|---|
> | **Conseillés** | `sectors.modules` | l'administrateur, par secteur ; un conseil à l'inscription, jamais un droit | `recommended` |
> | **Ouverts** | `users.modules` | le client lui-même, parmi **tous** les modules | `enabled` |
>
> L'accès réel est le choix du client (`effectiveModules` dans `account-access.ts`), relu à chaque requête : le garde d'écriture
> (403 `MODULE_DISABLED`), `GET /auth/me`, la réponse de connexion et `GET /account` renvoient les mêmes modules. Configuration vide =
> tout est ouvert. Le module **Production** a été retiré de l'ERP (version 4 du catalogue) : la table `production_orders` n'est pas
> supprimée, aucune donnée n'est perdue.

Le formulaire « écrire à l'administrateur » (`/admin/messages`) a été **retiré** ; la table `support_messages` est conservée pour ne
perdre aucun ancien message.

## Équipe 🔒 (`/team`, propriétaire du compte seulement) et invitations

Inovexa ERP est gratuit : **l'équipe est illimitée** (une ancienne valeur `users.userLimit` restée en base est ignorée).
Un membre d'équipe qui appelle ces routes reçoit 400 « Seul le propriétaire du compte gère l'équipe. ».

| Méthode | Route | Corps | Réponse |
| --- | --- | --- | --- |
| GET | `/team/roles` | — | rôles (`manager`, `sales`, `accountant`, `storekeeper`, `viewer`) et droits de chacun |
| GET / POST | `/team/members` | création : `email`, `name`, `role`, `password?`, `phone?`, `extraPermissions?` | membre créé directement, avec un mot de passe provisoire envoyé par email (ou renvoyé une seule fois si l'envoi échoue) |
| PATCH / DELETE | `/team/members/:id` | `name?`, `role?`, `isActive?`, `extraPermissions?` | désactiver un membre ferme ses sessions ; le réactiver ne demande aucune place |
| GET | `/team/invitations` | — | invitations : `{ id, email, name, role, extraPermissions, status: "pending" \| "accepted" \| "expired" \| "revoked", expiresAt, createdAt, lastSentAt, resendCount, acceptedAt, revokedAt }` — jamais le lien ni le jeton |
| POST | `/team/invitations` | `email`, `name` (lettres, espaces, apostrophes, traits d'union, points ; 2 à 80 caractères), `role`, `extraPermissions?` | 201 : email envoyé avec un lien **à usage unique, valable 7 jours**. 409 `INVITATION_PENDING` (déjà en attente) ou `EMAIL_TAKEN` (adresse déjà inscrite) ; 429 `INVITATION_DAILY_CAP` (20 envois par 24 h et par société) ; 503 `MAIL_NOT_CONFIGURED` en production sans serveur d'envoi |
| POST | `/team/invitations/:id/resend` | — | nouveau lien, nouvelle échéance : **l'ancien lien cesse de fonctionner** |
| DELETE | `/team/invitations/:id` | — | annule une invitation en attente (409 si elle est déjà acceptée) |
| GET | `/auth/invitation?token=` | — (sans session) | `{ companyName, email, name, role, expiresAt }` pour la page d'acceptation ; lien inconnu, expiré, annulé ou déjà utilisé : 404 `INVITATION_INVALID` (aucune distinction) |
| POST | `/auth/invitation/accept` | `token`, `password`, `name?`, `language?` (sans session) | 201 `{ access_token, user, account }` : le compte du membre est créé dans la société avec l'adresse et le rôle de l'invitation (adresse marquée vérifiée), puis sa session est ouverte. Mot de passe : mêmes règles qu'à l'inscription |

Le lien de l'email pointe vers `<FRONTEND_URL>/auth/invitation?token=…`. Seule l'empreinte SHA-256 du jeton est enregistrée
(`team_invitations.tokenHash`). Journal : `team_invitation_sent`, `team_invitation_resent`, `team_invitation_revoked`,
`team_invitation_accepted`.

**Droits des membres.** `extraPermissions` ajoute (`documents:pay`) ou retire (`-documents:delete`) un droit au rôle ; seuls les droits
existants sont acceptés, et l'équipe (`team`) comme l'espace des transporteurs (`carrier_portal`) restent réservés au propriétaire.
Le garde global applique en plus des **droits à part pour les sous-actions sensibles**, jamais déduits de la méthode HTTP
(`ROUTE_RULES`, `backend/src/modules/auth/permissions.service.ts`) : enregistrer un règlement ou imputer un avoir (`documents:pay`,
aussi pour « marquer payée » dans l'ancien module factures), annuler un règlement (`documents:void_payment`), annuler un document
(`documents:cancel`), reprendre un historique de factures (`documents:create` + `documents:validate`), payer un bulletin
(`payroll:pay`), décider d'un congé (`hr:validate`), convertir une commande (`orders:create` + `documents:create`). Refus :
403 « Droit insuffisant (…). Demandez l'accès au propriétaire du compte. ».

## Agenda 🔒 (module `appointments`)

Rendez-vous, réservations de tables, séances. Toutes les routes sont filtrées sur la société de la personne connectée.

| Méthode | Route | Corps / paramètres |
| --- | --- | --- |
| GET | `/appointments` | `from`, `to` (AAAA-MM-JJ ou ISO ; par défaut de J-7 à J+60), `status`, `resource`, `q` (objet, client, téléphone, prestation) → tableau trié par date |
| GET | `/appointments/summary` | `{ resources, services, today: { planned, done, cancelled, noShow }, upcoming7Days, serverTime }` (ressources et prestations déjà utilisées, proposées à la saisie) |
| GET | `/appointments/:id` | |
| POST | `/appointments` | `title`*, `startAt`*, `endAt?` ou `durationMinutes?` (30 par défaut, de 5 minutes à 24 h), `clientId?`, `clientName?`, `clientPhone?`, `service?`, `resource?`, `status?` (`scheduled`, `confirmed`, `done`, `cancelled`, `no_show`), `partySize?`, `price?`, `notes?`, `allowOverlap?` |
| PUT | `/appointments/:id` | mêmes champs, tous facultatifs |
| PATCH | `/appointments/:id/status` | `{ status }` — rouvrir un rendez-vous annulé exige que le créneau soit encore libre |
| DELETE | `/appointments/:id` | |

Deux rendez-vous ne peuvent pas occuper la même **ressource** (praticien, salle, table, pont d'atelier…, casse ignorée) sur des créneaux qui se
chevauchent : 409 `SLOT_TAKEN` `{ conflictId }`, sauf `allowOverlap: true`. Seuls `scheduled`, `confirmed` et `done` occupent le créneau ;
un rendez-vous annulé ou manqué le libère. Un créneau qui commence à la fin du précédent est accepté.
Écriture fermée (403 `MODULE_DISABLED`) quand le module n'est pas ouvert ; la lecture reste possible.

## Projets 🔒 (module `projects`, ou `finance` pour la compatibilité avec l'ancien écran)

| Méthode | Route | Corps / paramètres |
| --- | --- | --- |
| GET | `/projects` | projets avec `tasksTotal`, `tasksDone`, `tasksLate` |
| GET | `/projects/tasks/late` | tâches non terminées dont l'échéance est passée, avec `projectName` |
| GET | `/projects/:id` | le projet et ses `tasks` |
| POST | `/projects` | `name`*, `code?`, `department?`, `description?`, `location?`, `manager?`, `clientId?`, `clientName?`, `startDate?`, `endDate?`, `budget?`, `cost?`, `status?` (`planned`, `active`, `on_hold`, `done`, `cancelled`), `priority?` (`low`, `normal`, `high`), `progress?` (0–100), `tasks?: (string \| { title, assignee?, dueDate? })[]` |
| PUT | `/projects/:id` | mêmes champs |
| DELETE | `/projects/:id` | supprime aussi ses tâches |
| POST | `/projects/:id/tasks` | `title`*, `assignee?`, `dueDate?`, `status?` (`todo`, `doing`, `done`), `sortOrder?` |
| PATCH / DELETE | `/projects/:id/tasks/:taskId` | |

Dès qu'un projet a des tâches, son **avancement est calculé** : tâches terminées / total. Une fiche client rattachée doit appartenir à la société (400 sinon).

## Logistique 🔒

| Méthode | Route | Notes |
| --- | --- | --- |
| GET | `/logistics/client/shipments` | expéditions de la société (tableau) |
| POST | `/logistics/client/shipments` | `clientName`*, `address`*, `trackingNumber?` (proposé si vide), `phone?`, `amount?`, `transporteurId?`, `estimatedDelivery?`, `status?` |
| PUT | `/logistics/client/shipments/:id` | mêmes champs, tous facultatifs |
| PATCH | `/logistics/client/shipments/:id/status` | `{ status }` : `pending`, `in_transit`, `delivered`, `cancelled` |
| PATCH | `/logistics/client/shipments/:id/assign` | `{ transporteurId }` |
| DELETE | `/logistics/client/shipments/:id` | |
| GET | `/logistics/stats` | `{ total, pending, inTransit, delivered, cancelled, unassigned, late, onTime, onTimeBase, onTimeRate, amount, carriers, activeCarriers, byCarrier: [{ id, name, isActive, total, delivered, inTransit, pending, cancelled, amount }], byMonth: [{ month, total, delivered, amount }] }` |
| GET/POST | `/transporteurs` | transporteurs de la société ; création : `name`*, `email`*, `password`* (8 caractères, lettre + chiffre), `phone?`, `companyName?`, `address?` |
| PUT/DELETE | `/transporteurs/:id` | modification : `status: "active" \| "inactive"`, `password` facultatif |

Le numéro de suivi est unique **par société**. Un transporteur connecté utilise `/transporteur/shipments`, `/transporteur/stats`,
`PATCH /transporteur/shipments/:id/status`.


## Administration de la plateforme 🔒 (rôle `admin` ou `super_admin`, sinon 403)

L'administrateur **supervise** : il ne décide de rien pour le client. Le client s'inscrit, choisit son secteur et ses modules, et
travaille ; l'administrateur voit les chiffres, règle les paramètres de la plateforme et modère les comptes (suspendre, réactiver,
fermer) en cas d'abus ou à la demande du client.

### Tableau de bord
`GET /admin/overview?from=AAAA-MM-JJ&to=AAAA-MM-JJ` (30 derniers jours par défaut) :

```json
{
  "range": { "from": "…", "to": "…" },
  "customers": { "total": 5, "active": 4, "suspended": 0, "closed": 1, "unverified": 1, "activeLast30Days": 3 },
  "newRegistrations": 5,
  "registrationsByMonth": [{ "month": "2026-11", "count": 5 }],
  "closures": 1,
  "modules": [{ "key": "sales", "count": 4 }],
  "sectors": [{ "code": "restaurant", "name": "Restaurants et cafés", "count": 1 }],
  "sources": [{ "source": "self", "count": 4 }]
}
```

Tous les chiffres viennent des comptes réels. `closures` = comptes suspendus ou fermés sur la période ; `modules` compte les comptes
actifs qui ont ouvert chaque module ; `activeLast30Days` = comptes connectés depuis 30 jours.

### Comptes
| Méthode | Route | Corps / paramètres |
| --- | --- | --- |
| GET | `/admin/accounts` | `q`, `status` (`ACTIVE`, `SUSPENDED`, `CANCELLED`), `sector` (`none` = sans secteur), `source` (`self`, `google`, `admin`), `sort` (`name`, `login`), `limit`, `offset` → `{ total, limit, offset, items: [{ id, email, name, companyName, phone, sector, signupSource, createdAt, lastLoginAt, isActive, modules, account, users }] }` |
| GET | `/admin/accounts/:id` | fiche : `{ …, account, statusReason, statusChangedAt, company, team: [], activity: [], usage: { products, clients, suppliers, documents, sales, purchases, employees }, modules, twoFactorEnabled, googleLinked }` |
| POST | `/admin/accounts/:id/suspend` | `{ reason? }` : ferme l'accès de la société et de son équipe ; le client est prévenu par email (motif compris) ; journal `account_suspended` |
| POST | `/admin/accounts/:id/reactivate` | — : rouvre un compte suspendu ou fermé (`ACTIVE`) ; journal `account_reactivated` |
| POST | `/admin/accounts/:id/close` | `{ reason? }` : ferme le compte (`CANCELLED`), données conservées, réactivation possible ; journal `account_closed` |
| POST | `/admin/accounts/:id/verify-email` | — : confirme l'adresse à la place du client (journalisé : `email_verified_by_admin`) |
| POST | `/admin/accounts/:id/reset-2fa` | — : réinitialise la double authentification d'un client qui a perdu son téléphone (200 `{ success, alreadyDisabled }`) ; 403 pour un compte administrateur ; 404 si le compte n'existe pas. Sessions fermées, client prévenu, journal `two_factor_reset_by_admin` |
| POST | `/admin/accounts/:id/resend-verification` | `{ language? }` : renvoie un code à l'adresse du compte, sans le délai d'attente du client (`email_code_sent_by_admin`) ; 503 si l'envoi d'emails n'est pas configuré |

Toutes les actions d'état renvoient l'objet `account` mis à jour. Les anciennes routes `activate`, `extend-trial`, `cancel` et
`PATCH /admin/accounts/:id/subscription` ont été retirées (404).

Routes d'origine conservées : `GET/POST /admin/clients` (un compte créé par l'administrateur est gratuit et ouvert, comme une
inscription), `PATCH /admin/clients/:id`, `/toggle`, `PATCH /admin/clients/:id/modules`, `DELETE /admin/clients/:id`,
`POST /admin/clients/:id/reset-demo-data`, `DELETE /admin/clients/:id/demo-data`, `GET /admin/stats`
(`{ totalClients, activeClients, suspendedClients, closedClients }`). `PATCH /admin/clients/:id/extend` a été retirée.

### Réglages
| Méthode | Route | Corps |
| --- | --- | --- |
| GET | `/admin/settings` | `{ requireEmailVerification, supportEmail, supportPhone, supportWhatsapp, catalogVersion, updatedAt, googleConfigured, mailConfigured, moduleKeys, emailVerificationActive }` |
| PUT | `/admin/settings` | `requireEmailVerification`, `supportEmail`, `supportPhone`, `supportWhatsapp` ; tout autre champ est ignoré. Renvoie les réglages comme `GET` |

### Secteurs, suggestions, prestations
| Méthode | Route | Corps |
| --- | --- | --- |
| GET | `/admin/sectors` | `Sector[]` (tous, actifs ou non) |
| GET | `/admin/sectors/:code/detail` | `{ sector, categories, items, serviceOffers, disclaimer }` (tout, actif ou non) |
| POST | `/admin/sectors` | `code`, `name`, `nameEn?`, `description?`, `modules?: string[]`, `recommendations?: string[]`, `isActive?`, `sortOrder?` |
| PATCH/DELETE | `/admin/sectors/:id` | suppression refusée (409) si des comptes y sont rattachés |
| POST | `/admin/sectors/:id/categories` | `name`, `description?`, `parentId?`, `isActive?`, `sortOrder?` |
| PATCH/DELETE | `/admin/sectors/:id/categories/:catId` | la suppression emporte ses sous-catégories et leurs suggestions |
| POST | `/admin/sectors/:id/items` | `name`, `kind` (`product` \| `service`), `categoryId?`, `unit?`, `purchasePrice?`, `sellingPrice?`, `marginPct?`, `vatRate?` (0, 7, 13, 19), `trackLots?`, `basis?`, `description?`, `isActive?`, `sortOrder?` |
| PATCH/DELETE | `/admin/sectors/:id/items/:itemId` | coût + marge donnés sans prix : le prix de vente est calculé ; coût + prix : la marge est recalculée |
| GET/POST | `/admin/service-offers` | `name`, `sectorCode?` (`null` = toutes activités), `category` (`setup`, `training`, `migration`, `support`, `module`), `price?`, `priceUnit` (`one_time`, `per_month`, `per_day`, `per_hour`, `per_user`), `description?`, `basis?`, `isPublic?`, `isActive?`, `sortOrder?` |
| PATCH/DELETE | `/admin/service-offers/:id` | |

### Journal et maintenance
| Méthode | Route | Notes |
| --- | --- | --- |
| GET | `/admin/audit` | `action`, `userId`, `from`, `to`, `limit`, `offset` → `{ total, limit, offset, items: [{ id, userId, actorId, actorEmail, action, entity, entityId, method, path, status, ip, createdAt, details }] }`. Actions de compte : `account_registered`, `account_suspended`, `account_reactivated`, `account_closed`, `modules_changed`, `sector_changed`, `email_verified`, `email_verified_by_admin`, `email_code_sent_by_admin`, `email_changed`, `email_change_failed`, `email_code_failed`, `mail_test_sent`, `mail_test_failed`… Les événements de l'ancien modèle payant (`payment_*`, `trial_extended`, `account_expired`…) restent lisibles dans le journal |
| GET | `/admin/security` | contrôles de sécurité de la configuration du serveur (voir « Sécurité ») |
| GET | `/admin/maintenance/mail` | état de l'envoi d'emails : configuration (jamais le mot de passe) et réponse du serveur SMTP, avec délais maximum |
| POST | `/admin/maintenance/test-email` | `{ to? }` (l'administrateur par défaut) : envoie un email de test ; 502 avec le motif si le serveur refuse. 5 par minute au plus. Journal : `mail_test_sent` / `mail_test_failed` |
| POST | `/admin/maintenance/upgrade-catalog` | reporte les nouveautés du contenu de départ (nouveaux secteurs, modules ajoutés aux secteurs restés d'origine, textes de départ) sans toucher à ce que l'administrateur a modifié → `{ upgraded, from?, to? }`. Fait aussi tout seul au démarrage, une fois par version (version 4 : retrait du module Production des secteurs et des comptes) |

## ERP gratuit et écrans (résumé)

- **Inscription en libre-service** : `/auth/register` (email + mot de passe) ou `/auth/google`. L'adresse est confirmée par un
  code à 6 chiffres (voir plus haut) quand l'envoi d'emails est configuré, puis l'ERP est ouvert — **gratuit, sans limite de durée**.
- **Aucun paiement** : pas de formule, pas d'abonnement, pas de carte bancaire, pas de reçu. Tous les modules sont inclus et l'équipe est
  illimitée. L'accès ne se ferme que si l'administrateur suspend ou ferme le compte (403 `ACCOUNT_BLOCKED`, page `/account`).
- **Écrans** : `/auth/login`, `/auth/register`, `/auth/verify-email` (saisie du code), `/auth/forgot-password`, `/reset-password`,
  `/account` (« Mon compte », hors de l'ERP : état du compte, aide), `/dashboard/modules` (dans l'ERP : modules et secteur),
  `/dashboard/appointments`, `/dashboard/projects`, et côté administrateur `/admin` (vue d'ensemble), `/admin/accounts` (+ fiche),
  `/admin/sectors`, `/admin/settings`, `/admin/audit`. Les anciennes adresses redirigent : `/pricing` → `/`, `/subscription` → `/account`,
  `/dashboard/billing` → `/dashboard/modules`, `/admin/plans` et `/admin/payments` → `/admin` (`frontend/next.config.js`).
- **Contrôle de santé** : `GET /health` (sans session) → 200 `{ status: "ok", database: "ok", time }` quand l'API et la base
  répondent, 503 sinon ; utilisé par le `HEALTHCHECK` de `Dockerfile.backend` et par la surveillance externe.
- **Variables d'environnement de l'API** (voir `.env.example`) :
  - `API_PUBLIC_URL` : adresse publique de l'API (à défaut `RENDER_EXTERNAL_URL`, puis l'adresse de la requête) ;
  - `FRONTEND_URL`, `FRONTEND_URLS` : adresses du site autorisées (CORS) et utilisées dans les liens des emails ;
  - `SMTP_*` : emails — **indispensable au code de vérification** (sans lui, le code n'est pas exigé) ;
  - `GOOGLE_CLIENT_ID` (bouton Google).
  Sans ces variables, le bouton et les envois correspondants sont simplement absents. Les variables `FLOUCI_*`, `PADDLE_*` et
  `ONLINE_PAYMENT_PROVIDER` ne servent plus et peuvent être retirées de l'hébergeur.
