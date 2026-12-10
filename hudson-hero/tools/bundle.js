#!/usr/bin/env node
/* Builds hudson-hero-standalone.html: one file with the CSS and JS inlined,
 * so the game can be opened by double-clicking or shared as a single file.
 *   node hudson-hero/tools/bundle.js */
'use strict';
var fs = require('fs'), path = require('path');
var root = path.join(__dirname, '..');
var html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
html = html.replace(/<link rel="stylesheet" href="([^"]+)">/g, function (m, href) {
  return '<style>\n' + fs.readFileSync(path.join(root, href), 'utf8') + '\n</style>';
});
html = html.replace(/<script src="([^"]+)"><\/script>/g, function (m, src) {
  var js = fs.readFileSync(path.join(root, src), 'utf8').replace(/<\/script/gi, '<\\/script');
  return '<script>\n' + js + '\n</script>';
});
var out = path.join(root, 'hudson-hero-standalone.html');
fs.writeFileSync(out, html);
console.log('wrote ' + out + ' (' + Math.round(html.length / 1024) + ' KB)');
