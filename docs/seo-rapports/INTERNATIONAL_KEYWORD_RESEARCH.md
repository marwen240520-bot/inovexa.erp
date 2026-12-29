# INTERNATIONAL_KEYWORD_RESEARCH — preuves et mots-clés, marché par marché

Même méthode et mêmes limites que [KEYWORD_RESEARCH.md](KEYWORD_RESEARCH.md) (les chiffres par pays de la Search Console sont ceux des requêtes identifiables : 4 281 impressions sur les 7 092 de la propriété, Google masquant les requêtes rares) : volume et difficulté « n.d. », preuves étiquetées (Search Console 30 jours, Google Trends 12 mois, résultats de recherche relevés, hypothèse). Aucun mot-clé arabe. La liste complète est dans `data/mots-cles.csv`.

**Langues de référencement retenues** : français, anglais, espagnol. Tunisie et Afrique du Nord : français et anglais. Europe : français, anglais, espagnol selon le pays. Golfe et Moyen-Orient : anglais. Amérique du Sud : espagnol et anglais. Brésil : le portugais est étudié, pas ajouté.

## 1. Priorité des marchés, d'après les preuves

| Rang | Marché | Langue | Preuve la plus forte | Page |
|---|---|---|---|---|
| 1 | Tunisie | fr (puis en) | Trends : « erp tunisie » = requête associée n°1 (100) ; « logiciel gestion de stock » n°1 ; Search Console : 29 impressions rattachables à une requête, 4 clics, position 9,7 (15 impressions de marque) | `/markets/tunisia` |
| 2 | Émirats | en | Search Console : 508 impressions (position 11,0) ; Trends : « erp dubai » 61, « erp software dubai » 16 | `/en/markets/gulf` |
| 3 | France | fr, en | Search Console : 412 impressions, position 29,5, 0 clic | `/blog/top-erp-france-fr` |
| 4 | Espagne et Amérique latine | es | Search Console : Espagne 113 impressions (position 34,1), Mexique 57, Argentine 13 ; SERP « ERP gratuito » dominée par Holded et des comparateurs | `/es`, `/es/markets/south-america` |
| 5 | Afrique du Nord (Maroc, Algérie, Égypte, Libye) | fr, en | Trends : Maroc, Algérie, Égypte actifs ; Search Console : Égypte 18, Maroc 6, Algérie 6 impressions (volumes très faibles) | `/markets/north-africa` |
| 6 | Arabie saoudite | en | Search Console : 83 impressions, position 27,1 ; Trends : terme « erp » pollué par un système ministériel | `/en/markets/gulf` |
| 7 | Royaume-Uni, Pays-Bas, Allemagne, Suisse, Belgique, Italie, Portugal | en, fr | Search Console : RU 295, Pays-Bas 243, Allemagne 185, Suisse 75, Belgique 56, Italie 36, Portugal 32 impressions | `/en`, `/en/blog/…` |
| 8 | Moyen-Orient (Jordanie, Irak, Liban…) | en | Search Console : Jordanie 3, Irak 2, Liban 5 impressions : signal très faible | `/en/markets/middle-east` |

**Les États-Unis (862 impressions, position 21,5, 0 clic) et le Brésil (282 impressions, dont 247 de marque) ne sont pas des marchés cibles** : les premiers ne sont pas dans la liste de la mission, le second vient d'un homonyme probable (« inovexa soluções ») et n'est pas attribuable à ce site.

## 2. Tunisie (français, puis anglais)

**Trends (12 mois)** : parmi les marques comparées en Tunisie, SAP 100, Sage 90, Odoo 73, « erp » 58, Zoho 32 (Sage contient aussi le mot courant « sage » : indice gonflé). Requêtes associées à « erp » : « erp tunisie » 100, « sap erp » 66, « odoo erp » 58, « erp system » 47, « crm » 43, « erp logiciel » 37. Requête montante n°1 : **« swifto erp »** (concurrent local). Associées à « logiciel de gestion » : « logiciel gestion de stock » 100 et « logiciel de gestion de stock » 99.

