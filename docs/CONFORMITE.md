# Conformité — ce qui reste à faire par des tiers

Ces points ne peuvent pas être réglés par du code seul. Chacun a un responsable et une preuve attendue.

## 1. Validation comptable et sociale (expert-comptable tunisien)
- [ ] TVA, retenue à la source, timbre fiscal : cas de test de `docs/ERP-PRO.md` relus et signés.
- [ ] Paie (CNSS, IRPP, CSS) : barèmes de `docs/VALIDATION-PAIE-COMPTA.md` validés pour l'année en cours ; case « validés » cochée par la société.
- [ ] Écritures comptables et états (balance, résultat, TVA) rapprochés d'un exercice réel.
- **Preuve** : attestation écrite de l'expert, datée, conservée dans le dépôt privé de l'entreprise.

## 2. Facture électronique El Fatoora / TTN
- [ ] Factures TEIF (`docs/EL-FATOORA.md`) déposées en environnement de test officiel et **acceptées** par la plateforme.
- [ ] Signature électronique (certificat) testée de bout en bout.
- **Preuve** : accusés de réception TTN archivés.

## 3. Protection des données (loi organique 2004-63, INPDP)
- [ ] Déclaration / autorisation auprès de l'INPDP, selon le traitement.
- [ ] Registre des traitements (finalités, durées de conservation, sous-traitants : hébergeur, SMTP, Anthropic pour l'assistant).
- [ ] Export des données d'un utilisateur et suppression de compte testés (fonctions existantes : vérifier le parcours complet).
- [ ] Politique de confidentialité et conditions à jour (`frontend/content/site/pages/privacy.*`).
- [ ] Contrat de sous-traitance avec chaque prestataire traitant des données personnelles.

## 4. Audit de sécurité
- [ ] Revue OWASP ASVS niveau 2 (chapitres V2 authentification, V3 sessions, V4 contrôle d'accès, V5 validation, V8 données, V14 configuration).
- [ ] Test d'intrusion externe (portée : API, interface, flux d'inscription, isolation entre sociétés).
- **Preuve** : rapport, plan de correction, contrôle de reprise.

## 5. Accessibilité et mobile
- [ ] Audit WCAG 2.1 AA (Lighthouse + lecteur d'écran) des 10 pages principales.
- [ ] Tests sur Android et iOS (Chrome, Safari).
