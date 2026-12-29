# INTERNATIONAL_SEO_STRATEGY — architecture des langues et des marchés

## 1. Principe : langue de l'application ≠ langue de référencement ≠ pays visé

Trois choses distinctes, qu'il ne faut pas confondre :

| Notion | Définition | État |
|---|---|---|
| **Langue de l'application** | les langues dans lesquelles un utilisateur peut utiliser l'ERP | français, anglais, espagnol (`users.language`) |
| **Langue de référencement** | les langues dans lesquelles le site public cherche à être trouvé | français, anglais, espagnol |
| **Pays ou région visés** | où se trouvent les entreprises qu'on veut atteindre | Tunisie, Afrique du Nord, Europe, Golfe, Moyen-Orient, Amérique du Sud |

Une même langue sert plusieurs pays (l'anglais sert le Golfe, le Moyen-Orient, l'Europe) et un pays peut être servi par plusieurs langues (Tunisie : français et anglais). Le site ne crée donc **pas** une copie de page par pays ; il a une page par langue et, pour chaque région, une page de contenu qui dit ce que le produit fait et ne fait pas dans ces pays.

**Arabe.** L'arabe n'est ni une langue de l'application (le dépôt ne contient aucun caractère arabe ; une migration antérieure avait déjà supprimé `sectors.nameAr`) ni une langue de référencement : la consigne est de ne cibler aucun mot-clé arabe et de ne créer aucune stratégie de pages arabes. La v17 ne supprime aucune fonction, traduction ni langue. Le jour où l'arabe sera ajouté à l'application, il faudra une interface de droite à gauche et des pages dédiées : c'est un chantier produit, pas un réglage de référencement.

## 2. Architecture des adresses

| Langue | Adresse | Exemple |
|---|---|---|
| Français | sans préfixe | `/products`, `/sectors/commerce`, `/markets/tunisia`, `/blog/top-erp-tunisia-fr` |
| Anglais | préfixe `/en` | `/en/products`, `/en/markets/gulf`, `/en/blog/top-erp-tunisia` |
| Espagnol | préfixe `/es` | `/es/products`, `/es/markets/south-america`, `/es/blog/top-erp-tunisia-es` |

- **Hôte unique** `www.inovexa-erp.com` ; l'hôte sans `www` redirige en 308 (une seule étape).
- **Canonical** = adresse de la page elle-même, sans paramètre ni barre finale (sauf la racine).
- **hreflang** : trois langues et `x-default` = anglais (voir [HREFLANG_VALIDATION.md](HREFLANG_VALIDATION.md)).
- **Plan du site unique** avec alternates ; pas de plan par langue (173 adresses).
- **Articles** : langue donnée par le suffixe du slug (`-fr`, `-es`, sinon anglais) ; jamais de lien hreflang vers une traduction qui n'existe pas.
- **Changement de langue** : sélecteur dans l'en-tête et le pied de page, avec de vrais liens vers la même page dans l'autre langue ; le choix est mémorisé par cookie.

## 3. Règle sur les redirections de langue (v17)

> Une même adresse ne doit pas servir plusieurs langues.

- **Avant la v17** : toute page française sans préfixe était redirigée en 307 vers `/en` ou `/es` d'après un cookie puis la langue du navigateur.
- **Depuis la v17** : seule la **racine `/`** est redirigée ; elle ne l'est jamais pour un robot. Toute autre adresse sert sa propre langue, quel que soit le navigateur.
- **Pourquoi garder la racine** : un anglophone ou un hispanophone qui tape le nom de la marque arrive sur `/` ; l'envoyer vers sa langue est utile et ne gêne pas l'exploration (les robots reçoivent le français, les versions anglaise et espagnole sont atteignables par les hreflang et le plan du site).
- **Variante plus prudente, non appliquée** : supprimer aussi la redirection de la racine et proposer la langue par un bandeau non bloquant. Décision à valider ; elle est dans `frontend/lib/site/langRouting.ts`.

## 4. Pays et régions : les six pages de marché

Voir `docs/SEO-MARCHES.md` (faits vérifiés, ce que chaque page ne promet pas) et [COUNTRY_TARGETING_PLAN.md](COUNTRY_TARGETING_PLAN.md). En résumé : seule la Tunisie dispose de règles intégrées (TVA, timbre, retenue à la source, fichier TEIF, paie CNSS et IRPP) ; ailleurs, l'ERP gère la devise, les taux de TVA et l'identifiant fiscal choisis par l'entreprise, sans paie, sans facture électronique officielle, sans plan comptable national et sans interface arabe. **C'est dit en toutes lettres sur les pages.**

## 5. Ce qui est décidé de ne pas faire

| Option | Décision | Raison |
|---|---|---|
| Un domaine par pays (`.tn`, `.ma`, `.ae`…) | Non | disperse l'autorité (DR 0 aujourd'hui) ; une seule autorité à construire |
| Un sous-domaine par pays | Non | idem |
| Des hreflang avec région (`fr-TN`, `en-AE`) | Non | exigerait des copies par pays à contenu quasi identique ; la valeur est dans les pages de marché |
| Détection de pays par adresse IP | Non | contraire aux consignes de Google (le robot crawle surtout depuis les États-Unis) |
| Traduction automatique brute de tous les articles | Non | pages de faible qualité ; relire avant publication |
| Version arabe | Non | consigne ; chantier produit |
| Version portugaise | Étude seulement | consigne ; voir [COUNTRY_TARGETING_PLAN.md](COUNTRY_TARGETING_PLAN.md) §3 |

## 6. Feuille de route internationale

| Ordre | Action | Dépend de | Responsable |
|---|---|---|---|
| 1 | Mettre en ligne la v16 + v17, vérifier les redirections `.html` | votre déploiement | vous |
| 2 | Propriété de domaine dans Search Console, plan du site `www` | accès Search Console | vous |
| 3 | Relire les pages en espagnol par une personne qui lit la langue | relecteur | vous |
| 4 | Relancer Google Trends pour les 14 pays non mesurés (limite quotidienne levée) | un jour | moi ou vous |
| 5 | Obtenir des volumes par pays et langue pour les mots-clés P1 et P2 | outil payant | vous |
| 6 | Décider d'une page de marché plus fine (par pays) **seulement** si la Search Console montre des requêtes de ce pays sur la page de région | 28 jours de données | à décider |
| 7 | Décider du portugais **seulement** si une demande portugaise ou brésilienne *non homonyme* apparaît | données | à décider |
