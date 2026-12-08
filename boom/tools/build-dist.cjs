#!/usr/bin/env node
'use strict';

const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '../..');
const DIST = path.join(ROOT, 'dist');
const BOOM_ROOT = path.join(ROOT, 'boom');

function copyDir(src, dst) {
  fs.mkdirSync(dst, { recursive: true });
  for (const entry of fs.readdirSync(src, { withFileTypes: true })) {
    const s = path.join(src, entry.name);
    const d = path.join(dst, entry.name);
    if (entry.isDirectory()) {
      copyDir(s, d);
    } else if (entry.isFile()) {
      fs.copyFileSync(s, d);
    }
  }
}

if (fs.existsSync(DIST)) {
  fs.rmSync(DIST, { recursive: true, force: true });
}
fs.mkdirSync(DIST, { recursive: true });

for (const file of ['index.html', 'store.html', 'style.css', 'favicon.svg', 'manifest.webmanifest', 'sw.js']) {
  const src = path.join(BOOM_ROOT, file);
  if (fs.existsSync(src)) {
    fs.copyFileSync(src, path.join(DIST, file));
  }
}

copyDir(path.join(BOOM_ROOT, 'shared'), path.join(DIST, 'shared'));
copyDir(path.join(BOOM_ROOT, 'src'), path.join(DIST, 'src'));
if (fs.existsSync(path.join(BOOM_ROOT, 'assets'))) {
  copyDir(path.join(BOOM_ROOT, 'assets'), path.join(DIST, 'assets'));
}

// GitHub Pages static SPA marker (prevents Jekyll from stripping underscore files)
fs.writeFileSync(path.join(DIST, '.nojekyll'), '');

console.log('Built HOGWARTS BOOM ONLINE v17.4 (AAA Red-Team Hardened · Server-Authoritative Online Rewards & Monotonic Store Ledger · Zero-Thrash Viewport · Tiered Lazy Assets · Pause & Audio Mixers · WCAG 2.1 AA · Replicated Cosmetics · 4 Bosses · 777 Adventure · PC-Feel Mobile · PWA) into dist/ successfully.');
