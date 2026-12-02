# Session par cookie HttpOnly

## Pourquoi
Le jeton gardé dans `localStorage` est lisible par n'importe quel script de la page : une seule faille XSS permet de voler des sessions.
Un cookie `HttpOnly` n'est jamais lisible par JavaScript.

## Prérequis important : même « site »
Le cookie est `SameSite=Lax` : il n'est envoyé que si l'API et le site sont sur le **même site** (même domaine enregistrable) :
`www.exemple.tn` + `api.exemple.tn` ✅ — `www.exemple.tn` + `xxx.onrender.com` ❌ (le navigateur ne l'enverrait pas).
`AUTH_COOKIE_SAMESITE=none` marche entre domaines différents mais dépend des cookies tiers, de plus en plus bloqués : déconseillé.

## Variables
| Où | Variable | Rôle |
|---|---|---|
| API | `AUTH_COOKIE=true` | pose le cookie `inovexa_session` à chaque connexion/inscription/changement de mot de passe ; accepte le cookie en plus du jeton Bearer |
| API | `AUTH_COOKIE_DOMAIN=.exemple.tn` | le cookie est aussi envoyé au serveur Next.js (assistant IA en ligne) |
| API | `AUTH_COOKIE_SAMESITE` | `lax` (défaut), `strict`, `none` |
| API | `AUTH_TOKEN_IN_BODY=false` | le jeton n'est plus renvoyé dans le JSON (remplacé par la valeur factice `cookie-session`) |
| Interface | `NEXT_PUBLIC_AUTH_COOKIE=true` | **au build** : chaque appel de l'API part avec `credentials: "include"` ; déconnexion → `POST /auth/logout` |

## Mise en service (dans cet ordre, rien ne casse entre deux étapes)
1. API : `AUTH_COOKIE=true` (+ `AUTH_COOKIE_DOMAIN`). Le jeton reste aussi dans la réponse : l'interface actuelle continue de marcher.
2. Interface : `NEXT_PUBLIC_AUTH_COOKIE=true`, reconstruire. Connectez-vous, vérifiez dans les outils du navigateur (Application › Cookies) que
   `inovexa_session` est `HttpOnly` + `Secure`, et que dashboard, déconnexion et assistant IA fonctionnent.
3. API : `AUTH_TOKEN_IN_BODY=false`. Plus aucune copie lisible du jeton dans le navigateur (`localStorage.token` vaut `cookie-session`).
   Les sessions existantes (ancien jeton dans `localStorage`) continuent de marcher jusqu'à leur expiration.

## Anti-CSRF
Une requête qui modifie des données **et** n'a que le cookie doit porter un `Origin` (ou `Referer`) faisant partie de `FRONTEND_URL` /
`FRONTEND_URLS`, sinon `403 CSRF_ORIGIN`. Les requêtes avec un vrai jeton Bearer, et toutes les lectures, ne sont pas concernées.
Complété par `SameSite=Lax`.

## Renouvellement automatique (jeton de rafraîchissement rotatif)
Sans lui, la session dure `JWT_EXPIRES_IN` (12 h) puis la personne se reconnecte. Avec lui, le jeton d'accès devient court
(`JWT_EXPIRES_IN=30m`) et se renouvelle tout seul :

| Où | Variable | Rôle |
|---|---|---|
| API | `AUTH_REFRESH=true` | (exige `AUTH_COOKIE=true`) pose un 2ᵉ cookie HttpOnly `inovexa_refresh`, limité au chemin `/auth` ; ouvre `POST /auth/refresh` |
| API | `REFRESH_TOKEN_DAYS` | durée d'un jeton, prolongée à chaque rotation (30) |
| API | `REFRESH_ABSOLUTE_DAYS` | durée maximale d'une session, rotations comprises (90) |
| Interface | `NEXT_PUBLIC_AUTH_REFRESH=true` | **au build** : sur un 401, UN seul renouvellement (partagé entre les appels simultanés) puis la requête est rejouée |

Garanties :
- Chaque jeton ne sert **qu'une fois** (UPDATE atomique) et est remplacé par un nouveau de la même « famille » ; seule son empreinte SHA-256 est en base.
- Un jeton déjà utilisé qui revient après 10 s (`REFRESH_REUSE_GRACE_MS`) = vol probable → **toute la famille est révoquée** et l'événement `refresh_reuse_detected` est inscrit au journal d'audit.
  Dans les 10 s (deux onglets simultanés) : réponse `409 REFRESH_IN_PROGRESS`, rien n'est révoqué, l'interface réessaie.
- Déconnexion : la famille est révoquée. Changement de mot de passe ou « se déconnecter partout » : tous les jetons de rafraîchissement deviennent invalides (`tokenVersion`).
- Compte désactivé : refus. Table `refresh_tokens` nettoyée au fil de l'eau.
- `/auth/refresh` est soumis au même contrôle d'origine anti-CSRF que les autres écritures par cookie.

Mise en service : après l'étape 2 ci-dessus, `AUTH_REFRESH=true` + `JWT_EXPIRES_IN=30m` côté API, puis `NEXT_PUBLIC_AUTH_REFRESH=true` et reconstruction de l'interface.
Limite connue : la route de l'assistant IA (serveur Next.js) lit le cookie d'accès ; s'il vient d'expirer, l'assistant en ligne répond « session invalide » jusqu'au prochain
renouvellement (déclenché par n'importe quel autre appel de l'API) et l'écran bascule sur les réponses locales.

## Ce qui n'est PAS testé ici
Non testé dans un vrai navigateur : le build complet de l'interface n'a pas pu être exécuté sans accès à Google Fonts. Les tests couvrent l'API de bout en bout
(`test/e2e/cookie-session.e2e.js`, `refresh-session.e2e.js`) et la logique de l'interface (`frontend/tests/cookie-auth.test.ts`). Faites une recette avant de passer `AUTH_TOKEN_IN_BODY=false`.
