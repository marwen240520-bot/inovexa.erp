# COUNTRY_TARGETING_PLAN — pays et régions, par priorité, avec les preuves disponibles

## 1. Méthode et limites

| Source | Ce qu'elle apporte | Limite |
|---|---|---|
| Search Console (30 jours, du 25 novembre au 23 décembre 2026), valeurs **par requête** | impressions, clics et position par pays | 4 281 impressions et 17 clics sur 113 pays, après exclusion par Google des requêtes rares ; le total du site est de 7 092 impressions et 46 clics. Les valeurs par pays sont donc un **minimum** |
| Google Trends, 12 mois | popularité *relative* de marques et de termes dans un pays | indice de 0 à 100 propre à chaque comparaison ; deux pays ne se comparent pas ; 14 pays non interrogés (limite quotidienne de la source) |
| Résultats de recherche relevés | qui occupe les premières places | outil non localisé (États-Unis) |
| Volumes et difficulté de mots-clés | **non disponibles** | Semrush : 0 unité d'API ; Ahrefs : offre gratuite |

Une position moyenne calculée sur moins de 20 impressions n'est pas interprétable : elle est donnée à titre indicatif.

**Limites produit** : elles viennent de `docs/SEO-MARCHES.md` §3 et §4 (chaque phrase est rattachée à un fichier du dépôt). Une recherche du 25 décembre 2026 dans `backend/src`, `frontend/app` et `frontend/lib` ne trouve aucun code pour FEC, DSN, SII, Making Tax Digital, XRechnung, Factur-X ni CFDI : le produit n'y fait rien de spécifique, et les pages de région le disent.

## 2. Plan par pays

Colonnes : **Niveau** = priorité demandée ; **Langue** = langue de référencement ; **Page** = page qui répond ; **GSC** = impressions / clics / position moyenne (30 jours, requêtes) ; **Limite produit** = ce que l'ERP ne fait pas dans ce pays (dit sur la page) ; **Décision**.

### Niveau 1 — Tunisie et Afrique du Nord

| Pays | Langue | Page | GSC | Trends (12 mois, relatif) | Limite produit | Décision |
|---|---|---|---|---|---|---|
| Tunisie | fr, en | `/markets/tunisia`, `/blog/prix-erp-tunisie-fr`, `/blog/comment-choisir-un-erp-pme-tunisie-fr`, `/blog/el-fatoora-facture-electronique-erp-fr`, `/blog/logiciel-gestion-de-stock-fr` | 29 / 4 / 9,7 (15 impressions de marque) | « sap » 100, « sage » 90,5, « odoo » 73,4, « erp » 58,3 ; requête associée « erp tunisie » 100 ; « logiciel gestion de stock » 100 ; « swifto erp » en hausse | export TEIF **non signé** : ne pas promettre El Fatoora ; paie CNSS et IRPP prise en charge | **P1** : seul pays où le produit a des règles locales ; angle **stock** à développer |
| Maroc | fr, en | `/markets/north-africa` | 6 / 1 / 3,7 (4 de marque) | « sap » 100, « sage » 74, « erp » 51, « odoo » 49,5 | pas de paie, pas de facture électronique officielle, pas de plan comptable national, pas d'arabe | **P2** : page de région, pas de page pays |
| Algérie | fr, en | `/markets/north-africa` | 6 / 0 / 2,5 | « sage » 100, « sap » 92,8, « erp » 63,8, « odoo » 61,1 | idem | **P2** |
| Libye | en | `/markets/north-africa` | 1 / 0 / 10 | « sap » 100, « odoo » 97,9 | idem | **P3** : trop peu de données |
| Égypte | en | `/markets/north-africa` | 18 / 0 / 7,3 | « odoo » 100, « sap » 97, « zoho » 78 | idem | **P3** |

### Niveau 2 — Europe

