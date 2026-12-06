#!/usr/bin/env node
/* Build a single self-contained Zanik.html from index.html + style.css + app.js */
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const read = f => readFileSync(resolve(root, f), 'utf8');
const readBin = f => readFileSync(resolve(root, f));   // binary: fonts, images

let html = read('index.html');
const css = read('style.css');
const js = read('app.js');

// the bundled brand font travels inside the file too (no network, no FOUT)
const font500 = readBin('assets/fonts/zanik-sans-500.woff2');
const font600 = readBin('assets/fonts/zanik-sans-600.woff2');
const inlineFonts = c => c
  .split("url('assets/fonts/zanik-sans-500.woff2')").join(`url(data:font/woff2;base64,${font500.toString('base64')})`)
  .split("url('assets/fonts/zanik-sans-600.woff2')").join(`url(data:font/woff2;base64,${font600.toString('base64')})`);

// the branded backdrop travels inside the file as well
const wallJpg = readBin('assets/zanik-wall.jpg');
const wallData = 'data:image/jpeg;base64,' + Buffer.from(wallJpg).toString('base64');
const inlineWall = t => t.split('assets/zanik-wall.jpg').join(wallData);
const jsInlined = inlineWall(js);

// inline the stylesheet
html = html.replace(/<link rel="stylesheet" href="style\.css">/, () => `<style>\n${inlineWall(inlineFonts(css))}\n</style>`);

// the Zanik mark travels inside the file (no external fetches)
const markSvg = read('assets/zanik-mark.svg');
const markData = 'data:image/svg+xml;base64,' + Buffer.from(markSvg).toString('base64');
html = html.split('assets/zanik-mark.svg').join(markData);

// inline the app (use a replacer function — `$$` in code would corrupt a plain replacement string)
html = html.replace(/<script src="app\.js"><\/script>/, () => `<script>\n${inlineWall(js.split('assets/zanik-mark.svg').join(markData))}\n</script>`);

// icon as a data URI (no external files needed)
const iconSvg = read('icon.svg');
const iconData = 'data:image/svg+xml;base64,' + Buffer.from(iconSvg).toString('base64');
html = html.replace(/href="data:image\/svg\+xml,<svg[\s\S]*?<\/svg>"/, () => `href="${iconData}"`);

// drop the PWA manifest link (single file must not fetch anything)
html = html.replace(/<link rel="manifest" href="manifest\.json">\s*/, '');

// no service worker inside a single file
html = html.replace(
  "navigator.serviceWorker.register('sw.js')",
  "Promise.resolve()"
);

// make the title explicit for the standalone copy
html = html.replace('<title>Zanik — Beast Browser</title>', '<title>Zanik — Beast Browser (standalone)</title>');

const banner = `<!--
  ⚡ ZANIK — BEAST BROWSER · single-file build
  ------------------------------------------------------------
  This one file contains the ENTIRE browser: all screens, tabs,
  omnibox, search, file hub, accounts, themes, widgets and PWA
  shell logic. No server, no install, no dependencies.

  Just open it in any browser on any device — Windows, macOS,
  Linux, Android, iOS, smart TV, even from a USB stick.

  Files you add are stored in this browser's IndexedDB/LocalStorage
  for the origin you opened it from (file:// or a domain).
  For native installs, use the .apk / .exe / .AppImage packages.
-->`;

writeFileSync(resolve(root, 'Zanik.html'), html.replace('<!DOCTYPE html>', '<!DOCTYPE html>\n' + banner), 'utf8');

// also emit a copy into the downloads folder for direct grabbing
mkdirSync(resolve(root, 'downloads/portable'), { recursive: true });
writeFileSync(resolve(root, 'downloads/portable/Zanik.html'), readFileSync(resolve(root, 'Zanik.html')));

const kb = n => (n / 1024).toFixed(1) + ' KB';
console.log('built Zanik.html', kb(html.length));
