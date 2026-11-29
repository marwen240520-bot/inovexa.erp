# Mise en production : environnements, variables, migrations, retour arrière

Ce document complète [OPERATIONS.md](OPERATIONS.md) (Docker, sauvegardes, secrets) et [SAAS-API.md](SAAS-API.md) (routes).
Adresse officielle du site : **https://www.inovexa-erp.com** (avec « www »). Le site est hébergé sur Vercel, l'API sur
Render, la base sur PostgreSQL. **Inovexa ERP est gratuit et 100 % en ligne** : aucun prestataire de paiement, aucune clé de
paiement, aucune notification de paiement à recevoir.

## 1. Quatre environnements, jamais mélangés

| Environnement | API | Base | Emails |
|---|---|---|---|
| Développement (poste) | `localhost:3001` | base locale | aucun (liens et codes écrits dans la console) |
| Tests automatisés | lancée par `test/e2e/run.sh` | base jetable créée puis supprimée | faux serveur SMTP local (`fakes.js`) |
| **Recette (staging)** | un service Render **séparé**, avec sa propre adresse publique | une base PostgreSQL **séparée** | boîte de test |
| Production | service Render de production | base de production | SMTP du domaine officiel |

Règles : jamais d'identifiant de production dans un test ; une base de recette ne contient pas de données de clients réels ;
les secrets (`JWT_SECRET`, SMTP) sont différents d'un environnement à l'autre.

## 2. Variables d'environnement

### 2.1 API (Render) — production et recette, avec des valeurs différentes

| Variable | Obligatoire | Rôle |
|---|---|---|
| `NODE_ENV=production` | oui | Sans elle : schéma synchronisé automatiquement, Swagger public, clé de session de développement. |
| `DATABASE_URL` | oui | Base PostgreSQL de CET environnement. `DB_SSL=true` si l'hébergeur l'impose. |
| `JWT_SECRET` | oui | 48 octets aléatoires au moins (`openssl rand -base64 48`). Différente par environnement. La changer déconnecte tout le monde. |
| `FRONTEND_URL` | oui | `https://www.inovexa-erp.com` en production (liens des emails — code, mot de passe oublié, **invitations d'équipe** —, CORS). `FRONTEND_URLS` pour d'autres origines (ex. `https://inovexa-erp.com`). |
| `API_PUBLIC_URL` | recommandé | Adresse publique https de l'API (ex. `https://api.inovexa-erp.com`). Sur Render, `RENDER_EXTERNAL_URL` sert à défaut. |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_SECURE`, `SMTP_USER`, `SMTP_PASS`, `SMTP_FROM` | oui | Codes de vérification, mot de passe oublié, invitations d'équipe, alertes de sécurité, avis de suspension. En production, sans SMTP, une invitation d'équipe est refusée (503 `MAIL_NOT_CONFIGURED`) et le code de vérification n'est pas demandé. `SMTP_FROM` : une adresse du domaine officiel (SPF / DKIM / DMARC configurés chez le fournisseur). |
| `GOOGLE_CLIENT_ID`, `APPLE_CLIENT_ID` | non | Connexion Google / Apple. |
| `TRUST_PROXY` | non | Nombre de relais devant l'API (1 par défaut ; 2 derrière un CDN en plus). |
| `JWT_EXPIRES_IN`, `CONTACT_EMAIL`, `POS_REQUIRE_SESSION`, `ENABLE_SWAGGER`, `DB_MIGRATIONS_RUN` | non | Voir `.env.example`. |
| `BACKUP_PASSPHRASE`, `BACKUP_S3_URI`, `BACKUP_S3_ENDPOINT` | recommandé | Sauvegardes chiffrées hors serveur (OPERATIONS.md § 3). |

Les anciennes variables de paiement (`PADDLE_*`, `FLOUCI_*`, `ONLINE_PAYMENT_PROVIDER`) et `SAAS_SWEEP` ne sont plus lues :
retirez-les de Render.

### 2.2 Site (Vercel)

| Variable | Rôle |
|---|---|
| `NEXT_PUBLIC_API_URL` | Adresse publique de l'API de CET environnement. |
| `NEXT_PUBLIC_SITE_URL` | `https://www.inovexa-erp.com` (liens canoniques, sitemap). C'est aussi la valeur par défaut du code. |
| `ANTHROPIC_API_KEY`, `ANTHROPIC_MODEL`, `AI_RATE_LIMIT` | Assistant IA (clé **secrète**, côté serveur Vercel uniquement). |
| `NEXT_PUBLIC_DEMO_VIDEO_BASE` | Facultatif : adresse d'hébergement des vidéos de démonstration. |

Le domaine `www.inovexa-erp.com` est le domaine principal du projet Vercel ; `inovexa-erp.com` (sans www) redirige vers lui.
L'adresse `*.vercel.app` n'est communiquée à aucun client. Les anciennes adresses `/pricing`, `/subscription`,
`/dashboard/billing`, `/admin/plans` et `/admin/payments` redirigent d'elles-mêmes (`frontend/next.config.js`).

## 3. Disponibilité et surveillance

1. **Contrôle de santé** : `GET /health` répond 200 quand l'API ET la base répondent, 503 sinon (sans session, aucune donnée
   de client). Il sert au `HEALTHCHECK` de `Dockerfile.backend` ; déclarez-le aussi comme « Health Check Path » sur Render.
