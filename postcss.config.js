const tailwindcss = require('@tailwindcss/postcss');
const wrapCssModulesAsGlobal = require('./scripts/css-modules-as-global.cjs');

module.exports = {
  plugins: [tailwindcss, wrapCssModulesAsGlobal],
};
