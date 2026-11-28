// Post-processing of the exported web build:
//  1. PWA metadata in index.html (manifest, theme color, Apple web-app tags)
//  2. Service-worker precache list with every build file, so every screen works offline after the first visit.
import { createHash } from 'node:crypto';
import { readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

const dist = fileURLToPath(new URL('../dist/', import.meta.url));
const indexPath = join(dist, 'index.html');
let html = readFileSync(indexPath, 'utf8');
if (!html.includes('manifest.webmanifest')) {
  const tags = [
    '<link rel="manifest" href="/manifest.webmanifest" />',
    '<meta name="theme-color" content="#0B1F3A" />',
    '<meta name="description" content="Karylle CELE Exam — AI-powered Civil Engineer Licensure Examination simulator (PRC 2026 program)." />',
    '<meta name="apple-mobile-web-app-capable" content="yes" />',
    '<meta name="apple-mobile-web-app-title" content="CELE Exam" />',
    '<link rel="apple-touch-icon" href="/icon-512.png" />',
  ].join('\n    ');
  html = html.replace('</head>', `    ${tags}\n  </head>`);
  writeFileSync(indexPath, html);
}

const files = [];
(function walk(dir) {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) walk(p);
    else files.push('/' + relative(dist, p).split('\\').join('/'));
  }
})(dist);
const precache = files.filter((f) => !['/sw.js', '/metadata.json', '/index.html'].includes(f) && !f.endsWith('.map'));
const hash = createHash('sha256').update(precache.join('|')).digest('hex').slice(0, 12);
const swPath = join(dist, 'sw.js');
const sw = readFileSync(swPath, 'utf8').replace('const PRECACHE = [];', `const PRECACHE = ${JSON.stringify(precache)};`).replace("const BUILD = 'dev';", `const BUILD = '${hash}';`);
writeFileSync(swPath, sw);
console.log(`postbuild: PWA tags added; service worker precaches ${precache.length} files (build ${hash})`);
