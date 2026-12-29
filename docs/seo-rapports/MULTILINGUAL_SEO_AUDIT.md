# MULTILINGUAL_SEO_AUDIT — cohérence du site en français, anglais et espagnol

Mesures du 25 décembre 2026 sur le build de la v17, par `npm run seo:audit` (colonnes `lang_html` et `lang_detectee` de `data/audit-apres-pages.csv`). Le build de la v16 donne le même résultat (`audit-avant-pages.csv`).

## 1. Résultat en une phrase

Les 173 adresses du plan du site sont **cohérentes en langue** : attribut `lang`, titre, description, H1, corps, en-tête et pied de page. Les lacunes sont dans la **couverture** : 27 sujets d'articles n'existent qu'en anglais et 7 qu'en français.

## 2. Ce qui est contrôlé

| Contrôle | Résultat | Méthode |
|---|---|---|
| Attribut `<html lang>` égal à la langue de l'adresse | **173 / 173** | audit (`lang-html-incorrect`) |
| Titre, description et H1 écrits dans la langue de la page | **173 / 173** | audit (`langue-titre-description`) : comptage de mots-outils français, anglais, espagnols |
| Corps de la page (400 premiers mots du `<main>`) dans la langue de la page | **173 / 173** | audit (`langue-du-contenu`) |
| `og:locale` cohérent avec la langue | **173 / 173** (`fr_FR` 54 pages, `en_US` 73, `es_ES` 46) | audit (`og-locale-incoherent`) |
| En-tête et pied de page (hors `<main>`) dans la langue de la page | **173 / 173** | mesure ponctuelle du 25 décembre, même méthode |
| `inLanguage` des données structurées | `fr` (53), `en` (73), `es` (46) ; absent d'une seule page : l'inscription, qui n'a pas de données structurées | mesure ponctuelle |
| Clés de traduction du site public | **333 clés identiques** dans `fr.json`, `en.json` et `es.json` ; aucune valeur vide ; une seule valeur identique entre langues (`contact.placeholderPhone`, un exemple de numéro) | mesure ponctuelle (comparaison des fichiers) |
| Dates et durées localisées | « 24 décembre 2026 · 4 min de lecture », « September 24, 2026 · 8 min read », « 24 de septiembre de 2026 · 8 min de lectura » | `content/site/posts/index.json` |

**Limite de la méthode** : le comptage de mots-outils détecte une page écrite dans la mauvaise langue ; il ne juge ni la qualité de la traduction ni les fautes. Aucun relecteur humain n'a lu l'espagnol ni l'anglais : **c'est la première action à faire** (§6).

## 3. Couverture par langue

| Type de page | Français | Anglais | Espagnol |
|---|---:|---:|---:|
| Accueil, à propos, produits, contact, mentions légales, conditions | 6 | 6 | 6 |
| Page d'index du blog | 1 | 1 | 1 |
| Articles | 19 | 39 | 12 |
| Index des métiers + 19 métiers | 20 | 20 | 20 |
| Index des marchés + 6 marchés | 7 | 7 | 7 |
| Inscription | 1 | — | — |
| **Total** | **54** | **73** | **46** |

Les 19 métiers, les 6 marchés et les pages commerciales existent donc **dans les trois langues** : l'écart est entièrement dans le blog.

### Articles par sujet

| Disponibilité | Sujets |
|---|---:|
| anglais seulement | 27 |
| français seulement | 7 |
| les trois langues | 12 |
| **total** | **46 sujets, 70 articles** |

Sujets **anglais seulement** : `agentic-erp-2026`, `ai-erp-2026`, `ai-finance-erp`, `ai-hr-erp`, `best-erp-software`, `best-open-source-erp`, `cloud-erp-africa`, `cloud-erp-security`, `composable-erp-modular`, `digital-transformation-sme`, `erp-for-saas-companies`, `erp-for-startups`, `erp-implementation-guide`, `erp-integrations-apps`, `erp-manufacturing-africa`, `erp-roi-benefits`, `erp-small-business`, `erp-trends-2026`, `erp-vs-spreadsheets`, `how-to-choose-erp`, `inventory-management-erp`, `mediterranean-sme-erp`, `ml-supply-chain`, `multi-currency-erp`, `netsuite-alternatives`, `tunisia-textile-erp`, `what-is-erp`.

