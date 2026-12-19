/**
 * Tailwind ne génère QUE les classes des écrans des modules métier (éditions sectorielles) : les fichiers de `content`.
 * Le reste de l'interface garde son CSS (app/globals.css et styles en ligne). `preflight` est désactivé : aucune remise à
 * zéro des styles de base n'est ajoutée au reste du site.
 *
 * Une classe Tailwind écrite dans un autre fichier que ceux-ci ne produira AUCUN style : ajoutez le fichier à `content`.
 * Le test navigateur `e2e/modules/secteur.spec.ts` vérifie que les écrans sectoriels sont bien mis en forme.
 */
module.exports = {
  content: ["./app/dashboard/sector/**/*.{ts,tsx}", "./components/erp/Sector*.{ts,tsx}"],
  corePlugins: { preflight: false },
};
