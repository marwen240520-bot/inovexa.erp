# BACKLINK_STRATEGY — gagner des liens sans prendre de risque

## 1. État actuel

| Donnée | Valeur | Source |
|---|---|---|
| Domain Rating (Ahrefs) de `inovexa-erp.com` | **0** | Ahrefs, outil gratuit, 25 décembre 2026 |
| Domain Rating de `www.inovexa-erp.com` | **0** | idem |
| Liens entrants, domaines référents, ancres, liens cassés | **non disponibles** | Ahrefs : offre gratuite (le Site Explorer exige un abonnement) ; Semrush : 0 unité d'API ; le rapport « Liens » de la Search Console n'est pas exposé par le connecteur Windsor |
| Autorité des concurrents (Domain Rating) | 59 à 96 | tableau de [COMPETITOR_ANALYSIS.md](COMPETITOR_ANALYSIS.md) |

Le Domain Rating est une mesure **d'Ahrefs**, pas de Google : il indique l'ordre de grandeur, pas un facteur de classement. Un DR de 0 dit que l'outil ne voit pratiquement aucun lien vers le site ; il ne dit pas combien il y en a. **La première action est donc de lire le rapport « Liens » dans la Search Console** (menu Liens → « Principaux sites sources » et « Pages les plus liées »).

## 2. Règle de conduite

Google définit le « link spam » comme la création de liens, vers ou depuis un site, principalement pour manipuler le classement. Parmi les pratiques citées dans ses règles anti-spam (consultées le 25 décembre 2026) : acheter ou vendre des liens, échanger des liens de façon excessive, créer des liens automatiquement, utiliser des annuaires ou signets de faible qualité, publier des articles invités ou communiqués payés avec ancres optimisées, diffuser des liens en pied de page ou dans des widgets. Un lien payé n'est pas une infraction s'il porte `rel="sponsored"` ou `rel="nofollow"`.

Conséquences pour ce plan :

1. **Aucun lien acheté**, aucun réseau de sites, aucun échange systématique, aucun lien automatisé.
2. **Aucune inscription en masse** dans des annuaires : peu d'annuaires, tous pertinents (logiciels de gestion, Tunisie, PME).
3. **Aucun faux avis, aucune note inventée.** Le site n'affiche aucun avis ni note ; l'audit signale toute note ou tout avis dans les données structurées (`avis-ou-note`).
4. **Ancres naturelles** : le nom de la marque ou l'adresse, pas une expression exacte répétée.
5. **Affiliation déclarée** : quand un lien vient d'une organisation liée à l'éditeur, le dire.

## 3. Ce qui est déjà fait