Sujets **français seulement** (écrits en décembre 2026 pour la Tunisie) : `comment-choisir-un-erp-pme-tunisie`, `el-fatoora-facture-electronique-erp`, `erp-cloud-ou-sur-site`, `eviter-rupture-surstock-pme`, `gestion-achats-fournisseurs`, `logiciel-gestion-de-stock`, `prix-erp-tunisie`.

Sujets **dans les trois langues** : `erp-hidden-costs`, `erp-implementation-failures`, les cinq « actus ERP » de juin et septembre 2026, et `top-erp-france`, `top-erp-spain`, `top-erp-tunisia`, `top-erp-uk`.

## 4. Conséquences pour le référencement

| Constat | Conséquence | Traitement |
|---|---|---|
| Les 34 sujets à une seule langue n'ont que deux balises hreflang (leur langue et `x-default`) | conforme : on ne lie jamais une traduction qui n'existe pas | rien à corriger |
| Les articles les plus vus par la Search Console sont anglais | l'anglais porte l'essentiel des impressions (open source, NetSuite alternatives) | garder l'anglais prioritaire pour ces sujets |
| L'espagnol a 12 articles, tous traduits | le blog espagnol est étroit ; les pages métier et marché espagnoles sont, elles, complètes | traduire seulement les sujets dont la demande est mesurée (voir [CONTENT_STRATEGY.md](CONTENT_STRATEGY.md)) |
| Les sujets tunisiens récents n'existent qu'en français | cohérent avec le public visé (Tunisie, francophone) | ne traduire en anglais que ceux utiles hors Tunisie |
| `x-default` = anglais pour tout le site | un internaute hors des trois langues voit l'anglais | décision de la v16 ; à valider |

## 5. Arabe : état exact

| Point | Constat |
|---|---|
| Caractères arabes dans le dépôt (hors `docs/`, `node_modules`, `.next`, `.git`) | **aucun fichier** (recherche du 25 décembre 2026) |
| Langues de l'application | français, anglais, espagnol (`users.language`) ; une migration antérieure avait déjà supprimé `sectors.nameAr` |
| Règle CSS `[dir="rtl"]` | une seule, dans `components/modules/ModulePicker.tsx` ; inoffensive et **conservée** |
| Ce que la v17 change | rien : aucune fonction, traduction ni langue n'est supprimée |
| Ciblage | aucun mot-clé arabe, aucune page arabe, aucun `lang="ar"` |

Une version arabe supposerait une interface de droite à gauche, des polices et des PDF en arabe, des traductions relues : c'est un chantier produit, à décider à part.

## 6. Actions

| Priorité | Action | Qui |
|---|---|---|
| 1 | Faire relire par une personne qui lit l'espagnol : accueil, produits, 19 métiers, 6 marchés, 12 articles | vous |
| 2 | Faire relire l'anglais des pages commerciales par un anglophone | vous |
| 3 | Décider si `x-default` doit rester l'anglais | vous |
| 4 | Traduire en anglais, **si la demande le justifie**, `prix-erp-tunisie` et `logiciel-gestion-de-stock` | à décider |
| 5 | Faire de l'audit un contrôle de mise en ligne : lancer `npm run seo:audit` après chaque déploiement et refuser tout problème « critique » ou « important » | vous |

## 7. Rejouer la mesure

```powershell
cd frontend
npm run build
npm start
# dans un autre terminal :
cd frontend
npm run seo:audit -- --base http://localhost:3000 --out ../docs/seo-rapports/data --label apres --render true
```

Le résumé indique le nombre de problèmes par gravité ; les codes `lang-html-incorrect`, `langue-titre-description`, `langue-du-contenu` et `og-locale-incoherent` signalent une page dans la mauvaise langue. Les fonctions de détection sont testées dans `frontend/tests/seo-audit-core.test.ts`.
