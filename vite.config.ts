import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

/**
 * Converts Vite's ES module `<script type="module" crossorigin>` into a classic
 * `<script defer>` and strips `crossorigin` attributes so older Fire OS WebViews
 * can parse and run the bundled launcher reliably with zero module/CORS failures.
 */
function firetvClassicScriptPlugin(): Plugin {
  return {
    name: 'firetv-classic-script',
    enforce: 'post',
    transformIndexHtml(html) {
      return html
        .replace(
          /<script\s+type="module"\s+crossorigin\s+src="([^"]+)"\s*><\/script>/gi,
          '<script defer src="$1"></script>'
        )
        .replace(
          /<script\s+type="module"\s+src="([^"]+)"\s*><\/script>/gi,
          '<script defer src="$1"></script>'
        )
        .replace(
          /<link\s+rel="stylesheet"\s+crossorigin\s+href="([^"]+)"\s*\/?>/gi,
          '<link rel="stylesheet" href="$1" />'
        )
        .replace(/\s*<link\s+rel="modulepreload"[^>]*>/gi, '');
    },
  };
}

export default defineConfig(({ mode }) => {
  const isFireTv = mode === 'firetv';

  return {
    base: './',
    plugins: [
      react(),
      tailwindcss(),
      ...(isFireTv ? [firetvClassicScriptPlugin()] : []),
    ],
    experimental: isFireTv
      ? {
          renderBuiltUrl(filename) {
            return `./${filename}`;
          },
        }
      : undefined,
    build: isFireTv
      ? {
          target: 'es2015',
          cssTarget: 'chrome61',
          minify: 'esbuild',
          rollupOptions: {
            output: {
              format: 'iife',
              name: 'FireTVLauncherApp',
              inlineDynamicImports: true,
              entryFileNames: 'assets/app-[hash].js',
              assetFileNames: 'assets/[name]-[hash][extname]',
            },
          },
        }
      : undefined,
    server: {
      host: '0.0.0.0',
      port: 3000,
      allowedHosts: true,
    },
  };
});
