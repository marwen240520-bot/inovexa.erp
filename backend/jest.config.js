/** @type {import('jest').Config} */
module.exports = {
  moduleFileExtensions: ['js', 'json', 'ts'],
  rootDir: '.',
  testRegex: 'test/.*\\.spec\\.ts$',
  transform: { '^.+\\.ts$': ['ts-jest', { tsconfig: 'tsconfig.json', diagnostics: false }] },
  testEnvironment: 'node',
  testTimeout: 30000,
  // Plancher de couverture (cliquet) : à relever à chaque amélioration, jamais à baisser.
  // Visé : 70 % global, 90 % sur la fiscalité, la paie et la comptabilité.
  coverageThreshold: { global: { statements: 63, branches: 47, functions: 52, lines: 64 } },
};
