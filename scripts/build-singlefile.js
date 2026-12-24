'use strict';

const fs = require('fs');
const path = require('path');
const vm = require('vm');
const { spawn } = require('child_process');

const rootDir = path.resolve(__dirname, '..');
const distDir = path.join(rootDir, 'dist');
const tmpDir = path.join(rootDir, 'node_modules', '.tmp');
const tscBin = path.join(rootDir, 'node_modules', 'typescript', 'bin', 'tsc');

const skipTypecheck = process.argv.includes('--skip-typecheck');

function resolveDep(name) {
  return require(require.resolve(name, {
    paths: [rootDir, path.join(rootDir, 'node_modules', 'vite')]
  }));
}

function formatMs(ms) {
  return `${(ms / 1000).toFixed(2)}s`;
}

function runTypecheck() {
  if (skipTypecheck) {
    return Promise.resolve({ skipped: true, durationMs: 0 });
  }
  fs.mkdirSync(tmpDir, { recursive: true });
  const start = Date.now();
  return new Promise((resolve, reject) => {
    const child = spawn(process.execPath, [tscBin, '--noEmit'], {
      cwd: rootDir,
      stdio: 'inherit'
    });
    child.on('error', reject);
    child.on('close', (code) => {
      const durationMs = Date.now() - start;
      if (code !== 0) {
        reject(new Error(`TypeScript-Prüfung fehlgeschlagen (Exit-Code ${code}).`));
        return;
      }
      resolve({ skipped: false, durationMs });
    });
  });
}

async function buildJs(esbuild) {
  const start = Date.now();
  const ignoreCssPlugin = {
    name: 'ignore-css',
    setup(build) {
      build.onResolve({ filter: /\.css$/ }, (args) => ({
        path: args.path,
        namespace: 'ignore-css'
      }));
      build.onLoad({ filter: /.*/, namespace: 'ignore-css' }, () => ({
        contents: '',
        loader: 'js'
      }));
    }
  };

  const result = await esbuild.build({
    entryPoints: [path.join(rootDir, 'src', 'main.tsx')],
    bundle: true,
    format: 'iife',
    platform: 'browser',
    target: ['es2018'],
    minify: true,
    write: false,
    tsconfig: path.join(rootDir, 'tsconfig.json'),
    define: {
      'process.env.NODE_ENV': '"production"'
    },
    plugins: [ignoreCssPlugin],
    logLevel: 'warning'
  });

  if (!result.outputFiles || result.outputFiles.length === 0) {
    throw new Error('esbuild hat kein JS-Bundle erzeugt.');
  }

  return {
    code: result.outputFiles[0].text,
    durationMs: Date.now() - start
  };
}

async function buildCss(esbuild) {
  const start = Date.now();
  const postcss = resolveDep('postcss');
  const tailwindcss = resolveDep('tailwindcss');
  const autoprefixer = resolveDep('autoprefixer');
  const tailwindConfigPath = path.join(rootDir, 'tailwind.config.js');
  const cssPath = path.join(rootDir, 'src', 'index.css');
  const cssSource = fs.readFileSync(cssPath, 'utf8');

  const postcssResult = await postcss([
    tailwindcss(tailwindConfigPath),
    autoprefixer()
  ]).process(cssSource, {
    from: cssPath
  });

  const minified = await esbuild.transform(postcssResult.css, {
    loader: 'css',
    minify: true
  });

  return {
    code: minified.code,
    durationMs: Date.now() - start
  };
}

async function main() {
  const totalStart = Date.now();
  const esbuild = resolveDep('esbuild');

  console.log(
    skipTypecheck
      ? '==> Single-File-Build (esbuild + Tailwind CSS, ohne tsc)'
      : '==> Paralleler Single-File-Build (tsc + esbuild + Tailwind CSS)'
  );

  const [tscRes, jsRes, cssRes] = await Promise.all([
    runTypecheck(),
    buildJs(esbuild),
    buildCss(esbuild)
  ]);

  const indexHtmlPath = path.join(rootDir, 'index.html');
  if (!fs.existsSync(indexHtmlPath)) {
    throw new Error('index.html wurde nicht gefunden.');
  }

  let html = fs.readFileSync(indexHtmlPath, 'utf8');

  // Remove dev module script tag
  html = html.replace(
    /<script\b[^>]*type=["']module["'][^>]*src=["']\/src\/main\.tsx["'][^>]*><\/script>\s*/gi,
    ''
  );

  // Inject inline minified CSS before </head>
  const headCloseIdx = html.lastIndexOf('</head>');
  if (headCloseIdx === -1) {
    throw new Error('</head> Tag in index.html nicht gefunden.');
  }
  const safeCss = cssRes.code.replace(/<\/style/gi, '<\\/style');
  html =
    html.slice(0, headCloseIdx) +
    `  <style>\n${safeCss}\n  </style>\n  ` +
    html.slice(headCloseIdx);

  // Inject inline minified JS before </body>
  const bodyCloseIdx = html.lastIndexOf('</body>');
  if (bodyCloseIdx === -1) {
    throw new Error('</body> Tag in index.html nicht gefunden.');
  }
  const safeJs = jsRes.code.replace(/<\/script/gi, '<\\/script');
  html =
    html.slice(0, bodyCloseIdx) +
    `  <script>\n${safeJs}\n  </script>\n  ` +
    html.slice(bodyCloseIdx);

  // Integrity checks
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
  new vm.Script(jsRes.code, { filename: 'portfolio-capacity-simulator.html' });

  fs.mkdirSync(distDir, { recursive: true });
  const outPath = path.join(distDir, 'portfolio-capacity-simulator.html');
  fs.writeFileSync(outPath, html, 'utf8');

  const sizeKiB = (Buffer.byteLength(html, 'utf8') / 1024).toFixed(1);
  const totalMs = Date.now() - totalStart;
  const tscLabel = tscRes.skipped ? 'übersprungen' : formatMs(tscRes.durationMs);

  console.log(
    `Single-File-HTML erstellt: ${outPath} (${sizeKiB} KiB)`
  );
  console.log(
    `Zeiten: tsc=${tscLabel} | esbuild JS=${formatMs(
      jsRes.durationMs
    )} | Tailwind CSS=${formatMs(cssRes.durationMs)} | Gesamt=${formatMs(totalMs)}`
  );
}

main().catch((err) => {
  console.error('\nBuild fehlgeschlagen:', err && err.message ? err.message : err);
  process.exit(1);
});