| Action | Effet | Preuve |
|---|---|---|
| Les 71 anciennes adresses `.html` (8 pages et 63 articles de l'ancien site) redirigent en 301 vers leurs équivalents | les liens externes existants vers l'ancien site ne sont pas perdus | `frontend/tests/site-legacy-urls.test.ts` ; sonde : `/blog-best-open-source-erp.html` → 301 `/en/blog/best-open-source-erp` |
| Hôte unique `www` (308 depuis l'hôte sans `www`) | tous les liens se cumulent sur une seule adresse | v15 |
| Profils officiels déclarés dans `sameAs` (TikTok, X, Facebook) | aide Google à rattacher les profils au site | `frontend/lib/site/seo.ts` |
| Aucune note ni avis inventé | aucun risque de pénalité pour données structurées trompeuses | audit |

## 4. Plan d'action

Légende : **Effort** (faible, moyen, élevé), **Risque** (faible, moyen), **Dépend de** (ce qu'il faut avant).

| # | Action | Pourquoi | Effort | Risque | Dépend de | Priorité |
|---|---|---|---|---|---|---|
| 1 | Lire le rapport « Liens » de la Search Console et noter les domaines référents actuels | connaître la base de départ | faible | aucun | vous | **P1** |
| 2 | Vérifier dans la Search Console, rapport « Pages », qu'aucune ancienne adresse `.html` n'est en 404 (7 et 28 jours après la mise en ligne) | ne perdre aucun lien existant | faible | aucun | mise en ligne | **P1** |
| 3 | Créer **un profil produit** sur un petit nombre d'annuaires de logiciels : Capterra (profil gratuit d'après sa page de transparence), puis G2, SourceForge et Appvizer | visibilité auprès d'acheteurs qui comparent ; lien et trafic de référence ; **à vérifier avant inscription** : conditions, gratuité et qualification des liens (beaucoup sont `nofollow` ou sponsorisés : leur valeur est le trafic, non un « gain de classement » promis) | moyen | faible | votre accord pour créer les comptes | **P1** |
| 4 | Demander de **vrais avis** aux utilisateurs réels, sans incitation cachée, et les publier tels quels sur ces annuaires | preuve sociale honnête | moyen | moyen si mal fait | utilisateurs réels | P2 |
| 5 | Faire citer le produit par les organisations liées à l'éditeur (association, réseau professionnel, laboratoire) sur leurs sites, avec l'affiliation indiquée | quelques liens fiables, cohérence de l'entité ; valeur de classement limitée | faible | faible si l'affiliation est dite | vous | P2 |
| 6 | Proposer à des médias économiques et technologiques tunisiens un sujet vrai : « un ERP gratuit, 100 % en ligne, sans limite d'utilisateurs, avec la paie CNSS » | actualité locale réelle, lien éditorial | moyen | faible | vous (contacts) | P2 |
| 7 | Proposer aux enseignants de gestion et d'informatique l'usage de l'édition « Éducation » en travaux pratiques | liens depuis des sites d'établissements, de supports de cours | moyen | faible | cas réels | P3 |
| 8 | Rédiger une étude **fondée sur des données réelles et publiables** (par exemple une comparaison sourcée des coûts d'un ERP en Tunisie) | un contenu qu'on a envie de citer | élevé | faible si sourcé | données et relecture | P3 |
| 9 | Ajouter la page LinkedIn de la société dans `sameAs`, si elle existe | entité plus complète | faible | aucun | l'adresse de la page | P3 |
| 10 | Surveiller les mentions de la marque sans lien et demander l'ajout du lien | gains rapides | faible | faible | outil de veille ; attention à l'homonyme brésilien | P3 |

## 5. Ce que le plan évite, et pourquoi

| Pratique | Raison |
|---|---|
| Acheter des liens, forfaits « 100 liens », réseaux de blogs privés | contraire aux règles anti-spam de Google ; risque de pénalité manuelle |
| Soumettre le site à des centaines d'annuaires | « annuaires de faible qualité » cités dans les règles ; aucun gain |
| Articles invités payés avec ancres exactes | idem |
| Commentaires de blog, signatures de forum, liens en pied de page de sites tiers | idem |
| Avis rédigés par l'équipe ou « boostés » | trompeur ; interdit par les annuaires et par les règles sur les données structurées |
| Promettre un classement ou un nombre de liens | impossible à garantir |

## 6. Mesure

| Indicateur | Outil | Fréquence |
|---|---|---|
| Domaines référents et pages les plus liées | Search Console, rapport « Liens » | mensuelle |
| Domain Rating de l'hôte `www` | Ahrefs, outil gratuit | mensuelle |
| Impressions de marque (requête « inovexa ») | Search Console | mensuelle |
| Visites venant des annuaires | Google Analytics 4 (à connecter) ou rapport « Trafic » de la Search Console | mensuelle |
| Qualité de chaque nouveau lien : pertinence, langue, trafic, qualification `nofollow` ou `sponsored` | fiche manuelle | à chaque lien |

**Aucun objectif chiffré n'est donné** : à partir d'un DR de 0 et d'une base inconnue, un nombre de liens « à atteindre » serait inventé. Fixer l'objectif après la lecture du rapport « Liens » (action 1).

## 7. Non fait dans cette version, et pourquoi

| Point | Raison |
|---|---|
| Création de comptes sur les annuaires | demande votre accord et vos informations : une inscription engage la société à des conditions tierces |
| Prise de contact avec des médias ou des sites | aucun message n'est envoyé en votre nom |
| Analyse des liens des concurrents | exige un abonnement Ahrefs ou des unités d'API Semrush |
| Achat de quoi que ce soit | exclu |

## Sources

- Google Search Central, « Spam policies for Google web search », consultée le 25 décembre 2026 : https://developers.google.com/search/docs/essentials/spam-policies
- Capterra, « How Capterra Ensures Transparency » (création d'un profil gratuite) : https://www.capterra.com/resources/how-we-ensure-transparency/
- Domain Rating : Ahrefs, outil gratuit, 25 décembre 2026.
