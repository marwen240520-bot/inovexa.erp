/**
 * Tailwind (3.x, déjà dans devDependencies) puis autoprefixer ; voir tailwind.config.js pour le périmètre.
 *
 * Dès qu'un fichier postcss.config.js existe, Next n'applique plus ses propres plugins de CSS : autoprefixer s'appuie alors sur les
 * navigateurs par défaut de browserslist, plus anciens que ceux que vise Next. On reprend donc ici les navigateurs visés par Next
 * (Chrome 111, Edge 111, Firefox 111, Safari 16.4) pour que les préfixes déjà produits jusqu'ici le restent, par exemple
 * `-webkit-backdrop-filter` (flou des cartes et des fenêtres) pour Safari et iPhone avant la version 18.
 */
module.exports = {
  plugins: {
    tailwindcss: {},
    autoprefixer: { overrideBrowserslist: ["chrome 111", "edge 111", "firefox 111", "safari 16.4"] },
  },
};
