# Phase 5 — Intégration stock ↔ facturation ↔ comptabilité ↔ trésorerie

Ce document décrit ce qui a été **prouvé par des tests exécutés** (pas seulement lu dans le code), les défauts trouvés et corrigés,
et la limite qui reste, avec l'outil fourni pour la mesurer. Rien n'est écrit ici qui n'ait été exécuté ; ce qui n'est pas couvert est dit en §6.

## 1. Ce qui est prouvé

`backend/test/e2e/flows.e2e.js` — **97 contrôles**, base PostgreSQL neuve, API lancée sous le rôle `rls_app` (RLS actif).
Les montants sont vérifiés **à la valeur près** (au millime), pas seulement « 200 OK ».

| Parcours | Ce qui est vérifié |
|---|---|
| Capital → achat | apport de capital (écriture manuelle) ; bon de commande → réception (stock 50/10 au coût 40/150) → facture fournisseur (4166 avec timbre) → deux règlements ; règlement d'une facture soldée refusé |
| Vente | devis → bon de livraison → facture (net 3475,8) → deux encaissements ; coût des ventes 1250 sorti du compte 370 |
| Avoir | retour de 2 chaises (stock +2), seconde facture, avoir imputé sur la facture, acompte espèces |
| Caisse et dépense | session de caisse, vente au comptoir, clôture Z sans écart ; dépense de 119 TTC par virement |
| Invariants comptables | toutes les écritures sont équilibrées (entête et lignes) ; balance équilibrée ; numéros d'écriture uniques ; 411 = balance âgée clients = reste dû des factures ; 401 = balance âgée fournisseurs ; 512 / 531 = règlements, ventes de caisse et dépenses ; compte de résultat ; synthèse Finances |
| Invariants de stock | somme signée des mouvements = quantité du produit = somme des dépôts ; solde « après mouvement » exact sur chaque mouvement ; contrôle `GET /stock/reconcile` sans écart ; valeur du stock (CMUP) = solde du compte 370 ; un service n'a aucun mouvement |
| Idempotence | revalider une facture validée → 409, aucune écriture ni mouvement en plus |
| Secteurs | immobilier : loyer → **brouillon** de facture (aucune écriture) → validation par la personne habilitée → règlement → écritures ; un loyer ne se facture qu'une fois. Services : mission 2500 → 2976 → acompte → 411 = balance âgée ; écart signalé si le montant de la mission change après facturation. Restauration : stock d'ouverture et perte → stock cohérent, aucune écriture |
| Rapprochement stock ↔ compta | voir §3 |

`backend/test/e2e/ia-routes.e2e.js` — **57 contrôles** sur les 7 routes `/ia/*` (historique de chat, sauvegarde, alertes, comparaison, export,
prédictions, prévisions) : valeurs exactes sur données antidatées, droits par rôle, isolation entre sociétés.

## 2. Défauts trouvés et corrigés