| Pays | Langue | Page | GSC | Trends (relatif) | Limite produit | Décision |
|---|---|---|---|---|---|---|
| France | fr, en | `/markets/europe`, `/blog/top-erp-france-fr` | 412 / 0 / 29,5 | « sage » 100, « sap » 46,3, « erp » 30,8, « odoo » 13,3 (« sage » est aussi un mot courant) | pas de Factur-X ni de facturation électronique officielle ; pas de TVA intracommunautaire | **P2** : demande visible (« erp français », « best erp in france ») mais position moyenne 29,5 ; revoir titre et extrait de l'article |
| Espagne | es, en | `/es`, `/es/markets/europe`, `/es/blog/top-erp-spain-es` | 113 / 0 / 34,1 | « sap » 100, « sage » 49,9, « erp » 28,9, « odoo » 27,4 | aucune règle locale intégrée (pas de facturation électronique officielle) | **P2** : requête « mejores erp » observée ; relecture humaine de l'espagnol avant tout nouveau contenu |
| Allemagne | en | `/en/markets/europe` | 185 / 0 / 14,3 | « sap » 100, « sage » 37,9, « erp » 9,9, « odoo » 4,1 | pas d'allemand, pas de XRechnung | **P3** : requêtes anglaises « open source erp » ; aucune page allemande |
| Pays-Bas | en | `/en/markets/europe` | 243 / 0 / 9,9 | « sap » 100, « sage » 73,2, « erp » 44, « odoo » 13,1 | pas de néerlandais ; aucune règle locale intégrée | **P3** : requêtes « online project erp » (hors positionnement) |
| Royaume-Uni | en | `/en/markets/europe`, `/en/blog/top-erp-uk` | 295 / 0 / 22,1 | « sage » 100, « sap » 26,5, « erp » 10,1, « odoo » 2,5 | aucune règle locale intégrée (pas de Making Tax Digital) | **P3** |
| Belgique | fr, en | `/markets/europe` | 56 / 1 / 16,5 | « sap » 100, « odoo » 97,7, « sage » 62,6, « erp » 24,1 | aucune règle locale intégrée | **P3** |
| Suisse | en, fr | `/markets/europe` | 75 / 0 / 10,8 | « sap » 100, « sage » 66,8, « erp » 17,9, « odoo » 15,2 | pas d'allemand ni d'italien ; aucune règle locale intégrée | **P3** |
| Italie | en | `/en/markets/europe` | 36 / 0 / 16,1 | « sap » 100, « sage » 29,5, « erp » 25,4, « odoo » 12 | pas d'italien ; aucune règle locale intégrée | **P3** |
| Portugal | en | `/en/markets/europe` | 32 / 0 / 12,7 | « sap » 100, « sage » 52,3, « erp » 19,1, « zoho » 16,7 | pas de portugais ; aucune règle locale intégrée | **P3** |

### Niveau 3 — Golfe

| Pays | Langue | Page | GSC | Trends (relatif) | Limite produit | Décision |
|---|---|---|---|---|---|---|
| Émirats arabes unis | en | `/en/markets/gulf` | 508 / 1 / 11,0 | comparaison de marques non obtenue (limite de la source) ; requêtes associées à « erp » : « erp system » 100, « erp software » 92, « erp dubai » 61, « tally erp » 35, « cloud erp » 23 | pas d'arabe ; pas de facturation électronique officielle ; une devise par compte | **P1 au sein du Golfe** : meilleure demande observée (requêtes « online project erp », « netsuite alternatives for uae businesses ») ; vérifier que la page répond à une intention d'ERP, pas de gestion de projet |
| Arabie saoudite | en | `/en/markets/gulf` | 83 / 0 / 27,1 | « erp » 100, « sap » 75,7, « zoho » 54,2, « odoo » 36,8 ; terme « erp » pollué par un système public | **ZATCA non pris en charge** : à dire clairement | **P2** : ne pas cibler tant que ZATCA n'est pas traité |
| Qatar, Koweït, Bahreïn | en | `/en/markets/gulf` | 3 / 4 / 3 impressions | non obtenu | idem | **P3** : aucune donnée exploitable |
| Oman | en | `/en/markets/gulf` | aucune | non obtenu | idem | **P3** |

### Niveau 4 — Moyen-Orient

| Pays | Langue | Page | GSC | Limite produit | Décision |
|---|---|---|---|---|---|
| Turquie | en | `/en/markets/middle-east` | 26 / 0 / 6,3 (7 de marque) | pas de e-Fatura, pas de turc | **P3** |
| Jordanie, Liban, Irak, Palestine | en | `/en/markets/middle-east` | 3, 5, 2 et 3 impressions | pas d'arabe | **P3** : aucune donnée exploitable |

