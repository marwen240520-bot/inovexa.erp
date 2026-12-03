# Session par cookie HttpOnly

## Pourquoi
Un jeton gardé dans `localStorage` est lisible par n'importe quel script de la page : une seule faille XSS permet de voler des sessions.
Un cookie `HttpOnly` n'est jamais lisible par JavaScript.

## Ce qui se passe par défaut (production, aucun réglage)
1. À la connexion, l'API renvoie le jeton **et** pose le cookie `inovexa_session` (`HttpOnly`, `Secure`, `SameSite=Lax`).
2. L'interface envoie chaque appel de l'API avec `credentials: "include"`.
3. **Si** le navigateur envoie le cookie à l'API (API et site sur le même site) **et** que `AUTH_COOKIE_DOMAIN` est défini, l'API répond
   `X-Session-Cookie: active` : l'interface remplace aussitôt sa copie du jeton par une valeur factice (`cookie-session`).
   À partir de là, plus aucune copie lisible du jeton dans ce navigateur.
4. Sinon (API sur un autre site que l'interface, ex. `*.vercel.app` → `xxx.up.railway.app`), le navigateur n'envoie pas le cookie :
   il garde son jeton, comme avant. **Rien ne casse**, quel que soit le domaine par lequel on arrive.

Le passage se fait navigateur par navigateur : les personnes sur votre domaine passent au cookie seul, celles qui passent encore par
une adresse `*.vercel.app` gardent leur jeton.

## Ce qu'il vous reste à faire : un domaine commun (une fois)
Le cookie `SameSite=Lax` n'est envoyé que si l'API et le site sont sur le **même site** (même domaine enregistrable) :
`inovexa-erp.online` + `api.inovexa-erp.online` ✅ — `inovexa-erp.online` + `xxx.up.railway.app` ❌.
1. Chez l'hébergeur de l'API (Railway, Render…) : ajouter le domaine personnalisé `api.inovexa-erp.online` (enregistrement CNAME chez
   votre registraire), puis `API_PUBLIC_URL=https://api.inovexa-erp.online`.
2. API : `AUTH_COOKIE_DOMAIN=.inovexa-erp.online` (le cookie est alors aussi envoyé au serveur Next.js pour l'assistant IA, et le
   passage automatique au cookie seul s'active).
3. Interface (Vercel) : `NEXT_PUBLIC_API_URL=https://api.inovexa-erp.online`, reconstruire.
4. Vérifier : se connecter sur `https://inovexa-erp.online`, ouvrir les outils du navigateur › Application › Local Storage :
   `token` vaut `cookie-session` ; › Cookies : `inovexa_session` est `HttpOnly` + `Secure`. Le rapport de sécurité du démarrage
   n'affiche plus l'avertissement `[session]`.

## Variables
| Où | Variable | Rôle |
|---|---|---|
| API | `AUTH_COOKIE` | actif par défaut en production ; `false` pour couper (retour arrière), `true` pour l'activer hors production |
| API | `AUTH_COOKIE_DOMAIN=.exemple.tn` | domaine commun à l'API et au site : cookie envoyé aussi au serveur Next.js, et passage automatique au cookie seul |
| API | `AUTH_COOKIE_SAMESITE` | `lax` (défaut), `strict`, `none` (cookies tiers, de plus en plus bloqués : déconseillé) |
| API | `AUTH_TOKEN_IN_BODY=false` | ne plus JAMAIS renvoyer le jeton (valeur factice dès la connexion) — seulement si TOUS les sites sont sur le domaine de l'API |
| Interface | `NEXT_PUBLIC_AUTH_COOKIE` | actif par défaut ; `false` **au build** pour revenir au jeton seul |

## Anti-CSRF
Une requête qui modifie des données **et** n'a que le cookie doit porter un `Origin` (ou `Referer`) faisant partie de `FRONTEND_URL` /
`FRONTEND_URLS`, sinon `403 CSRF_ORIGIN`. Les requêtes avec un vrai jeton Bearer, et toutes les lectures, ne sont pas concernées.
Complété par `SameSite=Lax`.

## Renouvellement automatique (jeton de rafraîchissement rotatif)
Sans lui, la session dure `JWT_EXPIRES_IN` (12 h) puis la personne se reconnecte. Avec lui, le jeton d'accès devient court
(`JWT_EXPIRES_IN=30m`) et se renouvelle tout seul. **À activer seulement après le domaine commun** : un navigateur qui n'envoie pas le
cookie ne peut pas renouveler, et serait déconnecté toutes les 30 minutes.

| Où | Variable | Rôle |
|---|---|---|
| API | `AUTH_REFRESH=true` | pose un 2ᵉ cookie HttpOnly `inovexa_refresh`, limité au chemin `/auth` ; ouvre `POST /auth/refresh` |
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

Limite connue : la route de l'assistant IA (serveur Next.js) lit le cookie d'accès ; s'il vient d'expirer, l'assistant en ligne répond « session invalide » jusqu'au prochain
renouvellement (déclenché par n'importe quel autre appel de l'API) et l'écran bascule sur les réponses locales.

## Tests
- API : `test/e2e/cookie-session.e2e.js` (cookie seul, anti-CSRF), `cookie-upgrade.e2e.js` (actif par défaut, en-tête de passage, valeur
  factice, 401 sans cookie), `refresh-session.e2e.js` ; unitaires `test/unit/session-cookie.spec.ts`.
- Interface : `frontend/tests/cookie-auth.test.ts` (actif par défaut, abandon de la copie du jeton seulement sur confirmation).
- Recette dans Chrome (HTTPS, cookies `Secure`) des deux cas : interface sur le même site que l'API → passage au cookie seul, écrans
  rechargés connectés, écriture acceptée, cookie invisible pour JavaScript, déconnexion ; interface sur un autre site → jeton conservé,
  application fonctionnelle.
