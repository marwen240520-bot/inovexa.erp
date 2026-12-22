/**
 * Tailwind ne génère QUE les classes des écrans des modules métier (éditions sectorielles) et du tableau de bord unique (grille des modules,
 * chiffres clés, bloc « métier », activité, indicateurs des modules ouverts) : les fichiers de `content`.
 * Le reste de l'interface garde son CSS (app/globals.css et styles en ligne). `preflight` est désactivé : aucune remise à
 * zéro des styles de base n'est ajoutée au reste du site.
 *
 * Une classe Tailwind écrite dans un autre fichier que ceux-ci ne produira AUCUN style : ajoutez le fichier à `content`.
 * Les tests navigateur `e2e/modules/secteur.spec.ts` (écrans sectoriels) et `e2e/modules/accueil-bureau.spec.ts` (tableau de bord unique)
 * vérifient que ces écrans sont bien mis en forme.
 */
module.exports = {
  content: ["./app/dashboard/sector/**/*.{ts,tsx}", "./components/erp/Sector*.{ts,tsx}", "./components/dashboard/*.{ts,tsx}"],
  corePlugins: { preflight: false },
};
