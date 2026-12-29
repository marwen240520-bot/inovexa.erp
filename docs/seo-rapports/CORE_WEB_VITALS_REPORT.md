# CORE_WEB_VITALS_REPORT — mesures avant et après, et ce qu'elles ne disent pas

Objectifs demandés : **LCP ≤ 2,5 s, INP ≤ 200 ms, CLS ≤ 0,1**. Ce sont les seuils « bon » de Google, évalués sur le 75ᵉ centile de données de **terrain** (vrais visiteurs). Ce rapport ne dispose que de mesures de **laboratoire** : il montre l'absence de régression, pas la performance réelle perçue par les visiteurs.

## 1. Ce qui est mesuré

| Élément | Détail |
|---|---|
| Outil | Lighthouse 13, profil **mobile** par défaut (simulation d'un mobile de milieu de gamme sur un réseau 4G lent), Chrome sans interface |
| Cible « avant » | build de production de la v16 (`next start`, port 3010) |
| Cible « après » | build de production de la v17 (`next start`, port 3000) |
| Pages | 8 : accueil, accueil anglais, marché Golfe, marché Tunisie, article le plus affiché, Produits, métier (anglais), métier (espagnol) |
| Répétitions | **3 passes** par page et par build (24 mesures de chaque côté) ; le tableau donne la médiane, le détail des passes suit |
| Fichiers | `data/lighthouse-avant.json`, `data/lighthouse-apres.json` (une entrée par passe : performance, accessibilité, bonnes pratiques, SEO, LCP, FCP, CLS, TBT, Speed Index, poids, requêtes) |

## 2. Ce qui n'est pas mesuré

| Manque | Pourquoi | Conséquence |
|---|---|---|
| **Données de terrain** (CrUX, PageSpeed Insights, rapport « Core Web Vitals » de la Search Console) | l'API PageSpeed Insights a répondu par une erreur depuis l'outil de lecture web de l'environnement de test ; le rapport de la Search Console n'est pas exposé par le connecteur | on ne sait pas si les vrais visiteurs sont dans le « bon » |
| **INP** | Lighthouse ne mesure pas l'INP : il exige de vraies interactions. Il donne le **TBT** (temps de blocage total), un indicateur de laboratoire proche mais **différent** | INP « non mesuré » ; le TBT sert d'alerte |
| Polices réelles | les polices Google ne sont pas téléchargeables depuis l'environnement de test : le build utilise une réponse simulée | l'effet du chargement réel de la police sur le LCP et le CLS n'est pas mesuré |
| Réseau réel | le serveur est local (pas de CDN, pas de latence) | LCP et TTFB sont **meilleurs** qu'en production ; les écarts avant/après restent comparables |

Avec 46 clics en 30 jours, le domaine n'a probablement pas assez de trafic pour que Google publie des données de terrain : le rapport de la Search Console peut rester vide longtemps.

## 3. Résultats (médiane de 3 passes)

| Page | Adresse mesurée (avant → après) | Performance | LCP (s) | TBT (ms) | CLS (max) | Poids (Ko) |
|---|---|---:|---:|---:|---:|---:|
| Accueil (`/`, redirigé vers `/en`) | `/en` | 92 → 97 | 1,75 → 1,74 | 314 → 181 | 0 | 524 → 531 |
| Accueil anglais | `/en` | 98 → 95 | 1,52 → 1,53 | 152 → 199 | 0 | 523 → 531 |
| Marché Golfe | `/en/markets/gulf` | 99 → 100 | 1,06 → 1,10 | 114 → 76 | 0 | 355 → 363 |
| Marché Tunisie | `/en/markets/tunisia` → `/markets/tunisia` | 100 → 100 | 1,22 → 1,06 | 90 → 68 | 0 | 355 → 363 |
| Article le plus affiché | `/en/blog/best-open-source-erp` | 100 → 100 | 1,06 → 1,06 | 64 → 82 | 0 | 367 → 375 |
| Produits | `/en/products` → `/products` | 95 → 98 | 1,26 → 1,07 | 242 → 152 | 0 | 405 → 414 |
| Métier (Commerce, anglais) | `/en/sectors/commerce` | 100 → 100 | 1,06 → 1,06 | 66 → 70 | 0 | 360 → 367 |
| Métier (Hôtellerie, espagnol) | `/es/sectors/hospitality` | 100 → 100 | 1,06 → 1,06 | 67 → 78 | 0 | 360 → 367 |

Lecture :

- **LCP : 1,06 à 1,82 s sur les 24 passes « après », sauf une passe à 2,65 s** (accueil anglais, 2ᵉ passe ; les deux autres passes donnent 1,53 et 1,52 s). La médiane reste sous 2 s partout ; l'objectif de 2,5 s est tenu en laboratoire. La passe isolée n'a pas été reproduite : on ne peut pas dire si elle vient du serveur local ou du navigateur de test.
- **CLS : 0 sur les 48 passes** (objectif : ≤ 0,1).
- **TBT** : 58 à 261 ms « après », 53 à 502 ms « avant ». Ces valeurs **varient beaucoup d'une passe à l'autre sur la même version** (accueil « avant » : 150, 314, 502 ms). Les écarts entre « avant » et « après » sont **du même ordre que cette dispersion** : la médiane du TBT baisse sur 4 pages et monte sur 4 (la plus forte hausse : accueil anglais, 152 → 199 ms, avec des passes qui se recouvrent). Trois passes ne permettent ni de conclure à une régression ni de l'exclure ; aucun changement de la v17 ne touche le chemin d'affichage de ces pages. C'est l'indicateur à surveiller pour l'INP, surtout sur l'accueil et Produits.
- **Poids** : +7 à +9 Ko par page, partout. Cause identifiée dans les journaux réseau de Lighthouse : le navigateur charge désormais `/favicon.ico` (7,5 Ko transférés, **200** au lieu de 404). Il n'a **aucun effet** sur le LCP, le CLS ni le TBT (chargé après la page, priorité basse).
- **Performance Lighthouse** : 87 à 100 « avant », 95 à 100 « après ». Le gain apparent sur l'accueil (médiane 92 → 97) vient surtout de la dispersion du TBT : **ne pas le compter comme une amélioration de la v17** (aucun changement de code ne touche le chemin d'affichage de l'accueil).
- **Accessibilité 100, SEO 100** partout. **Bonnes pratiques 96** partout : l'environnement de test bloque `flagcdn.com` (images de drapeaux) et le navigateur signale l'erreur de chargement ; non confirmé en production.

### Différence de langue entre « avant » et « après »

Le navigateur de test est en anglais. Avec la v16, `/products` et `/markets/tunisia` le redirigeaient vers leur version anglaise ; **avec la v17, seule la racine `/` est redirigée** (décision documentée dans [INTERNATIONAL_SEO_STRATEGY.md](INTERNATIONAL_SEO_STRATEGY.md) §3). Les lignes Produits et Marché Tunisie comparent donc une page anglaise (avant) à la page française (après), de structure identique. L'accueil est toujours redirigé vers `/en`.

## 4. Détail des passes

| Page | Performance (3 passes) | LCP en s (3 passes) | TBT en ms (3 passes) |
|---|---|---|---|
| Accueil (`/`, redirigé vers `/en`) | 87 / 92 / 98 → 97 / 95 / 97 | 1,75 / 1,82 / 1,74 → 1,74 / 1,82 / 1,74 | 502 / 314 / 150 → 153 / 243 / 181 |
| Accueil anglais | 98 / 100 / 96 → 95 / 95 / 97 | 1,53 / 1,51 / 1,52 → 1,53 / 2,65 / 1,52 | 152 / 54 / 221 → 242 / 155 / 199 |
| Marché Golfe | 99 / 100 / 99 → 95 / 100 / 100 | 1,06 / 1,06 / 1,06 → 1,06 / 1,10 / 1,10 | 114 / 58 / 132 → 261 / 76 / 74 |
| Marché Tunisie | 100 / 100 / 99 → 99 / 100 / 100 | 1,22 / 1,21 / 1,22 → 1,06 / 1,06 / 1,06 | 53 / 90 / 116 → 104 / 58 / 68 |
| Article le plus affiché | 100 / 100 / 100 → 100 / 100 / 99 | 1,06 / 1,06 / 1,08 → 1,07 / 1,06 / 1,06 | 76 / 58 / 64 → 82 / 80 / 94 |
| Produits | 95 / 98 / 95 → 97 / 98 / 100 | 1,26 / 1,21 / 1,26 → 1,07 / 1,06 / 1,10 | 242 / 145 / 255 → 209 / 152 / 61 |
| Métier (Commerce, anglais) | 100 / 100 / 100 → 100 / 100 / 100 | 1,10 / 1,06 / 1,06 → 1,06 / 1,06 / 1,06 | 58 / 74 / 66 → 70 / 68 / 78 |
| Métier (Hôtellerie, espagnol) | 100 / 100 / 100 → 97 / 100 / 100 | 1,06 / 1,06 / 1,06 → 1,06 / 1,10 / 1,06 | 70 / 62 / 67 → 182 / 78 / 72 |

(Avant → après ; la même ligne regroupe les trois passes, dans l'ordre de leur exécution.)

## 5. Ce que la v17 change, et ne change pas, pour les Core Web Vitals

| Changement de la v17 | Effet attendu |
|---|---|
| `favicon.ico` et icône 96 px | +7,5 Ko transférés par page, hors chemin critique ; supprime une erreur 404 |
| Bouton d'inscription en fin d'article | un lien de plus dans le contenu, sans image ; aucun décalage de mise en page (CLS 0 mesuré sur l'article) |
| Hiérarchie des titres (index du blog : `h2` au lieu de `h3` ; un article : 8 titres `h3` au lieu de `h4`) | aucun |
| Redirection de langue limitée à la racine | une redirection de moins sur les pages internes pour un navigateur non français |
| Outil d'audit, tests, rapports | aucun effet sur le site |

Aucun changement de la v17 ne vise la performance : ce rapport cherche à **vérifier qu'elle n'est pas dégradée**. À trois passes par page, il ne détecte aucune dégradation nette ; il ne peut pas prouver l'absence d'un écart de quelques points de performance ou de quelques dizaines de millisecondes de TBT.

## 6. Points à surveiller

| Point | Pourquoi | Action |
|---|---|---|
| TBT de l'accueil (150 à 502 ms avant, 153 à 243 ms après) | proxy de l'INP ; l'accueil est la page la plus lourde (531 Ko, 72 requêtes) | après mise en ligne, relever l'INP réel dans la Search Console et PageSpeed Insights ; **si** l'INP dépasse 200 ms, analyser une trace de performance de l'accueil |
| Passe isolée à 2,65 s de LCP (accueil anglais) | seule valeur au-dessus de l'objectif | refaire 5 passes après la mise en ligne, depuis PageSpeed Insights |
| Icône `favicon.png` de 35 Ko | chargée par le navigateur après la page ; aucun effet mesuré sur le LCP | optimisation possible (quelques Ko gagnés), sans effet sur les Core Web Vitals |
| Polices Google réelles | non mesurées ici | contrôler le CLS en production |

## 7. Mesurer après la mise en ligne

1. PageSpeed Insights (`pagespeed.web.dev`) sur 6 adresses : `/`, `/en`, `/products`, `/markets/tunisia`, `/en/markets/gulf`, `/en/blog/best-open-source-erp`, en mobile ; noter le LCP, le TBT, le CLS et, si Google l'affiche, les données de terrain.
2. Search Console, rapport « Expérience » → « Core Web Vitals » : revenir à 28 jours, puis chaque mois.
3. En local : `npx -y lighthouse@13 http://localhost:3000/en --form-factor=mobile --output=json` (trois passes minimum, ne jamais conclure sur une seule).

## 8. Non fait, et pourquoi

| Point | Raison |
|---|---|
| Budget de performance automatique (Lighthouse CI) | les mesures de laboratoire varient trop d'une passe à l'autre pour servir de test qui échoue ; à reconsidérer avec des données de terrain |
| Réduction du JavaScript de l'accueil | aucune régression observée ; demanderait une analyse de trace et un risque pour une page déjà bien classée par les internautes |
| Optimisation de l'image `favicon.png` | gain négligeable pour les Core Web Vitals |
