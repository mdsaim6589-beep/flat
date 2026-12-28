import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import vm from 'vm';
import { build } from 'vite';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');

async function buildStandaloneHtml() {
  const result = await build({
    root: rootDir,
    mode: 'production',
    configFile: false,
    publicDir: false,
    logLevel: 'warn',
    define: {
      'process.env.NODE_ENV': JSON.stringify('production'),
    },
    plugins: [react(), tailwindcss()],
    resolve: {
      dedupe: ['react', 'react-dom'],
      alias: {
        '@': rootDir,
      },
    },
    build: {
      write: false,
      sourcemap: false,
      cssCodeSplit: false,
      assetsInlineLimit: 100_000_000,
      rollupOptions: {
        output: {
          format: 'iife',
          inlineDynamicImports: true,
        },
      },
    },
  });

  const outputs = Array.isArray(result) ? result : [result];
  let jsCode = '';
  let cssCode = '';

  for (const out of outputs) {
    if (!('output' in out)) continue;
    for (const item of out.output) {
      if (item.type === 'chunk' && item.isEntry) {
        jsCode = item.code;
      } else if (item.type === 'asset' && item.fileName.endsWith('.css')) {
        cssCode += typeof item.source === 'string' ? item.source : item.source.toString('utf8');
      }
    }
  }

  if (!jsCode) {
    throw new Error('Standalone HTML build failed: no entry JS bundle produced.');
  }

  // Validate compiled JS parses cleanly before embedding
  new vm.Script(jsCode, { filename: 'flat-standalone-bundle.js' });

  const templateHtml = fs.readFileSync(path.join(rootDir, 'index.html'), 'utf8');

  // Safely escape any literal closing tags inside inline CSS/JS
  const safeCss = cssCode.replace(/<\/style/gi, '<\\/style');
  const safeJs = jsCode.replace(/<\/script/gi, '<\\/script');

  // CRITICAL: Always pass a function to String.prototype.replace so `$&`, `$'`, `` $` ``,
  // and `$$` sequences inside minified React/Three.js are NEVER interpreted as backreferences!
  const withoutDevScript = templateHtml.replace(
    /<script\s+type="module"\s+src="\/src\/main\.tsx"\s*><\/script>/i,
    () => '',
  );

  const withStyles = withoutDevScript.replace(
    /<\/head>/i,
    () => `    <style id="flat-standalone-css">${safeCss}</style>\n  </head>`,
  );

  const assembleStandaloneVariant = (bootstrapCode, outFileName) => {
    const html = withStyles.replace(
      /<\/body>/i,
      () =>
        `    <script id="flat-standalone-boot">${bootstrapCode}</script>\n    <script id="flat-standalone-bundle">${safeJs}</script>\n  </body>`,
    );

    const headCloseCount = (html.match(/<\/head>/gi) || []).length;
    const bodyCloseCount = (html.match(/<\/body>/gi) || []).length;
    if (headCloseCount !== 1 || bodyCloseCount !== 1) {
      throw new Error(
        `Standalone HTML integrity check failed for ${outFileName} (</head> count=${headCloseCount}, </body> count=${bodyCloseCount}).`,
      );
    }

    const outPath = path.join(outDir, outFileName);
    fs.writeFileSync(outPath, html, 'utf8');
    const sizeKb = (Buffer.byteLength(html, 'utf8') / 1024).toFixed(1);
    console.log(`Standalone HTML generated: public/${outFileName} (${sizeKb} KB)`);
  };

  const outDir = path.join(rootDir, 'public');
  fs.mkdirSync(outDir, { recursive: true });

  assembleStandaloneVariant('window.__FLAT_STANDALONE__ = true;', 'flat-blueprint-3d.html');
  assembleStandaloneVariant(
    'window.__FLAT_STANDALONE__ = true; window.__FLAT_MOBILE_PRESET__ = true;',
    'flat-blueprint-3d-mobile.html',
  );
}

buildStandaloneHtml().catch((err) => {
  console.error(err);
  process.exit(1);
});