### Niveau 5 — Amérique du Sud

| Pays | Langue | Page | GSC | Limite produit | Décision |
|---|---|---|---|---|---|
| Brésil | — | aucune | 282 / 4 / 6,1 dont **247 impressions de marque** | pas de portugais, pas de NF-e | **Étude seulement** (§3) |
| Argentine | es | `/es/markets/south-america` | 13 / 0 / 30,4 | pas de facturation électronique officielle | **P3** |
| Chili, Colombie, Pérou, Équateur, Bolivie | es | `/es/markets/south-america` | 6, 2, 3, 4 et 2 impressions | pas de DTE (Chili) ni DIAN (Colombie) | **P3** : aucune donnée exploitable |
| Uruguay, Paraguay | es | `/es/markets/south-america` | aucune impression | — | **P3** |
| Mexique (hors Amérique du Sud) | es, en | `/es` | 57 / 0 / 11,4 | pas de CFDI | **P3** : demande « erp open source » |

Ces données ne justifient aucune page par pays : les volumes sont trop petits et les requêtes observées sont presque toutes génériques et anglaises.

## 3. Brésil et portugais : étude (rien n'est ajouté)

| Constat | Donnée |
|---|---|
| Le Brésil est le 5ᵉ pays par impressions, avec 4 clics | 282 impressions, 4 clics, position 6,1 |
| **247 de ces 282 impressions sont des requêtes de marque** | la demande vient du nom « inovexa », pas d'une recherche d'ERP |
| Requêtes de marque en portugais | « inovexa soluções » (28 impressions) et « inovexa solucoes » (15) : elles suggèrent un **homonyme brésilien** (société « Inovexa Soluções »), **non vérifié** |
| Requêtes hors marque | 35 impressions, volumes très faibles |
| Contraintes produit | interface non traduite en portugais ; pas de NF-e ni de plan comptable brésilien |

**Décision** : ne pas créer de pages portugaises sans accord explicite (consigne). **Étude à faire** avant toute décision : (1) dans la Search Console, filtre pays Brésil, lire les requêtes de marque pour savoir si les internautes cherchaient ce site ou un homonyme ; (2) obtenir des volumes de mots-clés portugais avec un outil payant ; (3) évaluer le coût de traduction de l'interface et des PDF, et de la relecture.

## 4. Arabe

L'arabe reste dans l'application comme il y est (le dépôt ne contient aucun caractère arabe ; la v17 ne supprime rien). Aucun mot-clé arabe, aucune page arabe, aucune balise `lang="ar"`. Trois requêtes en alphabet arabe ont été vues en 30 jours (une impression chacune : Tunisie, Jordanie, Yémen) : aucune conclusion.

## 5. Ce qui déclencherait une page par pays

Une page de pays n'est créée que si **les quatre** conditions sont réunies :

1. la Search Console montre, sur 28 jours, au moins une dizaine de requêtes **hors marque** de ce pays qui mènent à la page de région ;
2. on dispose de faits locaux **vérifiés** (devise, TVA, obligations de facturation) et d'une personne qui les relit ;
3. le produit prend réellement en charge ce qui est annoncé, ou la page dit clairement ce qui ne l'est pas ;
4. les pages ne sont pas des copies (le test de similarité de l'audit signale tout couple de pages trop proches).

## 6. Actions, par ordre

| Priorité | Action | Où | Qui |
|---|---|---|---|
| 1 | Lire dans la Search Console les requêtes de marque du Brésil et de l'Inde | rapport « Performances », filtres pays et requêtes | vous |
| 2 | Revoir titre et description de l'article `/en/blog/top-erp-france` (position 2,5 sur « best erp in france », zéro clic) | `content/site/posts/index.json` | moi (sur demande) |
| 3 | Vérifier que la page `/en/markets/gulf` répond à « ERP software Dubai » (intention logiciel d'entreprise) et non à « online project erp » | page Golfe | moi après lecture des requêtes |
| 4 | Relancer Google Trends pour les 14 pays manquants | connecteur Supermetrics | moi, quand la limite quotidienne sera levée |
| 5 | Obtenir des volumes mensuels et des difficultés pour les 20 mots-clés P1 | outil payant | vous |
