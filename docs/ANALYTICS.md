# Mesure d'audience (Google Analytics 4) du site public

Ajoutée en v18 (29 décembre 2026). **Désactivée tant que l'identifiant de mesure n'est pas fourni** : aucun bandeau, aucun script, aucune requête vers Google,
aucune règle de sécurité ajoutée. Dès que l'identifiant est posé, la mesure est active sur les **pages publiques seulement**, et **après l'accord du visiteur**.

## 1. Mettre l'identifiant (3 minutes)

1. **Trouver l'identifiant** : Google Analytics → Administration → Flux de données → votre flux « Web » → « ID de mesure » (de la forme `G-ABCDE12345`).
   Les intitulés peuvent changer chez Google ; c'est bien l'identifiant qui commence par `G-` (pas un `UA-…`, ancien format qui n'est plus accepté).
2. **Le déclarer sur Vercel** : projet → Settings → Environment Variables → nom `NEXT_PUBLIC_GA_MEASUREMENT_ID`, valeur `G-ABCDE12345`, environnement
   « Production » (ajoutez « Preview » si vous voulez la voir sur les déploiements d'essai).
3. **Redéployer** : la valeur est **figée au build** (comme `NEXT_PUBLIC_SITE_URL`). Un simple enregistrement de la variable ne change rien tant que le site n'est
   pas reconstruit (Deployments → ⋯ → Redeploy).
4. **Vérifier** (voir §6).

Autres cas : Docker (`NEXT_PUBLIC_GA_MEASUREMENT_ID` dans le `.env` à côté de `docker-compose.yml`, puis `docker compose up -d --build`), développement local
(`.env` du dossier `frontend/`). Un identifiant mal formé (vide, `UA-…`, adresse, code) est ignoré : la mesure reste inactive, sans erreur.

## 2. Ce qui se passe chez le visiteur

| Moment | Ce que fait le site |
|---|---|
| Première visite | Une bannière en bas de l'écran : « Accepter » et « Refuser » (même taille, même poids), lien « En savoir plus » vers la section « cookies » de la politique de confidentialité. |
| Avant tout choix | **Aucun script de Google, aucun cookie de mesure, aucune requête vers Google.** |
| « Accepter » | Le script Google est chargé, les pages vues sont comptées. Le choix est gardé dans le navigateur (`localStorage`, clé `inovexa:analytics-consent`) : la bannière ne revient pas. |
| « Refuser » | Rien n'est chargé. Si Google l'avait été pendant la visite, la mesure est coupée aussitôt et les cookies `_ga` et `_ga_<identifiant>` sont effacés (hôte et domaines parents). |
| Changer d'avis | Le pied de page contient « Gérer les cookies » (« Cookie settings », « Gestionar cookies ») : il rouvre la bannière, le clavier y arrive directement. |
| Stockage du navigateur bloqué | Le choix n'est pas gardé : il vaut jusqu'au prochain rechargement de la page (la bannière disparaît après le clic, puis revient au rechargement). |

Les textes de la bannière et du lien sont en français, anglais et espagnol (`content/site/i18n/{fr,en,es}.json`, section `analytics`).

## 3. Ce qui est mesuré, et ce qui ne l'est pas

- **Mesuré** : pages vues des pages publiques (accueil, produits, secteurs, marchés, blog, mentions légales, politique de confidentialité), avec les données
  habituelles de Google Analytics 4 (page, langue, appareil, origine de la visite).
- **Jamais mesuré** : l'ERP connecté (tableau de bord, ventes, comptabilité, stock, RH…), les écrans d'accès (`/auth/*`), l'assistant de configuration et la
  caisse. Le composant n'est monté que dans la mise en page des pages publiques et dans l'accueil, et la politique de sécurité n'ouvre Google que sur ces pages
  (§4). Aucune donnée d'une société cliente ne part vers Google.
- **Publicité désactivée** : stockage publicitaire refusé (`ad_storage`, `ad_user_data`, `ad_personalization` = `denied`), signaux Google et personnalisation
  publicitaire coupés (`allow_google_signals:false`, `allow_ad_personalization_signals:false`).
- **Pas de Consent Mode « avancé »** : avant l'accord, aucun signal n'est envoyé à Google (même sans cookie). Conséquence : les visiteurs qui refusent ne
  figurent pas du tout dans les rapports ; les chiffres de GA4 sont donc inférieurs aux visites réelles.
- **Pas d'événements personnalisés** : seules les pages vues sont comptées. L'inscription, les clics sur les boutons ou le visionnage de la vidéo ne sont pas
  suivis (voir « Pistes » plus bas).

## 4. Politique de sécurité (CSP)

`proxy.ts` construit la politique à chaque requête. Avec un identifiant **et** sur une page publique seulement, il ajoute les origines demandées par le guide
« Content Security Policy » de Google (Google Analytics sans publicité) :

| Directive | Origines ajoutées |
|---|---|
| `script-src` | `https://www.googletagmanager.com` |
| `img-src` | `https://www.googletagmanager.com`, `https://*.google-analytics.com` |
| `connect-src` | `https://www.googletagmanager.com`, `https://*.google-analytics.com`, `https://*.google.com` |

Sans identifiant, ou sur `/auth/*`, `/dashboard/*` et toutes les pages connectées, **la politique ne change pas** : une page connectée ne pourrait de toute façon
pas parler à Google. Le script d'initialisation et le script `gtag.js` portent le « nonce » de la requête.

## 5. Pages vues dans un site Next.js

Le site change de page sans rechargement complet. La balise envoie la première page vue au chargement ; les suivantes sont comptées par la « mesure améliorée »
de GA4 (Flux de données → Mesures améliorées → Pages vues → « Les pages changent en fonction des événements d'historique du navigateur »), activée par défaut
chez Google. **Ne pas ajouter d'événement `page_view` à la main** : les pages seraient comptées en double. Si vous avez désactivé cette option dans GA4, seules
les entrées de page sont comptées.

## 6. Vérifier que ça marche

1. Ouvrez le site en navigation privée : la bannière apparaît. Dans les outils du navigateur (onglet Réseau), **aucune** requête vers `google` ou
   `googletagmanager` à ce stade.
2. Cliquez « Accepter » : les requêtes `gtag/js` puis `collect` apparaissent. Dans GA4 → Rapports → Temps réel, votre visite s'affiche en quelques secondes.
3. Cliquez « Gérer les cookies » puis « Refuser » : les cookies `_ga…` disparaissent (onglet Application → Cookies) et plus aucune requête `collect` ne part.
4. Un bloqueur de publicités ou de traqueurs bloque Google : rien ne s'affichera dans GA4 pour ces visiteurs. C'est attendu.

## 7. Retour arrière

Supprimer la variable `NEXT_PUBLIC_GA_MEASUREMENT_ID` et redéployer : la bannière, le lien « Gérer les cookies », le script, les règles de sécurité et la
mention « Google Analytics » de la politique de confidentialité disparaissent ensemble. Les cookies `_ga` déjà déposés chez des visiteurs ne sont plus utilisés
et expirent d'eux-mêmes ; le choix gardé dans leur navigateur est sans effet.

## 8. Politique de confidentialité

Les trois pages (`content/site/pages/privacy.{fr,en,es}.json`) restent **vraies dans les deux états** :
- toujours : le paragraphe sur la page d'accueil adaptée au pays (pays déduit de l'adresse IP par l'hébergeur, ni enregistré ni stocké) ;
- seulement quand l'identifiant existe : un bloc `"only":"analytics"` décrit la mesure d'audience (Google Analytics 4, accord préalable, cookies `_ga`, retrait
  possible depuis le pied de page). `lib/site/conditionalBlocks.ts` retire ce bloc quand la mesure est inactive.

Ce document décrit le fonctionnement technique ; ce n'est pas un avis juridique. Pour des visiteurs européens (RGPD, directive ePrivacy), faites relire le texte de
la politique et le contrat de traitement des données de Google Analytics par votre conseil ou votre délégué à la protection des données.

## 9. Fichiers et tests

| Fichier | Rôle |
|---|---|
| `frontend/lib/site/analytics.ts` | identifiant (validation), clé du choix, règles de sécurité, script d'initialisation, effacement des cookies |
| `frontend/lib/site/conditionalBlocks.ts` | retire des pages les blocs réservés à une fonction inactive |
| `frontend/components/site/AnalyticsConsent.tsx`, `SiteAnalytics.tsx`, `CookieSettingsButton.tsx`, `analytics-consent.css` | bannière, montage côté serveur (nonce, textes), lien du pied de page |
| `frontend/proxy.ts` | ajoute les origines de Google à la politique de sécurité des pages publiques |
| `frontend/tests/site-analytics.test.ts` | 37 tests : validation de l'identifiant, listes de sécurité, script exécuté dans un bac à sable, lecture/écriture du choix, effacement des cookies, politique de confidentialité vraie avec et sans mesure, aucun script avant l'accord |
| `frontend/e2e/analytics-consent.spec.ts` | navigateur réel : série « inactive » (2 tests, build sans identifiant) et série « active » (7 tests, build avec `NEXT_PUBLIC_GA_MEASUREMENT_ID=G-TEST123456` et `E2E_GA_MEASUREMENT_ID=G-TEST123456`) |

Les tests du navigateur interceptent les requêtes vers Google (faux script `gtag`) : **aucun test n'a joint le vrai Google Analytics** (aucun identifiant réel n'a
été fourni). Le comportement de GA4 lui-même (rapport Temps réel, mesure améliorée) est à confirmer par vous après la mise en ligne (§6).

## 10. Pistes (non faites)

- Événements GA4 sur les actions utiles (clic « Créer un compte », envoi du formulaire d'inscription, lecture de la vidéo) : demandent de décider quoi mesurer.
- Lier la Search Console à la propriété GA4 (réglage chez Google, pas dans le code).
- Consent Mode « avancé » (mesure sans cookie des visiteurs qui refusent) : à décider avec votre conseil juridique ; il envoie des signaux à Google avant l'accord.
