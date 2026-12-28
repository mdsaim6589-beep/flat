import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { execFile } from 'child_process';
import fs from 'fs';
import path from 'path';
import { defineConfig, Plugin } from 'vite';

function getNewestMtimeMs(targetPath: string): number {
  if (!fs.existsSync(targetPath)) return 0;
  const stat = fs.statSync(targetPath);
  if (!stat.isDirectory()) return stat.mtimeMs;
  let newest = stat.mtimeMs;
  for (const entry of fs.readdirSync(targetPath, { withFileTypes: true })) {
    if (entry.name === 'node_modules' || entry.name === 'dist' || entry.name === '.git') continue;
    const childMtime = getNewestMtimeMs(path.join(targetPath, entry.name));
    if (childMtime > newest) newest = childMtime;
  }
  return newest;
}

function standaloneHtmlDevPlugin(): Plugin {
  const rootDir = path.resolve(__dirname);
  const publicDir = path.join(rootDir, 'public');
  const scriptPath = path.join(rootDir, 'scripts', 'build-standalone.mjs');
  let inflightBuild: Promise<void> | null = null;

  const ensureFreshStandaloneBundles = async (requestedFile: string) => {
    const outPath = path.join(publicDir, requestedFile);
    const newestSourceMs = Math.max(
      getNewestMtimeMs(path.join(rootDir, 'src')),
      getNewestMtimeMs(path.join(rootDir, 'index.html')),
      getNewestMtimeMs(scriptPath),
    );

    const exists = fs.existsSync(outPath);
    const outMtime = exists ? fs.statSync(outPath).mtimeMs : 0;

    if (exists && outMtime >= newestSourceMs) {
      return;
    }

    if (!inflightBuild) {
      inflightBuild = new Promise<void>((resolve, reject) => {
        execFile(
          process.execPath,
          [scriptPath],
          { cwd: rootDir, env: { ...process.env, NODE_ENV: 'production' } },
          (err) => {
            inflightBuild = null;
            if (err) reject(err);
            else resolve();
          },
        );
      });
    }
    await inflightBuild;
  };

  return {
    name: 'standalone-html-dev-server',
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        const cleanUrl = (req.url || '').split('?')[0];
        if (cleanUrl !== '/flat-blueprint-3d.html' && cleanUrl !== '/flat-blueprint-3d-mobile.html') {
          next();
          return;
        }
        const fileName = cleanUrl.slice(1);
        ensureFreshStandaloneBundles(fileName)
          .then(() => {
            const filePath = path.join(publicDir, fileName);
            if (!fs.existsSync(filePath)) {
              next();
              return;
            }
            const html = fs.readFileSync(filePath, 'utf8');
            res.statusCode = 200;
            res.setHeader('Content-Type', 'text/html; charset=utf-8');
            res.setHeader('Cache-Control', 'no-store');
            res.end(html);
          })
          .catch((err) => {
            console.error('Failed to build standalone HTML on demand:', err);
            next();
          });
      });
    },
  };
}

export default defineConfig(() => {
  return {
    plugins: [
      react(),
      tailwindcss(),
      standaloneHtmlDevPlugin(),
      // Copies src/assets into dist/ so root-relative URLs like
      // "/src/assets/images/..." (e.g. generate_image output) still resolve
      // in production builds. Do not remove.
      {
        name: 'copy-unbundled-src-assets',
        apply: 'build',
        closeBundle(error?: Error): void {
          if (error) {
            return;
          }
          const distDir = path.resolve(__dirname, 'dist');
          const srcAssets = path.resolve(__dirname, 'src/assets');
          const distAssets = path.resolve(distDir, 'src/assets');
          if (fs.existsSync(distDir) && fs.existsSync(srcAssets)) {
            fs.cpSync(srcAssets, distAssets, { recursive: true, force: true });
          }
        },
      },
    ],
    // Pre-bundle pre-installed React hook libraries at boot so lazy discovery
    // with HMR disabled cannot split React across mismatched .vite/deps hashes.
    optimizeDeps: {
      include: ['react', 'react-dom', 'react-dom/client', 'lucide-react'],
    },
    resolve: {
      dedupe: ['react', 'react-dom'],
      alias: {
        '@': path.resolve(__dirname, '.'),
      },
    },
    server: {
      // HMR is disabled in AI Studio via DISABLE_HMR env var.
      // Do not modify—file watching is disabled to prevent flickering during agent edits.
      hmr: process.env.DISABLE_HMR !== 'true',
      // Disable file watching when DISABLE_HMR is true to save CPU during agent edits.
      watch: process.env.DISABLE_HMR === 'true' ? null : {},
    },
  };
});
