# Mise en production : environnements, variables, paiement Paddle, migrations, retour arrière

Ce document complète [OPERATIONS.md](OPERATIONS.md) (Docker, sauvegardes, secrets) et [SAAS-API.md](SAAS-API.md) (routes).
Adresse officielle du site : **https://www.inovexa-erp.com** (avec « www »). Le site est hébergé sur Vercel, l'API sur
Render, la base sur PostgreSQL. Paddle est le **seul** prestataire de paiement en ligne ; cette version n'accepte que des
identifiants du **bac à sable** (aucun paiement réel possible tant que le code n'a pas été modifié volontairement).

## 1. Quatre environnements, jamais mélangés

| Environnement | API | Base | Paddle | Emails |
|---|---|---|---|---|
| Développement (poste) | `localhost:3001` | base locale | aucun, ou faux Paddle des tests | aucun (liens écrits dans la console) |
| Tests automatisés | lancée par `test/e2e/run.sh` | base jetable créée puis supprimée | faux Paddle local (`fake-paddle.js`) | faux serveur SMTP local |
| **Recette (staging)** | un service Render **séparé**, avec sa propre adresse publique | une base PostgreSQL **séparée** | **bac à sable** (clés `pdl_sdbx_…`, `test_…`) | boîte de test |
| Production | service Render de production | base de production | Paddle **Live** — pas encore activé | SMTP du domaine officiel |

Règles : jamais de clé du bac à sable sur l'API ou la base de production ; jamais de clé Live ailleurs qu'en production ;
jamais d'identifiant de production dans un test ; une base de recette ne contient pas de données de clients réels.

## 2. Variables d'environnement

### 2.1 API (Render) — production et recette, avec des valeurs différentes

| Variable | Obligatoire | Rôle |
|---|---|---|
| `NODE_ENV=production` | oui | Sans elle : schéma synchronisé automatiquement, Swagger public, clé de session de développement. |
| `DATABASE_URL` | oui | Base PostgreSQL de CET environnement. `DB_SSL=true` si l'hébergeur l'impose. |
| `JWT_SECRET` | oui | 48 octets aléatoires au moins (`openssl rand -base64 48`). Différente par environnement. La changer déconnecte tout le monde. |
| `FRONTEND_URL` | oui | `https://www.inovexa-erp.com` en production (liens des emails, CORS). `FRONTEND_URLS` pour d'autres origines (ex. `https://inovexa-erp.com`). |
| `API_PUBLIC_URL` | oui | Adresse publique https de l'API (ex. `https://api.inovexa-erp.com`) : c'est elle que Paddle appelle. Sur Render, `RENDER_EXTERNAL_URL` sert à défaut. |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_SECURE`, `SMTP_USER`, `SMTP_PASS`, `SMTP_FROM` | oui | Codes de vérification, mot de passe oublié, invitations d'équipe, reçus, alertes de prélèvement. `SMTP_FROM` : une adresse du domaine officiel (SPF / DKIM / DMARC configurés chez le fournisseur). |
| `PADDLE_ENV=sandbox` | recette | Seule valeur acceptée par cette version. |
| `PADDLE_API_KEY` | recette | Clé d'API du bac à sable (`pdl_sdbx_apikey_…`) — **secret**. |
| `PADDLE_WEBHOOK_SECRET` | recette | Clé secrète de la destination de notification (`pdl_ntfset_…`) — **secret**. |
| `PADDLE_CLIENT_TOKEN` | recette | Jeton côté client (`test_…`) — public, remis au navigateur par l'API. |
| `PADDLE_TAX_MODE` | non | `external` (défaut : prix hors taxes, la taxe du pays du client est ajoutée par Paddle), `internal`, `account_setting`. |
| `GOOGLE_CLIENT_ID`, `APPLE_CLIENT_ID` | non | Connexion Google / Apple. |
| `TRUST_PROXY` | non | Nombre de relais devant l'API (1 par défaut ; 2 derrière un CDN en plus). |
| `JWT_EXPIRES_IN`, `CONTACT_EMAIL`, `POS_REQUIRE_SESSION`, `ENABLE_SWAGGER`, `DB_MIGRATIONS_RUN`, `SAAS_SWEEP` | non | Voir `.env.example`. |
| `BACKUP_PASSPHRASE`, `BACKUP_S3_URI`, `BACKUP_S3_ENDPOINT` | recommandé | Sauvegardes chiffrées hors serveur (OPERATIONS.md § 3). |

En production, **tant que Paddle Live n'est pas activé**, ne définissez aucune variable `PADDLE_*` : le bouton « Payer » reste
fermé (« paiement en ligne en cours d'activation ») et les abonnements en cours ne sont pas touchés. L'administrateur peut,
en attendant, activer les paiements hors ligne (Réglages › Paiements hors ligne) et les valider lui-même.

### 2.2 Site (Vercel)

| Variable | Rôle |
|---|---|
| `NEXT_PUBLIC_API_URL` | Adresse publique de l'API de CET environnement. |
| `NEXT_PUBLIC_SITE_URL` | `https://www.inovexa-erp.com` (liens canoniques, sitemap). C'est aussi la valeur par défaut du code. |
| `ANTHROPIC_API_KEY`, `ANTHROPIC_MODEL`, `AI_RATE_LIMIT` | Assistant IA (clé **secrète**, côté serveur Vercel uniquement). |
| `NEXT_PUBLIC_DEMO_VIDEO_BASE` | Facultatif : adresse d'hébergement des vidéos de démonstration. |

Aucune variable Paddle côté site : le jeton public vient de l'API. Le domaine `www.inovexa-erp.com` est le domaine principal
du projet Vercel ; `inovexa-erp.com` (sans www) redirige vers lui. L'adresse `*.vercel.app` n'est communiquée à aucun client.

### 2.3 Paddle

Bac à sable (recette) : clé d'API, jeton côté client, destination de notification vers
`https://<API de recette>/public/payments/paddle/webhook` (événements : `transaction.completed`,
`transaction.payment_failed`, `transaction.canceled`, tous les `subscription.*`, `adjustment.created`, `adjustment.updated`),
lien de paiement par défaut vers la page `/subscription` du site de recette. Les produits et les prix sont créés par le
serveur à partir des formules (devise des formules : USD ; Paddle n'encaisse pas en dinars).

Live (plus tard, décision à part) : compte Paddle vérifié et domaine `www.inovexa-erp.com` approuvé ; clés Live créées dans le
compte Live ; mêmes destination et lien de paiement côté Live ; catégorie fiscale des produits approuvée ; **modification
volontaire du code** (`paddle-gateway.service.ts` et `frontend/lib/paddle.ts` refusent aujourd'hui toute clé Live) ; un premier
paiement réel de contrôle, remboursé.

## 3. Notifications de Paddle : ce qui garantit qu'aucun paiement n'est perdu

Paddle attend une réponse en moins de **5 secondes** et réessaie sinon (bac à sable : 3 essais en 2 minutes ; Live : 60 essais
sur environ 2 jours). L'architecture retenue :

1. **L'API ne doit pas dormir.** Un service Render gratuit s'endort après 15 minutes sans trafic et met 30 à 60 secondes à se
   réveiller : la notification échoue. En production, l'API tourne sur une instance **payante, toujours allumée** (Render
   « Starter » ou plus), avec le contrôle de santé `GET /health` (200 quand l'API et la base répondent). Un « ping » externe
   sur une instance gratuite n'est pas une solution fiable (redémarrages, déploiements).
2. **La route répond vite.** `POST /public/payments/paddle/webhook` vérifie la signature, **enregistre** la notification
   (`payment_webhook_events`), puis la traite. Si le traitement dépasse 3 secondes, la réponse « reçue » part quand même et
   il se termine en arrière-plan.
3. **Rien n'est traité deux fois.** Identifiant d'événement unique, index unique sur la transaction, ligne verrouillée.
4. **Rien n'est oublié.** Toutes les 10 minutes, le balayage (a) reprend les notifications enregistrées dont le traitement a
   échoué ou a été interrompu, (b) demande à Paddle de **renvoyer** celles qu'il n'a pas pu livrer. Dans les deux cas
   l'abonnement n'est ouvert que par une notification dont la signature a été vérifiée. L'administrateur peut déclencher la
   même chose à la main (Paiements › « Redemander à Paddle », ou Maintenance › balayage).
5. **Surveillance.** Un moniteur externe sur `GET /health` (alerte si indisponible) ; dans l'administration, la liste de
   contrôle du paiement en ligne indique si des notifications sont reçues ; la table `payment_webhook_events` garde l'état
   (`processed`, `ignored`, `failed`) et l'erreur de chaque notification.

## 4. Essayer Paddle pour de bon (recette uniquement)

1. Créer le service Render de recette et sa base ; y définir les variables du § 2.1 (clés du **bac à sable**).
2. Dans le bac à sable Paddle : jeton côté client, destination de notification vers l'API de recette, lien de paiement par défaut.
3. Sur le site de recette : s'inscrire, choisir une formule, payer avec une carte de test de Paddle (ex. `4242 4242 4242 4242`),
   vérifier que le compte s'ouvre **seulement** après la notification ; puis tester le simulateur de notifications de Paddle
   (renouvellement, échec de prélèvement, résiliation, remboursement) et un changement de formule.
Options sûres pour recevoir de vraies notifications : (a) l'API de recette publique ci-dessus — recommandée ; (b) le simulateur
de Paddle pointé sur cette même API. Un tunnel depuis un poste de développement exposerait le poste : à n'utiliser qu'avec
l'accord explicite du responsable, jamais vers la production.

## 5. Migrations : plan et retour arrière

Les migrations s'appliquent **au démarrage de l'API** (sauf `DB_MIGRATIONS_RUN=false`). Celles de cette version sont purement
additives (nouvelles tables, colonnes facultatives, index) ; aucune donnée existante n'est modifiée :

| Migration | Contenu |
|---|---|
| `1796000000000-PaddleBilling` | Tables `paddle_subscriptions`, `payment_webhook_events` ; colonnes `users.paddleCustomerId`, `plans.paddleProductId`, `plans.paddlePrices`, `subscription_payments.providerSubscriptionRef` ; index unique sur la transaction Paddle. |
| `1796100000000-TeamInvitations` | Table `team_invitations` (invitations d'équipe par lien à usage unique). |

Avant : sauvegarde complète vérifiée (`npm run backup`, puis `npm run restore:check` sur une base jetable). Vérification
préalable : appliquer les migrations sur une **copie** de la base de production (`pg_dump | psql` vers une base jetable), puis
`npm run migration:generate -- CiCheck` doit répondre « déjà à jour ».
Retour arrière : redéployer la version précédente de l'API **suffit** (les tables et colonnes ajoutées sont ignorées par
l'ancien code). Pour retirer le schéma ajouté : `npm run migration:revert` une fois par migration, dans l'ordre inverse — ce
qui supprime les invitations en attente et le journal des notifications, mais aucun paiement ni aucun compte.
Les paiements historiques (Flouci, Konnect, hors ligne) et les droits des clients abonnés ne sont concernés par aucune migration.

## 6. Ordre de déploiement et retour arrière

1. Sauvegarde vérifiée de la base de production ; noter le commit actuellement en production.
2. Recette : déployer la branche, dérouler le § 4 et la recette fonctionnelle des modules.
3. Production : vérifier les variables du § 2 (aucune `PADDLE_*` tant que Live n'est pas décidé), déployer l'**API** (les
   migrations s'appliquent), contrôler `GET /health` et le rapport de sécurité du démarrage, puis déployer le **site**.
4. Contrôles : connexion, une page de chaque module, page Abonnement, administration › Réglages (liste de contrôle).
Retour arrière : redéployer le commit noté à l'étape 1 sur Render puis sur Vercel (les deux gardent l'historique des
déploiements) ; la base n'a pas besoin d'être restaurée. Restauration de la base seulement en cas de corruption de données.

## 7. Sauvegardes et reprise après incident

Voir OPERATIONS.md § 3 : sauvegarde quotidienne chiffrée hors serveur (workflow `backup.yml`), essai de restauration régulier
(`npm run restore:check`). Objectif conseillé : perte maximale d'un jour de données, remise en service en moins de quatre
heures (nouvelle base restaurée + redéploiement de l'API avec `DATABASE_URL` mise à jour). Les secrets (variables Render et
Vercel, clés Paddle, SMTP) se conservent dans un gestionnaire de mots de passe, jamais dans le dépôt.
