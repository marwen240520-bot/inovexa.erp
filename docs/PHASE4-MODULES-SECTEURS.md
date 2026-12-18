# Phase 4 — Modules de secteur : montée de niveau mesurée

Aucun module n'a été renommé ni supprimé (les 91 modules et leurs codes sont inchangés). Les niveaux sont ceux de `sector-modules.maturity.ts`,
source unique du catalogue (`docs/CATALOGUE-SECTEURS.md`), de la page des éditions du site et de l'audit.

| Niveau | Sens | Avant | Après |
|---|---|--:|--:|
| 1 | suivi structuré : champs, statuts libres, archivage, historique, droits, liens vers le cœur | 56 | **24** |
| 2 | niveau 1 + workflow : seules les transitions du cycle réel sont permises | 4 | **22** |
| 3 | règle métier EXÉCUTÉE par le serveur (calcul, refus, état dérivé, stock, facture en brouillon) | 31 | **45** |

Un module n'est compté « niveau 3 » que s'il y a **une règle dans le code, un test unitaire et un contrôle par l'API** : pour les 14 règles ajoutées,
`backend/test/unit/sector-modules-rules.spec.ts` (19 tests, dont « une règle ne s'ajoute pas sans ses cas de test ») et
`backend/test/e2e/sector-rules.e2e.js` (165 contrôles, sous RLS).

## 1. Règles ajoutées (niveau 3) — `sector-modules.rules.ts`

Fonctions pures, appliquées dans la transaction d'enregistrement. **Calculé** = le serveur écrase la valeur saisie ; **refusé** = 400 avec un message ; **dérivé** = le statut change tout seul.

| Module | Règle | Effet |
|---|---|---|
| `commerce.cash_audit` | écart = compté − attendu ; un écart non nul ne se justifie qu'avec une explication | calculé, refusé |
| `commerce.promotions` | remise en % ≤ 100 ; une promotion active a une valeur positive | refusé |
| `wholesale.rebates` | remise = chiffre d'affaires × taux ; ni approuvée ni payée à 0 | calculé, refusé |
| `wholesale.credit_limits` | encours > limite accordée ⇒ le dossier passe « À réviser » | dérivé |
| `energy.meter_readings` | consommation = index actuel − index précédent ; un index qui recule est refusé (compteur remplacé : on laisse les index vides) | calculé, refusé |
| `healthcare.cold_chain` | relevé hors plage min–max ⇒ « alerte » ; il ne redevient « conforme » qu'avec une action corrective ; plage inversée refusée | dérivé, refusé |
| `beauty.gift_cards` | solde ≤ valeur (= valeur à la création) ; solde 0 ⇒ « Utilisée » ; on n'utilise pas une carte qui a encore du solde | calculé, dérivé, refusé |
| `beauty.memberships` | séances restantes ≤ achetées (forfait neuf = plein) ; 0 restante ⇒ « Utilisé » | calculé, dérivé, refusé |
| `beauty.commissions` | commission = chiffre généré × taux ; pas de paiement à 0 | calculé, refusé |
| `textile.subcontracting` | pièces rendues ≤ envoyées ; un retour se saisit avec les pièces rendues (retour partiel accepté) | refusé |
| `textile.quality` | défauts ≤ pièces contrôlées ; jamais « conforme » avec des défauts | refusé |
| `education.sessions` | inscrits ≤ places | refusé |
| `education.trainers` | rémunération = heures × taux horaire ; pas de paiement à 0 | calculé, refusé |
| `nonprofit.activities` | femmes et jeunes ≤ bénéficiaires (chaque catégorie est comprise dans le total) | refusé |

**Enregistrements existants préservés.** Un *refus* ne s'applique que si la saisie touche aux champs concernés ; une fiche ancienne devenue incohérente
avant la règle reste modifiable pour tout le reste (prouvé : relevé de compteur dont l'index recule → renommer = 200, retoucher l'index = 400).
Un champ *calculé* est recalculé quand l'enregistrement est enregistré de nouveau (la modification apparaît dans l'historique du module).

## 2. Workflows ajoutés (niveau 2, ou 3 quand une règle s'y ajoute)

