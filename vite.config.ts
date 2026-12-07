import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import path from 'path';
import fs from 'node:fs';
import {defineConfig, type Plugin} from 'vite';

// PDF standard fonts must be published at stable, unhashed names: PDF.js
// resolves individual font files relative to standardFontDataUrl at runtime.
function menu10PdfFonts(): Plugin {
  const directory = path.resolve(__dirname, 'node_modules/pdfjs-dist/standard_fonts');
  return {
    name: 'zain-menu10-pdf-standard-fonts',
    apply: 'build',
    generateBundle() {
      const names = fs.readdirSync(directory).filter(name => /\.(pfb|ttf|otf|txt)$/i.test(name) || /license/i.test(name));
      if (!names.some(name => /\.(pfb|ttf|otf)$/i.test(name))) {
        this.error('PDF.js standard fonts missing; refusing to publish an incomplete converter.');
      }
      for (const name of names) {
        const source = fs.readFileSync(path.join(directory, name));
        this.emitFile({type: 'asset', fileName: 'pdfjs-standard-fonts/' + name, source});
      }
    },
  };
}

// Publish a real HTML entry for the direct cover URL on static hosts.
function coverDirectEntry(): Plugin {
  let output = '';
  return {
    name: 'zain-cover-direct-entry',
    apply: 'build',
    configResolved(config) {
      output = path.resolve(config.root, config.build.outDir);
    },
    closeBundle() {
      const source = path.join(output, 'index.html');
      const directory = path.join(output, 'pembuatancover');
      fs.mkdirSync(directory, { recursive: true });
      fs.copyFileSync(source, path.join(directory, 'index.html'));
    },
  };
}

export default defineConfig(() => {
  return {
    plugins: [react(), tailwindcss(), menu10PdfFonts(), coverDirectEntry()],
    base: process.env.VITE_BASE_PATH || '/',
    build: {
      target: ['chrome109', 'firefox115', 'safari16'],
      cssTarget: ['chrome109', 'firefox115', 'safari16'],
    },
    resolve: {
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