2. **L'API ne devrait pas dormir.** Un service Render gratuit s'endort après 15 minutes sans trafic et met 30 à 60 secondes à
   se réveiller : la première personne qui se connecte attend. En production, préférez une instance **toujours allumée**
   (Render « Starter » ou plus).
3. **Surveillance** : un moniteur externe sur `GET /health` (alerte si indisponible) ; au démarrage, l'API écrit dans ses
   journaux le rapport de sécurité de sa configuration (aussi dans Administration › Réglages › Sécurité du serveur).

## 4. Recette fonctionnelle (avant chaque mise en production)

Sur le site de recette :
1. S'inscrire (email, puis Google si configuré), saisir le code reçu par email : l'ERP s'ouvre, **gratuit, sans échéance**.
2. Ouvrir « Modules et secteur » : changer de secteur, ouvrir et fermer des modules ; vérifier qu'un module fermé refuse
   l'écriture.
3. Équipe : inviter une adresse de test, ouvrir le lien reçu, créer le compte ; vérifier qu'un commercial ne peut pas
   enregistrer un règlement sans le droit `documents:pay`.
4. Administration : suspendre puis réactiver le compte de test ; le client suspendu arrive sur « Mon compte ».
5. Une page de chaque module, les factures (PDF), la caisse.

## 5. Migrations : plan et retour arrière

Les migrations s'appliquent **au démarrage de l'API** (sauf `DB_MIGRATIONS_RUN=false`). Elles sont purement additives
(nouvelles tables, colonnes facultatives, index) ; aucune donnée existante n'est modifiée :

| Migration | Contenu |
|---|---|
| `1796000000000-PaddleBilling` | Historique : tables `paddle_subscriptions`, `payment_webhook_events` et colonnes de l'ancien paiement. Conservées mais **plus lues** : l'ERP est gratuit. |
| `1796100000000-TeamInvitations` | Table `team_invitations` (invitations d'équipe par lien à usage unique). |

Le passage à l'ERP gratuit ne demande **aucune migration** : les anciennes tables et colonnes du paiement restent en place,
le code ne les lit plus, et les comptes encore marqués « essai » ou « essai expiré » sont lus comme actifs.

Avant : sauvegarde complète vérifiée (`npm run backup`, puis `npm run restore:check` sur une base jetable). Vérification
préalable : appliquer les migrations sur une **copie** de la base de production (`pg_dump | psql` vers une base jetable), puis
`npm run migration:generate -- CiCheck` doit répondre « déjà à jour ».
Retour arrière : redéployer la version précédente de l'API **suffit** (les tables et colonnes ajoutées sont ignorées par
l'ancien code). Pour retirer le schéma ajouté : `npm run migration:revert` une fois par migration, dans l'ordre inverse — ce
qui supprime les invitations en attente, mais aucun compte ni aucune donnée de gestion.

## 6. Ordre de déploiement et retour arrière

1. Sauvegarde vérifiée de la base de production ; noter le commit actuellement en production.
2. Recette : déployer la branche, dérouler le § 4.
3. Production : vérifier les variables du § 2, déployer l'**API** (les migrations s'appliquent), contrôler `GET /health` et
   le rapport de sécurité du démarrage, puis déployer le **site**.
4. Contrôles : connexion, une page de chaque module, « Mon compte », administration › Réglages.
Retour arrière : redéployer le commit noté à l'étape 1 sur Render puis sur Vercel (les deux gardent l'historique des
déploiements) ; la base n'a pas besoin d'être restaurée. Restauration de la base seulement en cas de corruption de données.

## 7. Sauvegardes et reprise après incident

Voir OPERATIONS.md § 3 : sauvegarde quotidienne chiffrée hors serveur (workflow `backup.yml`), essai de restauration régulier
(`npm run restore:check`). Objectif conseillé : perte maximale d'un jour de données, remise en service en moins de quatre
heures (nouvelle base restaurée + redéploiement de l'API avec `DATABASE_URL` mise à jour). Les secrets (variables Render et
Vercel, SMTP) se conservent dans un gestionnaire de mots de passe, jamais dans le dépôt.
