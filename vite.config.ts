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

// Link 3: publish OCR runtime and Indonesian model on the same origin as
// the site, eliminating remote CDN fetches on older browsers.
function link3LocalAssets(): Plugin {
  const directories = [
    ['link3-ocr/worker.min.js', 'node_modules/tesseract.js/dist/worker.min.js'],
    ['link3-ocr/worker.min.js.LICENSE.txt', 'node_modules/tesseract.js/dist/worker.min.js.LICENSE.txt'],
    ['link3-ocr/core-LICENSE.txt', 'node_modules/tesseract.js-core/LICENSE'],
    ['link3-ocr/language-README.txt', 'node_modules/@tesseract.js-data/ind/README.md'],
    ['link3-ocr/tesseract-core-lstm.wasm.js', 'node_modules/tesseract.js-core/tesseract-core-lstm.wasm.js'],
    ['link3-ocr/tesseract-core-simd-lstm.wasm.js', 'node_modules/tesseract.js-core/tesseract-core-simd-lstm.wasm.js'],
    ['link3-ocr/tesseract-core-relaxedsimd-lstm.wasm.js', 'node_modules/tesseract.js-core/tesseract-core-relaxedsimd-lstm.wasm.js'],
    ['link3-ocr/ind.traineddata.gz', 'node_modules/@tesseract.js-data/ind/4.0.0_best_int/ind.traineddata.gz'],
  ];
  const fonts=path.resolve(__dirname,'node_modules/pdfjs-compat/standard_fonts');
  return {
    name:'zain-link3-local-assets',
    apply:'build',
    generateBundle(){
      for(const [fileName, source] of directories)this.emitFile({type:'asset',fileName,source:fs.readFileSync(path.resolve(__dirname,source))});
      for(const name of fs.readdirSync(fonts))this.emitFile({type:'asset',fileName:'link3-pdf-fonts/'+name,source:fs.readFileSync(path.join(fonts,name))});
    }
  };
}

// Publish real HTML entries for supported SPA routes; avoid HTTP 404 on bookmarks.
function directPageEntries(): Plugin {
  let output = '';
  return {
    name: 'zain-direct-page-entries',
    apply: 'build',
    configResolved(config) {
      output = path.resolve(config.root, config.build.outDir);
    },
    closeBundle() {
      const source = path.join(output, 'index.html');
      // These match App.tsx routes. Do not copy over real static tools or APK pages.
      const routes = ['pembuatancover','notajilid','notahardcover','sewatoga','sewa-toga',
        'sewatoga-admin','cover-yasin','gabung-file','gabung','artikel-gemini','artikel6',
        'journal-converter','artikel7','artikel-jurnal','pisah-skripsi','split-pdf',
        'pemisah-skripsi','edit-hard-cover','cover','auth-bridge'];
      for (const route of routes) {
        const directory = path.join(output, route);
        fs.mkdirSync(directory, { recursive: true });
        fs.copyFileSync(source, path.join(directory, 'index.html'));
      }
    },
  };
}

export default defineConfig(() => {
  return {
    plugins: [react(), tailwindcss(), menu10PdfFonts(), link3LocalAssets(), directPageEntries()],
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