**Search Console (30 jours)** : 29 impressions rattachables à une requête, 4 clics, position 9,7, dont 15 impressions de marque (« inovexa »). Hors marque : « erp solutions » (4), « erp tunisie » (2). Google masque les requêtes rares : le total réel du pays est supérieur (un relevé par pays sans dimension de requête, fait plus tôt, donnait 102 impressions et 10 clics pour la Tunisie ; je ne l'ai pas conservé dans `data/`, prenez-le comme un ordre de grandeur).

**Concurrence relevée** : Sage, partenaires Odoo (Sys-Expert Technology, partenaire Odoo officiel en Tunisie), Capterra FR, Appvizer, Kolonell (Tunis, prix annoncés de 40 à 180 TND par mois sur son blog), Swifto (ERP cloud tunisien, fiche GetApp : à partir de 59,9 TND par mois), SMOFT ERP, WinTask ERP, Swiver (facturation électronique).

| Mot-clé | Intention | Page | Priorité | Preuve |
|---|---|---|---|---|
| erp tunisie | commerciale | `/markets/tunisia` | P1 | Trends + Search Console |
| logiciel erp tunisie | commerciale | `/markets/tunisia` | P1 | résultats relevés |
| logiciel gestion de stock tunisie | commerciale | `/blog/logiciel-gestion-de-stock-fr` | P1 | Trends |
| erp gratuit en ligne | commerciale | `/` | P1 | résultats relevés |
| prix erp tunisie ; comment choisir un erp pme tunisie | informationnelle | articles existants | P2 | hypothèse |
| facture électronique tunisie el fatoora | informationnelle | `/blog/el-fatoora-facture-electronique-erp-fr` | P2 | résultats relevés. **Ne pas promettre la conformité** : l'export TEIF n'est pas signé |
| logiciel paie cnss tunisie | commerciale | `/products` | P3 | hypothèse ; fait vérifié : paie CNSS et IRPP pour la Tunisie seulement |
| swifto erp | navigationnelle | aucune | P3 | veille uniquement |

## 3. Afrique du Nord (Maroc, Algérie, Libye, Égypte)

**Trends** : Maroc : SAP 100, Sage 74, « erp » 51, Odoo 50 ; requêtes associées en anglais et en français (« erp system » 87, « what is erp » 80, « erp logiciel » 34). Algérie : Sage 100, SAP 93, « erp » 64, Odoo 61 ; « sap erp » 98, « erp logiciel » 86. Libye : SAP 100, Odoo 98, « erp » 79. Égypte : Odoo 100, SAP 97, Zoho 78 ; « erp system » 100 (des requêtes arabes y existent, **non ciblées**).

**Search Console** (requêtes identifiables) : Égypte 18, Maroc 6 (1 clic), Algérie 6, Libye 1 impression.

**Concurrence relevée au Maroc** : Sage (version marocaine), partenaires Odoo (Binteg, Eezee), AY Automate (guide « ERP Maroc », novembre 2026), Dolibarr.

Mots-clés : « logiciel erp maroc » (fr, P2), « logiciel erp algérie » (fr, P2), « best erp in egypt » et « erp libya » (en, P3), « erp system » et « what is erp » (en, P3, requêtes très génériques). Page : `/markets/north-africa`, `/en/markets/north-africa`.

## 4. Europe

**Trends** (indice relatif entre « erp », Odoo, Sage, SAP, Zoho, par pays) : France : Sage 100, SAP 46, « erp » 31, Odoo 13 ; Belgique : SAP 100, Odoo 98 ; Suisse : SAP 100, Sage 67 ; Allemagne : SAP 100, Sage 38 ; Italie : SAP 100, Sage 29 ; Espagne : SAP 100, Sage 50, « erp » 29, Odoo 27 ; Portugal : SAP 100, Sage 52 ; Royaume-Uni : Sage 100, SAP 26 ; Pays-Bas : SAP 100, Sage 73. Odoo est très présent en Belgique (98) et en Libye ; marginal au Royaume-Uni (2,5) et en Allemagne (4).

**Search Console** : France 412 impressions (position 29,5 ; « erp français » 45, « erp francais » 37, « best erp in france » 25), Royaume-Uni 295 (22,1), Pays-Bas 243 (9,9, surtout « online project erp … »), Allemagne 185 (14,3), Espagne 113 (34,1 ; « mejores erp » 22), Suisse 75, Belgique 56 (1 clic), Italie 36, Portugal 32.

**Concurrence relevée** (France) : Sage, Odoo, Capterra FR, Appvizer, comparateurs ; (Espagne) : Holded, Capterra ES, Flowlu ES, Geekflare ES, Appvizer ES, softwaredoit.es.

Mots-clés : « erp gratuit pme » (fr, P2), « meilleur erp france » (fr, P2), « erp français » (fr, P2 : position 64, très loin), « best erp in france » (en, P2 : position 2,5 mais 0 clic), « free erp software » (en, P1), « best erp software » (en, P2), « erp gratuito » et « erp gratuito para pymes » (es, P1), « mejores erp » (es, P2 : position 66), « software erp españa » (es, P2). Pages : accueil dans chaque langue, `/blog/top-erp-france-fr`, `/en/blog/top-erp-france`, `/es/blog/top-erp-spain-es`, `/markets/europe`.

## 5. Golfe

**Trends** : Émirats : « erp system » 100, « erp software » 92, « what is erp » 67, **« erp dubai » 61**, « sap » 41, **« tally erp » 35**, « cloud erp » 23, « erp software dubai » 16, « erp software uae » 16. Arabie saoudite : « erp » est dominé par un système interne du ministère de la Santé (« moh erp » 100, « erp mawared » 23) ; marques : « erp » 100, SAP 76, Zoho 54, Odoo 37 (valeurs polluées). Qatar, Koweït, Bahreïn, Oman : **non mesurés** (limite quotidienne de Google Trends atteinte).

**Search Console** : Émirats 508 impressions, 1 clic, position 11,0 (309 + 157 pour « online project erp software/tool ») ; Arabie saoudite 83 impressions, position 27,1 ; Qatar 3, Koweït 4, Bahreïn 3 (Oman : aucune).

**Concurrence relevée** : Émirats : Branex (« Top 15 ERP Dubai », avril 2026), TallyPrime (MENA), Sage, Odoo, Juntrax, StackFX, Clutch ; Arabie saoudite : ERPNext (page dédiée, recommandé par l'autorité numérique, facturation électronique), Tally MENA, Qeemah (ZATCA phase 2), Daftra, Seidor, Maqder, Juleb.

**Limite produit à respecter** : la facturation électronique ZATCA n'est pas prise en charge ; ne viser ni « ZATCA » ni « e-invoicing Saudi ». L'ERP est mono-société et mono-devise par compte.

Mots-clés : « erp software dubai » et « erp software uae » (P1), « cloud erp uae » (P2), « netsuite alternatives for uae businesses » (P2 : 97 impressions, position 41,8), « erp software saudi arabia » (P2), « tally erp alternative » (P3). Page : `/en/markets/gulf`.

## 6. Moyen-Orient

Signal très faible : Jordanie 3, Irak 2, Liban 5, Palestine 3 impressions ; Trends non obtenu. Mots-clés « erp software jordan / lebanon / iraq » (en, P3). Page : `/en/markets/middle-east`. **Ne pas produire de contenu dédié avant d'avoir des données**.

## 7. Amérique du Sud

**Search Console** : Mexique 57, Argentine 13, Chili 6, Pérou 3, Équateur 4, Colombie 2 impressions ; Trends non obtenu (limite quotidienne). Concurrence relevée en espagnol : Holded, Flowlu, comparateurs (SERP américaine, **non localisée**).

Mots-clés : « software erp méxico / argentina / chile / colombia / perú » (es, P3, hypothèse). Page : `/es/markets/south-america` et `/markets/south-america`.

**Brésil et Portugal** : 28 impressions de requêtes de marque en portugais (« inovexa soluções ») et 247 impressions de marque au Brésil, probablement d'un homonyme. **Aucune page portugaise** (consigne) ; étude dans [COUNTRY_TARGETING_PLAN.md](COUNTRY_TARGETING_PLAN.md).

## 8. À mesurer quand les limites seront levées

1. Relancer Google Trends demain pour : Émirats (comparaison de marques), Qatar, Koweït, Bahreïn, Oman, Jordanie, Irak, Liban, Brésil, Argentine, Chili, Colombie, Pérou, Mexique.
2. Obtenir des volumes mensuels pour les 20 mots-clés P1 et P2 (Semrush avec unités, Ahrefs payant, ou Planificateur de mots-clés).
3. Obtenir les positions réelles par pays (suivi de positions).
