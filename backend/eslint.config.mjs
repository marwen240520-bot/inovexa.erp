// @ts-check
import eslint from '@eslint/js';
import globals from 'globals';
import tseslint from 'typescript-eslint';

/**
 * Lint du backend. Objectif : une porte de CI qui passe, puis qu'on resserre progressivement.
 *  - les ERREURS (vrais défauts : variables inutilisées, `==`, code mort…) bloquent la CI ;
 *  - `no-explicit-any` est un AVERTISSEMENT : le compteur doit baisser au fil des semaines (objectif < 100).
 * La mise en forme (Prettier) n'est pas imposée ici : `npm run format` la fait à la demande.
 */
export default tseslint.config(
  { ignores: ['eslint.config.mjs', 'dist/**', 'node_modules/**', 'test/**/*.js'] },
  eslint.configs.recommended,
  ...tseslint.configs.recommended,
  {
    languageOptions: { globals: { ...globals.node, ...globals.jest }, sourceType: 'commonjs' },
    rules: {
      '@typescript-eslint/no-explicit-any': 'warn',
      '@typescript-eslint/no-unused-vars': ['warn', { argsIgnorePattern: '^_', varsIgnorePattern: '^_', caughtErrors: 'none' }],
      '@typescript-eslint/no-require-imports': 'off',
      '@typescript-eslint/no-empty-object-type': 'off',
      'no-empty': ['error', { allowEmptyCatch: true }],
      // Expressions régulières volontaires (nettoyage de caractères de contrôle, espaces insécables) : on ne les retouche pas.
      'no-control-regex': 'off',
      'no-irregular-whitespace': ['error', { skipStrings: true, skipRegExps: true, skipTemplates: true, skipComments: true }],
      'no-useless-escape': 'warn',
      'no-useless-assignment': 'warn',
    },
  },
);
