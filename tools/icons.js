// The drawn icons ({{fa:house}} in the sources), from the copies of Font Awesome Free in vendor/fontawesome.
'use strict';
const fs = require('fs'), path = require('path');
exports.icon = (name) => {
  const file = path.join(__dirname, '..', 'vendor', 'fontawesome', 'solid', name + '.svg');
  const m = /viewBox="([^"]+)"[\s\S]*?<path[^>]* d="([^"]+)"/.exec(fs.readFileSync(file, 'utf8'));
  if (!m) throw new Error('vendor/fontawesome/solid/' + name + '.svg: no picture found in it');
  return `<svg class="fa" viewBox="${m[1]}" aria-hidden="true"><path d="${m[2]}"/></svg>`;
};
exports.icons = (text) => text.replace(/\{\{fa:([\w-]+)\}\}/g, (m, name) => exports.icon(name));
