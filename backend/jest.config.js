/** @type {import('jest').Config} */
module.exports = {
  moduleFileExtensions: ['js', 'json', 'ts'],
  rootDir: '.',
  testRegex: 'test/.*\\.spec\\.ts$',
  transform: { '^.+\\.ts$': ['ts-jest', { tsconfig: 'tsconfig.json', diagnostics: false }] },
  testEnvironment: 'node',
  testTimeout: 30000,
  // Couverture mesurée sur TOUT le code de l'API, pas seulement sur les fichiers que les tests importent (ce qui affichait
  // « 64 % » alors que les tests unitaires n'exécutent qu'une petite partie de src/). Hors mesure : entités (décorateurs),
  // migrations (SQL), démarrage (main.ts) et scripts en ligne de commande.
  collectCoverageFrom: ['src/**/*.ts', '!src/**/*.entity.ts', '!src/database/migrations/**', '!src/main.ts', '!src/cli/**'],
  // Plancher (cliquet) des tests UNITAIRES : à relever à chaque amélioration, jamais à baisser. Le reste du code est couvert par
  // les tests de bout en bout (npm run test:e2e:cov donne la couverture unitaires + bout en bout).
  coverageThreshold: { global: { statements: 15, branches: 14, functions: 12, lines: 15 } },
};
