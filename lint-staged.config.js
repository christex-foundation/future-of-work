/**
 * @filename: lint-staged.config.js
 * @type {import('lint-staged').Configuration}
 */

module.exports = {
  '*.{js,jsx,ts,tsx,json,jsonc,css}': [
    'biome check --write --no-errors-on-unmatched --files-ignore-unknown=true',
  ],
  '**/*.ts?(x)': () => 'pnpm check-types',
};
