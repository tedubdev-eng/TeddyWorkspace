import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const excalidrawFontsSrc = path.resolve(
  __dirname,
  '../../node_modules/@excalidraw/excalidraw/dist/prod/fonts'
);

const MIME_BY_EXT: Record<string, string> = {
  '.woff2': 'font/woff2',
  '.woff': 'font/woff',
  '.ttf': 'font/ttf',
  '.otf': 'font/otf',
};

function excalidrawFontsPlugin(): Plugin {
  return {
    name: 'teddy-excalidraw-fonts',
    configureServer(server) {
      server.middlewares.use('/fonts', (req, res, next) => {
        const cleanUrl = (req.url ?? '').split('?')[0];
        const target = path.resolve(excalidrawFontsSrc, `.${cleanUrl}`);
        if (!target.startsWith(excalidrawFontsSrc) || !fs.existsSync(target) || fs.statSync(target).isDirectory()) {
          next();
          return;
        }
        const ext = path.extname(target).toLowerCase();
        res.setHeader('Content-Type', MIME_BY_EXT[ext] ?? 'application/octet-stream');
        fs.createReadStream(target).pipe(res);
      });
    },
    closeBundle() {
      const dest = path.resolve(__dirname, 'dist/fonts');
      if (fs.existsSync(excalidrawFontsSrc)) {
        fs.cpSync(excalidrawFontsSrc, dest, { recursive: true, force: true });
      }
    },
  };
}

export default defineConfig({
  plugins: [react(), excalidrawFontsPlugin()],
  resolve: {
    dedupe: ['react', 'react-dom'],
  },
  optimizeDeps: {
    include: ['@excalidraw/excalidraw', 'jspdf', 'svg2pdf.js'],
  },
  server: {
    port: 5173,
    proxy: {
      '/api': {
        target: 'http://localhost:4000',
        changeOrigin: true,
      },
      '/ws': {
        target: 'ws://localhost:4000',
        ws: true,
      },
    },
  },
  build: {
    target: 'es2022',
    sourcemap: false,
  },
});