Seulement des cycles à conséquence (argent, accord, conformité), où sauter une étape n'a pas de sens ; un état final reste terminal (convention du projet, testée).

`wholesale.rounds`, `wholesale.rebates`, `ecommerce.cod_collections`, `ecommerce.returns`, `automotive.warranties`, `manufacturing.maintenance`,
`construction.subcontractors`, `energy.installations`, `energy.subsidies`, `healthcare.insurance_claims`, `healthcare.wholesaler_orders`,
`beauty.commissions`, `restaurant.deliveries`, `education.sessions`, `education.trainers`, `education.certificates`, `services.proposals`,
`nonprofit.donor_reports`, `logistics.rounds`, `logistics.claims`, `logistics.customs`, `other.contracts`.

Chacun est parcouru par l'API (`sector-rules.e2e.js`) : démarrage au premier statut, saut interdit refusé (400 « interdit »), parcours légal accepté, état final non rouvrable.
Une **correction explicite** reste possible pour les personnes qui ont le droit de restauration (`forceStatus: true`), tracée dans l'historique.

## 3. Changements de comportement à connaître

- Dans ces 22 modules, un statut ne se choisit plus librement : le formulaire ne propose que les suites permises (l'écran lit déjà les workflows du serveur).
- Un nouvel enregistrement d'un module à workflow démarre à son premier statut.
- Quatre statuts sont maintenant posés par le serveur : relevé de froid hors plage → « alerte » ; limite de crédit dépassée → « À réviser » ; carte cadeau soldée → « Utilisée » ; forfait épuisé → « Utilisé ».
- Cinq montants/quantités sont calculés par le serveur (écart de caisse, remise de fin d'année, commission, vacation, consommation) : la valeur saisie à la main est remplacée quand les éléments du calcul sont fournis.
- Le test du site `editions.test.ts` annonce désormais 1 workflow pour l'édition « Polyvalent » (Contrats), au lieu de 0.

## 4. Les 24 modules laissés au niveau 1, et pourquoi

Rien n'est « impossible » : pour chacun, ajouter une règle exigerait **une décision de gestion qui n'appartient pas au code**, ou une donnée que l'ERP n'a pas.

| Raison | Modules |
|---|---|
| Fiche de référence sans cycle de vie ni calcul sûr | `beauty.service_menu`, `automotive.vehicles` (le VIN unique est déjà imposé), `agrifood.plots`, `realestate.properties` |
| Cycle réellement libre (un véhicule, un engin, un équipement va et vient entre états) | `logistics.fleet`, `construction.equipment`, `healthcare.equipment`, `other.assets` |
| Règle qui dépend d'une politique propre à l'entreprise (paliers de fidélité, tarifs revendeurs, forfaits, base de commission du mandat, sens de l'« allotement ») | `commerce.loyalty`, `wholesale.reseller_prices`, `hospitality.packages`, `hospitality.agencies`, `realestate.mandates` |
| Statut qui dépend de la date du jour : il faudrait une tâche planifiée, pas une règle de saisie | `agrifood.certifications`, `nonprofit.members` |
| Suivi souple (pipeline, tickets, journal) : un workflow rigide gênerait plus qu'il n'aiderait | `realestate.leads`, `ecommerce.campaigns`, `other.requests`, `hospitality.guest_requests`, `construction.site_diary`, `construction.safety`, `restaurant.hygiene` |
| Nécessite l'historique d'autres enregistrements ou un écran dédié | `logistics.fuel` (consommation aux 100 km : kilométrage précédent du véhicule), `textile.fabrics` (la réception devrait mouvementer le stock : décision commune avec `manufacturing.material_needs`) |

## 5. Rejouer

```bash
cd backend && npm run build
npx jest test/unit/sector-modules                       # règles, workflows, maturité, catalogue
E2E_ADMIN_URL=postgres://postgres@127.0.0.1:5433/postgres E2E_RLS=1 E2E_ONLY=sector-rules bash test/e2e/run.sh   # 165 contrôles
npm run docs:editions && npm run docs:catalogue          # régénère la page des éditions et le catalogue
```
