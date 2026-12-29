# KEYWORD_RESEARCH — la demande réellement observée, par langue

## 1. Méthode et limites (à lire d'abord)

Aucun outil de volume n'est utilisable ce 25 décembre 2026 : Semrush n'a plus d'unités d'API, Ahrefs est en plan gratuit (Domain Rating seulement), le Planificateur de mots-clés de Google n'est pas authentifié. **La colonne « volume » est donc « n.d. » partout, et la colonne « difficulté » aussi.** Je ne les ai pas estimées.

Ce qui existe, et que j'utilise, par ordre de fiabilité :

1. **Search Console, 30 derniers jours** (Windsor.ai) : 631 requêtes, 4 281 impressions, 17 clics (la propriété compte 7 092 impressions et 46 clics au total : Google masque les requêtes rares, donc la différence n'a pas de requête connue). C'est la seule demande *prouvée* pour ce site. Les impressions servent de substitut de volume : elles mesurent combien de fois le site a été affiché, pas combien de fois la requête a été tapée.
2. **Google Trends, 12 mois** (Supermetrics) : intérêt *relatif* (0 à 100) entre termes comparés dans un même pays. Ce n'est pas un volume et deux pays ne se comparent pas entre eux.
3. **Résultats de recherche relevés** (outil américain, non localisé) : qui occupe les premières places. Indicatif.
4. **Hypothèses** : mots-clés déduits du vocabulaire du site ou du marché, **marquées comme telles** ; à valider avec la Search Console avant de leur consacrer du contenu.

La liste complète (58 lignes, avec pays, langue, intention, intention commerciale, concurrence, page cible, priorité, impressions et preuve) est dans `data/mots-cles.csv`. Les mots-clés par marché sont dans [INTERNATIONAL_KEYWORD_RESEARCH.md](INTERNATIONAL_KEYWORD_RESEARCH.md). **Aucun mot-clé arabe n'est visé** (consigne) : trois requêtes en écriture arabe apparaissent dans les données (1 impression chacune) et sont ignorées.

## 2. Ce que la demande dit

### Les requêtes qui ont affiché le site

| Famille (règle automatique) | Requêtes | Impressions | Part | Clics | Position moyenne |
|---|---:|---:|---:|---:|---:|
| ERP open source | 138 | 1 316 | 31 % | 3 | 12,4 |
| ERP générique | 182 | 763 | 18 % | 1 | 30,3 |
| « online project erp » | 2 | 694 | 16 % | 0 | 7,4 |
| alternatives NetSuite | 48 | 429 | 10 % | 0 | 42,2 |
| marque | 9 | 357 | 8 % | 11 | 3,9 |
| questions longues (style IA) | 109 | 231 | 5 % | 0 | 9,8 |
| ERP pour SaaS | 54 | 210 | 5 % | 0 | 12,1 |
| ERP gratuit | 35 | 162 | 4 % | 2 | 16,4 |
| autre | 38 | 79 | 2 % | 0 | 24,9 |
| fonction (stock, facturation…) | 16 | 40 | 1 % | 0 | 21,2 |
| **Total** | **631** | **4 281** | **100 %** | **17** |  |

Règles, dans l'ordre : *marque* = contient « inovexa » ; *alternatives NetSuite* = contient « netsuite » ; *ERP open source* = « open source », « opensource », « código abierto » ; *ERP gratuit* = « free », « gratuit », « gratis » ; *online project erp* = contient « online project » ; *ERP pour SaaS* = contient « saas » ; *questions longues* = au moins 9 mots, un point d'interrogation, ou un début de requête en forme de question ou de consigne (quel, comment, how, what, compare, recommend, list, find…) ; *fonction* = stock, inventaire, facturation, paie, comptabilité…; *ERP générique* = le reste des requêtes contenant « erp ».

Lecture :

- **La demande prouvée est étrangère à l'offre.** 1 316 des 4 281 impressions (31 %) viennent de requêtes « ERP open source » : les internautes cherchent un logiciel libre, qu'Inovexa **n'est pas** (fait vérifié : pas open source). L'article de comparaison les attire, mais l'intention (héberger soi-même un logiciel libre) ne correspond pas à l'offre (un ERP gratuit en ligne). Le taux de clic est de 0,2 %.
- **« online project erp software/tool »** : 694 impressions (16 %) aux positions 6,8 et 8,3, **0 clic**. L'intention est floue ; le titre actuel de l'article parle d'open source, pas de projet en ligne. À tester, pas à promettre.
- **ERP générique** (« erp trends », « best erp », « mejores erp »…) : 763 impressions (18 %), position moyenne 30,3, 1 clic. Hors de portée à court terme : les concurrents ont une autorité de 59 à 96 contre 0.
- **Alternatives à NetSuite** : 429 impressions, position moyenne 42,2, 0 clic : demande réelle, mais très loin de la première page.
- **« ERP gratuit »** : 162 impressions, 2 clics, position 16,4 : seule famille dont l'intention correspond à l'offre.
- **Marque** : 357 impressions, 11 clics sur 17 : le site convertit surtout les gens qui connaissent déjà son nom.
- **Questions longues, rédigées comme à une IA** : 109 requêtes, 231 impressions, position moyenne 9,8, 0 clic. Les 74 requêtes de plus de 80 caractères totalisent 145 impressions.
- **ERP pour entreprises SaaS** : 54 requêtes, 210 impressions, 0 clic : demande réelle, éloignée du cœur de l'offre (PME, gratuité) ; l'article existe déjà, pas d'investissement supplémentaire sans preuve de conversion.
- **Fonctions (stock, facturation…)** : 16 requêtes, 40 impressions : très peu, alors que la Tunisie recherche « logiciel gestion de stock » (Trends : indice 100).

### Les 25 requêtes les plus affichées

| Requête | Impressions | Clics | Position | Famille |
|---|---:|---:|---:|---|
| `online project erp software` | 431 | 0 | 6,8 | « online project erp » |
| `open source erp` | 277 | 2 | 11,2 | ERP open source |
| `online project erp tool` | 263 | 0 | 8,3 | « online project erp » |
| `inovexa` | 196 | 8 | 3,2 | marque |
| `erp open source` | 155 | 0 | 12,0 | ERP open source |
| `netsuite alternatives for uae businesses` | 97 | 0 | 41,8 | alternatives NetSuite |
| `open source erp software` | 78 | 0 | 12,5 | ERP open source |
| `inovexa solutions` | 77 | 1 | 3,5 | marque |
| `erp trends` | 74 | 0 | 30,4 | ERP générique |
| `netsuite alternatives` | 74 | 0 | 52,3 | alternatives NetSuite |
| `opensource erp` | 71 | 0 | 9,7 | ERP open source |
| `netsuite alternative` | 60 | 0 | 51,5 | alternatives NetSuite |
| `erp français` | 45 | 0 | 64,1 | ERP générique |
| `open erp` | 43 | 1 | 15,0 | ERP générique |
| `free erp` | 42 | 0 | 11,1 | ERP gratuit |
| `erp francais` | 37 | 0 | 62,0 | ERP générique |
| `open source erp system` | 34 | 0 | 13,1 | ERP open source |
| `best erp for saas companies` | 32 | 0 | 16,4 | ERP pour SaaS |
| `erp software open source` | 31 | 1 | 13,5 | ERP open source |
| `erp opensource` | 31 | 0 | 10,8 | ERP open source |
| `best open source erp` | 28 | 0 | 9,0 | ERP open source |
| `erp system open source` | 28 | 0 | 13,1 | ERP open source |
| `inovexa soluções` | 28 | 0 | 5,4 | marque |
| `inovexa technologies` | 28 | 0 | 7,0 | marque |
| `open source erp market` | 28 | 0 | 17,6 | ERP open source |

## 3. Mots-clés retenus par langue

Priorités : **P1** = à travailler maintenant (preuve réelle + page existante) ; **P2** = à travailler ensuite ; **P3** = à surveiller ; **P4** = étude seulement. « Preuve » dit d'où vient la ligne.

### Français

| Mot-clé | Pays | Intention | Page cible | Priorité | Impr. 30 j | Preuve |
|---|---|---|---|---|---:|---|
| `inovexa` | Tunisie, monde | navigationnelle | `/` | P1 | 196 | GSC |
| `erp open source` | France, monde | informationnelle puis comparaison | `/en/blog/best-open-source-erp` | P1 | 155 | GSC |
| `inovexa erp` | Tunisie, monde | navigationnelle | `/` | P1 | 7 | GSC |
| `erp tunisie` | Tunisie | commerciale (choisir un éditeur) | `/markets/tunisia` | P1 | 5 | Trends + GSC + SERP |
| `erp gratuit en ligne` | Tunisie, France, Maghreb | commerciale | `/` | P1 | — | SERP + GSC (équivalent anglais) |
| `logiciel de gestion de stock` | Tunisie | commerciale | `/blog/logiciel-gestion-de-stock-fr` | P1 | — | Trends |
| `logiciel erp tunisie` | Tunisie | commerciale | `/markets/tunisia` | P1 | — | SERP + hypothèse |
| `logiciel gestion de stock tunisie` | Tunisie | commerciale | `/blog/logiciel-gestion-de-stock-fr` | P1 | — | Trends + SERP |
| `erp français` | France | commerciale | `/blog/top-erp-france-fr` | P2 | 45 | GSC |
| `comment choisir un erp pme tunisie` | Tunisie | informationnelle | `/blog/comment-choisir-un-erp-pme-tunisie-fr` | P2 | — | Hypothèse |
| `erp gratuit pme` | France, Belgique, Suisse | commerciale | `/` | P2 | — | SERP + hypothèse |
| `erp pour <secteur> (19 secteurs)` | tous | commerciale | `/sectors/<édition>` | P2 | — | Hypothèse |
| `erp textile tunisie` | Tunisie | commerciale | `/sectors/textile` | P2 | — | Hypothèse |
| `facture électronique tunisie el fatoora logiciel` | Tunisie | informationnelle | `/blog/el-fatoora-facture-electronique-erp-fr` | P2 | — | SERP + hypothèse |
| `logiciel de gestion commerce tunisie` | Tunisie | commerciale | `/sectors/commerce` | P2 | — | Hypothèse |
| `logiciel erp algérie` | Algérie | commerciale | `/markets/north-africa` | P2 | — | Trends |
| `logiciel erp maroc` | Maroc | commerciale | `/markets/north-africa` | P2 | — | SERP + Trends |
| `meilleur erp france` | France | commerciale | `/blog/top-erp-france-fr` | P2 | — | Hypothèse |
| `prix erp tunisie` | Tunisie | informationnelle puis commerciale | `/blog/prix-erp-tunisie-fr` | P2 | — | Hypothèse |
| `logiciel paie cnss tunisie` | Tunisie | commerciale | `/products` | P3 | — | Hypothèse |
| `swifto erp` | Tunisie | navigationnelle (concurrent) | aucune page dédiée | P3 | — | Trends + SERP |

### Anglais

| Mot-clé | Pays | Intention | Page cible | Priorité | Impr. 30 j | Preuve |
|---|---|---|---|---|---:|---|
| `open source erp` | États-Unis, monde | informationnelle puis comparaison | `/en/blog/best-open-source-erp` | P1 | 277 | GSC |
| `open source erp software` | monde | informationnelle puis comparaison | `/en/blog/best-open-source-erp` | P1 | 78 | GSC |
| `opensource erp` | monde | informationnelle puis comparaison | `/en/blog/best-open-source-erp` | P1 | 71 | GSC |
| `free erp` | Royaume-Uni, Europe, monde | commerciale | `/en` | P1 | 42 | GSC + SERP |
| `best open source erp` | monde | comparaison | `/en/blog/best-open-source-erp` | P1 | 28 | GSC |
| `free erp software` | Royaume-Uni, Europe, monde | commerciale | `/en` | P1 | 17 | GSC + SERP |
| `erp software dubai` | Émirats | commerciale | `/en/markets/gulf` | P1 | — | Trends + SERP + GSC |
| `erp software uae` | Émirats | commerciale | `/en/markets/gulf` | P1 | — | Trends + SERP |
| `online project erp software` | Émirats, Pays-Bas, monde | à clarifier | `/en/blog/best-open-source-erp` | P2 | 431 | GSC |
| `online project erp tool` | Émirats, Pays-Bas, monde | à clarifier | `/en/blog/best-open-source-erp` | P2 | 263 | GSC |
| `netsuite alternatives for uae businesses` | Émirats | commerciale | `/en/blog/netsuite-alternatives` | P2 | 97 | GSC |
| `netsuite alternatives` | États-Unis, monde | comparaison | `/en/blog/netsuite-alternatives` | P2 | 74 | GSC |
| `best erp in france` | France | commerciale | `/en/blog/top-erp-france` | P2 | 25 | GSC |
| `odoo alternative open source` | monde | comparaison | `/en/blog/best-open-source-erp` | P2 | 22 | GSC |
| `best erp software` | Royaume-Uni, monde | commerciale | `/en/blog/best-erp-software` | P2 | 13 | GSC |
| `cloud erp uae` | Émirats | commerciale | `/en/markets/gulf` | P2 | — | Trends |
| `erp for <sector> (19 sectors)` | tous | commerciale | `/en/sectors/<édition>` | P2 | — | Hypothèse |
| `erp software saudi arabia` | Arabie saoudite | commerciale | `/en/markets/gulf` | P2 | — | SERP + GSC + Trends |
| `inovexa solutions` | monde | navigationnelle | `/` | P3 | 77 | GSC |
| `erp trends` | monde | informationnelle | `/en/blog/erp-trends-2026` | P3 | 74 | GSC |
| `best erp for saas companies` | États-Unis, monde | commerciale | `/en/blog/erp-for-saas-companies` | P3 | 32 | GSC |
| `erp for saas companies` | États-Unis, monde | commerciale | `/en/blog/erp-for-saas-companies` | P3 | 21 | GSC |
| `best erp in egypt` | Égypte | commerciale | `/en/markets/north-africa` | P3 | — | Trends + GSC |
| `erp libya` | Libye | commerciale | `/en/markets/north-africa` | P3 | — | Trends + GSC |
| `erp qatar / kuwait / bahrain / oman` | Qatar, Koweït, Bahreïn, Oman | commerciale | `/en/markets/gulf` | P3 | — | GSC |
| `erp software jordan / lebanon / iraq` | Jordanie, Liban, Irak | commerciale | `/en/markets/middle-east` | P3 | — | GSC |
| `erp system` | Maroc, Égypte, Émirats | informationnelle | `/en/markets/north-africa` | P3 | — | Trends |
| `tally erp alternative` | Émirats | commerciale | `/en/markets/gulf` | P3 | — | Trends |
| `what is erp` | Maroc, Égypte, Émirats | informationnelle | `/en/blog/what-is-erp` | P3 | — | Trends |

### Espagnol

| Mot-clé | Pays | Intention | Page cible | Priorité | Impr. 30 j | Preuve |
|---|---|---|---|---|---:|---|
| `erp gratuito` | Espagne, Amérique latine | commerciale | `/es` | P1 | — | SERP |
| `erp gratuito para pymes` | Espagne | commerciale | `/es` | P1 | — | SERP |
| `mejores erp` | Espagne | commerciale | `/es/blog/top-erp-spain-es` | P2 | 23 | GSC |
| `erp para <sector> (19 sectores)` | tous | commerciale | `/es/sectors/<édition>` | P2 | — | Hypothèse |
| `software erp en la nube` | Espagne | commerciale | `/es` | P2 | — | Hypothèse |
| `software erp españa` | Espagne | commerciale | `/es/blog/top-erp-spain-es` | P2 | — | GSC (pays) |
| `software erp méxico / argentina / chile / colombia / perú` | Amérique du Sud et Mexique | commerciale | `/es/markets/south-america` | P3 | — | GSC (pays) |

Portugais (étude seulement, aucune page) :

| Mot-clé | Pays | Intention | Page cible | Priorité | Impr. 30 j | Preuve |
|---|---|---|---|---|---:|---|
| `inovexa soluções (portugais)` | Brésil | navigationnelle | aucune page | P4 | 28 | GSC |

## 4. Analyse des écarts

| Constat | Conséquence | Action |
|---|---|---|
| La requête la plus affichée avec une vraie correspondance d'offre est « free erp » (42 impressions, position 11,1) | l'accueil anglais est la bonne page ; elle n'apparaît pas encore sur la première page | renforcer le chemin depuis l'article « open source » vers l'inscription : la v17 ajoute le bouton « Get started free » en fin d'article, et le bloc « Aller plus loin » mène déjà à la page Produits |
| 91 % des impressions sont sur d'anciennes adresses `.html` | la demande existe mais n'est pas encore transférée | mettre en ligne la v16 (redirections 301) puis demander une inspection des 5 adresses principales |
| « erp français » : position 64, « mejores erp » : position 66 | trop loin pour être travaillés avant d'avoir de l'autorité | ne pas investir ; viser d'abord les requêtes où le site est déjà dans les 15 premières |
| « best erp in france » : position 2,5 mais 0 clic sur 25 impressions | l'extrait affiché ne convainc pas ou la position est ponctuelle | relire l'extrait (titre et description) de `/en/blog/top-erp-france` |
| « ERP for SaaS companies » | la facturation d'abonnements n'est pas un fait vérifié du produit | ne pas optimiser davantage cet article avant d'avoir validé le contenu |
| La Tunisie cherche « logiciel gestion de stock » (Trends 100) | l'angle stock est le plus demandé du pays | l'article français sur la gestion de stock est la page à renforcer en priorité |
| « swifto erp » en forte hausse en Tunisie | un concurrent local gagne en notoriété | veille ; aucune page comparative sans faits vérifiés et datés |

## 5. Ce qui manque pour aller plus loin

1. Un accès à des volumes (Semrush avec unités d'API, Ahrefs payant, ou Planificateur de mots-clés de Google via un compte Google Ads) : pour classer les mots-clés P2 et P3 par potentiel.
2. L'historique complet de la Search Console (16 mois) : les 30 jours disponibles tombent en pleine chute d'impressions.
3. Google Analytics 4 : pour savoir quelles pages convertissent.
