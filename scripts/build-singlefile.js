'use strict';

const fs = require('fs');
const path = require('path');
const { spawnSync } = require('child_process');

const rootDir = path.resolve(__dirname, '..');
const distDir = path.join(rootDir, 'dist');
const tscBin = path.join(rootDir, 'node_modules', 'typescript', 'bin', 'tsc');
const viteBin = path.join(rootDir, 'node_modules', 'vite', 'bin', 'vite.js');

function runStep(label, args, extraEnv) {
  console.log(`\n==> ${label}`);
  const result = spawnSync(process.execPath, args, {
    cwd: rootDir,
    stdio: 'inherit',
    env: Object.assign({}, process.env, extraEnv || {})
  });
  if (result.error) {
    throw result.error;
  }
  if (result.status !== 0) {
    process.exit(result.status || 1);
  }
}

function resolveDistAsset(href) {
  const cleanPath = href.replace(/^\.\//, '').replace(/^\//, '');
  return path.join(distDir, cleanPath);
}

runStep('TypeScript-Prüfung (tsc --noEmit)', [tscBin, '--noEmit']);
runStep('Vite Single-File-Build (IIFE)', [viteBin, 'build'], {
  SINGLEFILE: '1'
});

const indexHtmlPath = path.join(distDir, 'index.html');
if (!fs.existsSync(indexHtmlPath)) {
  throw new Error('dist/index.html wurde nicht erzeugt.');
}

let html = fs.readFileSync(indexHtmlPath, 'utf8');

// 1. Inline all stylesheet <link rel="stylesheet" ...> tags
html = html.replace(
  /<link\b[^>]*rel=["']stylesheet["'][^>]*href=["']([^"']+)["'][^>]*\/?>/gi,
  function (_match, href) {
    const cssPath = resolveDistAsset(href);
    if (!fs.existsSync(cssPath)) {
      throw new Error(`Stylesheet nicht gefunden: ${cssPath}`);
    }
    const css = fs
      .readFileSync(cssPath, 'utf8')
      .replace(/<\/style/gi, '<\\/style');
    return `<style>\n${css}\n</style>`;
  }
);

// Remove optional modulepreload links if present
html = html.replace(
  /<link\b[^>]*rel=["']modulepreload["'][^>]*\/?>\s*/gi,
  ''
);

// 2. Collect and remove external <script ... src="..."></script> tags
const inlineScripts = [];
html = html.replace(
  /<script\b[^>]*src=["']([^"']+)["'][^>]*><\/script>\s*/gi,
  function (_match, src) {
    const jsPath = resolveDistAsset(src);
    if (!fs.existsSync(jsPath)) {
      throw new Error(`Script-Bundle nicht gefunden: ${jsPath}`);
    }
    const js = fs
      .readFileSync(jsPath, 'utf8')
      .replace(/<\/script/gi, '<\\/script');
    inlineScripts.push(js);
    return '';
  }
);

if (inlineScripts.length === 0) {
  throw new Error('Kein Script-Bundle in dist/index.html gefunden.');
}

// 3. Insert inline <script> right before </body> (after <div id="root"></div>)
const bodyCloseIdx = html.lastIndexOf('</body>');
if (bodyCloseIdx === -1) {
  throw new Error('</body> Tag in dist/index.html nicht gefunden.');
}

const scriptBlock = inlineScripts
  .map((code) => `  <script>\n${code}\n  </script>`)
  .join('\n');

html =
  html.slice(0, bodyCloseIdx) +
  scriptBlock +
  '\n  ' +
  html.slice(bodyCloseIdx);

// 4. Integrity assertions
if (!html.includes('<div id="root"></div>')) {
  throw new Error('Integritätsprüfung fehlgeschlagen: <div id="root"></div> fehlt.');
}
if (!html.includes('<style>')) {
  throw new Error('Integritätsprüfung fehlgeschlagen: Inline-<style> fehlt.');
}
if (!html.includes('<script>')) {
  throw new Error('Integritätsprüfung fehlgeschlagen: Inline-<script> fehlt.');
}
if (/["']\/assets\//i.test(html)) {
  throw new Error(
    'Integritätsprüfung fehlgeschlagen: Es sind noch /assets/-Referenzen enthalten.'
  );
}

const outPath = path.join(distDir, 'portfolio-capacity-simulator.html');
fs.writeFileSync(outPath, html, 'utf8');

const sizeKiB = (Buffer.byteLength(html, 'utf8') / 1024).toFixed(1);
console.log(`\nSingle-File-HTML erstellt: ${outPath} (${sizeKiB} KiB)`);
