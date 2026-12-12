// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 Christex Foundation
// Wrap route-sheet selectors in :global() so CSS modules keep unhashed
// class names. Pages Router only allows unhashed global CSS from _app.
// Turbopack cannot parse :global() inside @layer, so layers are flattened.
// Keyframes stay local so the CSS-module compiler can rewrite animation
// names in this file; `@keyframes :global(name)` is not valid there.
const path = require('node:path');

const TARGETS = new Set([
  'public.module.css',
  'app.module.css',
  'home.module.css',
  'st-globals.module.css',
]);

const splitSelectors = (selector) => {
  const parts = [];
  let current = '';
  let depth = 0;
  for (const ch of selector) {
    if (ch === '(' || ch === '[') {
      depth += 1;
    } else if (ch === ')' || ch === ']') {
      depth -= 1;
    }
    if (ch === ',' && depth === 0) {
      parts.push(current);
      current = '';
    } else {
      current += ch;
    }
  }
  parts.push(current);
  return parts;
};

const wrapSelector = (selector) =>
  splitSelectors(selector)
    .map((part) => {
      const value = part.trim();
      if (!value || value.includes(':global(') || value.startsWith('&')) {
        return part;
      }
      return `${part.replace(value, `:global(${value})`)}`;
    })
    .join(',');

const flattenLayers = (root) => {
  for (;;) {
    const layers = [];
    root.walkAtRules('layer', (atrule) => {
      layers.push(atrule);
    });
    if (layers.length === 0) {
      break;
    }
    for (const atrule of layers) {
      if (atrule.nodes && atrule.nodes.length > 0) {
        atrule.replaceWith(atrule.nodes);
      } else {
        atrule.remove();
      }
    }
  }
};

const plugin = () => ({
  postcssPlugin: 'css-modules-as-global',
  OnceExit(root, { result }) {
    const from = result.opts.from || '';
    if (!TARGETS.has(path.basename(from.split('?')[0]))) {
      return;
    }
    flattenLayers(root);
    root.walkRules((rule) => {
      if (
        rule.parent &&
        rule.parent.type === 'atrule' &&
        rule.parent.name.endsWith('keyframes')
      ) {
        return;
      }
      rule.selector = wrapSelector(rule.selector);
    });
  },
});

plugin.postcss = true;

module.exports = plugin;
