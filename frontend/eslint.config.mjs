import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";

// Next.js 16 : `next lint` n'existe plus, le lint se lance avec `npm run lint` (eslint .).
// Même base que l'ancien .eslintrc.json (next/core-web-vitals) et mêmes règles personnalisées.
const eslintConfig = defineConfig([
  ...nextVitals,
  {
    rules: {
      "react/no-unescaped-entities": "off",
      "@next/next/no-img-element": "off",
      "react-hooks/exhaustive-deps": "warn",
      // Règles apparues avec Next.js 16 (eslint-plugin-react-hooks 7, pensées pour le React Compiler,
      // non activé ici) : signalées en avertissement pour les corriger au fil de l'eau.
      "react-hooks/immutability": "warn",
      "react-hooks/set-state-in-effect": "warn",
      "react-hooks/purity": "warn",
      "react-hooks/refs": "warn",
      "react-hooks/use-memo": "warn",
      "react-hooks/static-components": "warn",
      "@next/next/no-location-assign-relative-destination": "warn",
    },
  },
  // Jeton de session : un seul accès, lib/token.ts (getToken / setToken / clearToken). Une lecture directe contournerait la
  // session par cookie HttpOnly (valeur factice) et disperserait de nouveau la gestion du jeton dans les écrans.
  {
    files: ["**/*.ts", "**/*.tsx"],
    ignores: ["lib/token.ts", "e2e/**", "tests/**"], // les tests lisent le stockage du navigateur pour vérifier la session
    rules: {
      "no-restricted-syntax": [
        "error",
        {
          selector: "CallExpression[callee.object.name='localStorage'][callee.property.name=/^(getItem|setItem|removeItem)$/][arguments.0.value='token']",
          message: "Jeton de session : passer par lib/token.ts (getToken, setToken, clearToken).",
        },
      ],
    },
  },
  // Override default ignores of eslint-config-next.
  globalIgnores([
    // Default ignores of eslint-config-next:
    ".next/**",
    "out/**",
    "build/**",
    "next-env.d.ts",
  ]),
]);

export default eslintConfig;
