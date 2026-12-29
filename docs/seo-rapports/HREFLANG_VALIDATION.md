# HREFLANG_VALIDATION — validation des balises hreflang des 173 adresses

Mesure du 25 décembre 2026 sur le build de la v17, par `frontend/scripts/seo-audit.mjs` (`data/audit-apres-pages.csv`). **Résultat : 0 erreur** sur les 172 pages qui portent des hreflang.

## 1. Règles du site

| Règle | Application |
|---|---|
| Une adresse par langue | français sans préfixe (`/products`), anglais `/en/products`, espagnol `/es/products` |
| Les trois langues se répondent | chaque version liste les trois, **y compris elle-même** |
| `x-default` | la version **anglaise** (décision de la v16) ; pour un article qui n'existe qu'en une langue, `x-default` est l'adresse de cet article |
| Un article n'est jamais lié à une traduction qui n'existe pas | 34 articles sur 70 n'ont que deux balises (leur langue et `x-default`) |
| Les hreflang sont dans le `<head>` **et** dans le plan du site, identiques | contrôlé page par page |
| Le canonical de chaque page est son auto-référence hreflang | contrôlé |
| La page d'inscription n'a pas de hreflang | une seule adresse, langue selon la personne ; canonical seulement |
| Codes de langue sans région (`fr`, `en`, `es`) | pas de `fr-TN`, `en-AE`, etc. : les marchés sont servis par des pages de contenu (`/markets/…`), pas par des copies d'une même page |

## 2. Ce que l'audit contrôle, pour chaque page

1. au moins un hreflang (sauf l'inscription) ;
2. l'auto-référence : la page figure dans sa propre liste ;
3. la présence de `x-default` ;
4. la validité des codes (`x-default` ou deux lettres, avec région éventuelle) ;
5. l'égalité entre la liste du `<head>` et celle du plan du site ;
6. que chaque adresse citée est dans le plan du site et répond 200 ;
7. la **réciprocité** : la page citée renvoie vers la page qui la cite.

Tout manquement au point 7 est classé « critique ». Il n'y en a aucun.

## 3. Résultats par type de page

| Type de page | Pages | Répartition des balises | Balises au total |
|---|---:|---|---:|
| accueil | 3 | 3 × 4 balises | 12 |
| produits | 3 | 3 × 4 balises | 12 |
| à propos | 3 | 3 × 4 balises | 12 |
| contact | 3 | 3 × 4 balises | 12 |
| confidentialité | 3 | 3 × 4 balises | 12 |
| conditions | 3 | 3 × 4 balises | 12 |
| index du blog | 3 | 3 × 4 balises | 12 |
| articles | 70 | 36 × 4 balises, 34 × 2 balises | 212 |
| index des métiers | 3 | 3 × 4 balises | 12 |
| métiers | 57 | 57 × 4 balises | 228 |
| index des marchés | 3 | 3 × 4 balises | 12 |
| marchés | 18 | 18 × 4 balises | 72 |
| inscription | 1 | 1 × 0 balises | 0 |
| **Total** | **173** |  | **620** |

Total : 138 pages à quatre balises (552) et 34 pages à deux balises (68) = **620 liens `xhtml:link`** dans le plan du site, qui en compte exactement autant (mesuré).

## 4. Exemples réels

Page d'accueil, `/` :

```html
<link rel="alternate" hrefLang="fr" href="https://www.inovexa-erp.com"/>
<link rel="alternate" hrefLang="en" href="https://www.inovexa-erp.com/en"/>
<link rel="alternate" hrefLang="es" href="https://www.inovexa-erp.com/es"/>
<link rel="alternate" hrefLang="x-default" href="https://www.inovexa-erp.com/en"/>
```

Article français qui existe en trois langues, `/blog/top-erp-tunisia-fr` : `fr` → lui-même, `en` → `/en/blog/top-erp-tunisia`, `es` → `/es/blog/top-erp-tunisia-es`, `x-default` → `/en/blog/top-erp-tunisia`.

Article qui n'existe qu'en anglais, `/en/blog/best-open-source-erp` :

```html
<link rel="alternate" hrefLang="en" href="https://www.inovexa-erp.com/en/blog/best-open-source-erp"/>
<link rel="alternate" hrefLang="x-default" href="https://www.inovexa-erp.com/en/blog/best-open-source-erp"/>
```

Plan du site, entrée `/products` :

```xml
<url>
<loc>https://www.inovexa-erp.com/products</loc>
<xhtml:link rel="alternate" hreflang="fr" href="https://www.inovexa-erp.com/products" />
<xhtml:link rel="alternate" hreflang="en" href="https://www.inovexa-erp.com/en/products" />
<xhtml:link rel="alternate" hreflang="es" href="https://www.inovexa-erp.com/es/products" />
<xhtml:link rel="alternate" hreflang="x-default" href="https://www.inovexa-erp.com/en/products" />
<lastmod>2026-12-24T00:00:00.000Z</lastmod>
```

(L'attribut est écrit `hrefLang` par le moteur de rendu du site ; en HTML les noms d'attributs ne sont pas sensibles à la casse.)

## 5. Points d'attention

| Point | Statut |
|---|---|
| `x-default` = anglais : un internaute dont la langue n'est pas prévue voit la version anglaise | décision de la v16 ; à valider |
| La racine sert le français (`/`) et redirige (307) un navigateur anglais ou espagnol vers `/en` ou `/es` ; les robots ne sont jamais redirigés | seule page redirigée depuis la v17 ; hreflang reste correct |
| Les anciennes adresses `.html` (301) n'ont pas de hreflang : elles disparaissent après consolidation | normal |
| Les hreflang d'un article se calculent à partir du champ `base` de `content/site/posts/index.json` : une traduction ajoutée avec le même `base` est liée automatiquement, sans autre réglage | vérifié dans le code (`postVariants`) |
| Google peut ignorer des hreflang si les pages ne se ressemblent pas ou si le canonical diffère : ici chaque version a son propre canonical, identique à son auto-référence | conforme |

## 6. Ce que ce rapport ne prouve pas

Qu'un outil externe (Search Console ou un validateur tiers) accepte ces balises. Après la mise en ligne, vérifier dans Search Console, rapport « Pages », qu'aucune page n'apparaît avec « Autre version avec balise canonique correcte » de façon inattendue.