| # | Défaut | Constat | Correction |
|---|---|---|---|
| 1 | **Rapport de TVA incomplet** | `GET /accounting/vat` ne lisait que les factures validées : la TVA des **ventes de caisse** (compte 4367) et la TVA déductible des **dépenses** (compte 4366) figuraient au grand livre mais pas dans la déclaration. Sur le jeu de test : collectée 611,8 au lieu de 627,766 ; déductible 703 au lieu de 722. | `vatReport` ajoute les sessions de caisse clôturées (même découpage TTC → HT/TVA que l'écriture de caisse) et les dépenses portant de la TVA, hors écritures contre-passées. Nouveau bloc `sources` (factures / caisse / dépenses) ; champs existants conservés (`collected`, `deductible`, `vatPayable`, `vatCredit`…). Le test vérifie que le rapport retombe **exactement** sur les soldes 4367 et 4366. Texte de l'écran TVA mis à jour. |
| 2 | Historique du chat IA | Tri croissant + `take: 50` renvoyait les **50 plus anciens** messages. | Les 50 plus récents, remis dans l'ordre chronologique. |
| 3 | Prévisions IA | Un scénario inconnu était accepté. | Liste fermée (`normal`, `optimistic`, `pessimistic`) → 400 sinon. |

Constat à connaître (comportement existant, non modifié) : à la caisse, le **prix du produit est un montant TTC** (1 chaise à 100 → total 100,
dont 15,966 de TVA), alors que dans les **documents** le prix est **hors taxe**. C'est cohérent avec les écritures (la caisse extrait la TVA),
mais deux écrans qui affichent « prix 100 » ne veulent pas dire la même chose.

## 3. Limite connue : tous les mouvements de stock ne génèrent pas d'écriture

La comptabilité écrit d'elle-même : factures, avoirs, factures fournisseur et avoirs fournisseur (à la validation), règlements, dépenses,
clôture de caisse, paie. **Elle n'écrit pas** :

| Origine du mouvement de stock | Écriture comptable | Conséquence sur le compte 370 |
|---|---|---|
| Facture, avoir, facture fournisseur validés | oui, à la validation | aligné |
| Bon de livraison / bon de réception | **à la facture seulement** | décalage tant que la pièce n'est pas facturée (normal) |
| Caisse (vente / achat au comptoir) | oui, à la clôture Z | décalage tant que la session est ouverte |
| Ventes et achats « simples » (hors documents) | **jamais** | écart permanent |
| Stock d'ouverture (création de produit, ajustement « opening ») | **jamais** | écart permanent : l'à-nouveau doit être saisi à la main |
| Inventaires, ajustements, casse, pertes, production, modules métier (arrivages, gaspillage, ordres de fabrication, recettes…) | **jamais** | écart permanent |
| Transferts entre dépôts | sans objet (valeur nulle) | aucun |

Ce n'est pas un bug de calcul : c'est une **décision comptable** (quel compte pour une perte, une production, un stock retrouvé ?) qui appartient à
l'expert-comptable de la société. Je n'ai donc **pas** ajouté d'écritures automatiques : choisir des comptes à la place du propriétaire changerait
ses états financiers. Ce que j'ai fait à la place : rendre l'écart **visible et mesurable**.

## 4. Outil fourni : `GET /accounting/stock-check` (lecture seule)

Droit : `accounting:view`. N'écrit rien. Renvoie :

- `stockValue` — valeur du stock (CMUP), même calcul que `GET /stock/valuation` ;
- `accountBalance` — solde net du compte de stock (370 par défaut, ou le compte configuré) sur toute la durée de vie de la société ;
- `difference` et `status` (`aligned` | `differences`) ;
- `origins[]` — pour chaque origine de mouvement : nombre, valeur (quantité × coût) et mode d'écriture (`posted`, `at_invoice`, `at_cash_close`, `never`, `neutral`) ;
- `unpostedValue` — valeur des mouvements « jamais écrits » ; `manualEntries` — ce qui a déjà été régularisé par écriture manuelle (journal OD) sur ce compte ;
- `unexplained = difference − (unpostedValue − manualEntries)` — le reste : bons de livraison / réception non encore facturés, session de caisse ouverte, réévaluation de coût.

Cas prouvés par `flows.e2e.js` : écart nul sur un cycle 100 % documents ; ajustement de +4 chaises → écart 160 = « jamais écrit », `unexplained` 0 ;
livraison non facturée → `unexplained` −40, qui revient à 0 une fois la facture validée ; écriture manuelle (370 débit 160 / 607 crédit 160) → écart nul ;
restauration (stock d'ouverture 75, perte 7,5) → écart 67,5, signalé ; une autre société ne voit que ses propres chiffres.
L'API n'a pas (encore) d'écran : à consulter avant une clôture, ou à brancher dans le tableau de bord comptable.

## 5. Décisions qui vous reviennent

1. **Politique d'écriture des ajustements** (stock retrouvé, casse, pertes, production, stock d'ouverture) : (A) statu quo, régularisation mensuelle par OD en
   s'aidant de `stock-check` ; (B) écritures automatiques vers des comptes à choisir (ex. variation de stock, pertes) — à demander à votre expert-comptable,
   puis à implémenter avec un test par origine.
2. **TVA** : la base reste la **date de facture** (régime des débits) ; la caisse compte à la date de clôture de la session, les dépenses à la date de la dépense.
   À valider avec votre comptable avant tout dépôt.
3. **Prix de caisse TTC / prix des documents HT** (§2) : à conserver ou à harmoniser.

## 6. Non couvert, dit franchement

- **Le chat IA lui-même** (`app/api/ai/chat`, appel d'un modèle) : non testable sans clé d'API de modèle ; seules les 7 routes de données `/ia/*` sont testées. Le frontend n'appelle d'ailleurs pas ces routes (surface d'API inutilisée).
- Les secteurs de **fabrication, négoce, santé, automobile…** sont couverts pour leurs mouvements de stock par `sector.e2e.js` (230 contrôles), mais seuls l'immobilier, les services et la restauration passent par `flows.e2e.js` jusqu'à la comptabilité ; les autres facturent par le même chemin (`BILLABLE` → brouillon → validation), sans parcours comptable dédié.
- Pas d'écran pour `stock-check`.

## 7. Rejouer

```bash
cd backend && npm run build
E2E_ADMIN_URL=postgres://postgres@127.0.0.1:5433/postgres E2E_RLS=1 E2E_ONLY=flows    bash test/e2e/run.sh   # 97 contrôles
E2E_ADMIN_URL=postgres://postgres@127.0.0.1:5433/postgres E2E_RLS=1 E2E_ONLY=ia-routes bash test/e2e/run.sh   # 57 contrôles
```
