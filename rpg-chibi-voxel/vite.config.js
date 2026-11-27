import { defineConfig } from 'vite';

// base relative : le build statique fonctionne depuis n'importe quel dossier
export default defineConfig({
  base: './',
  worker: { format: 'es' },
  build: { target: 'es2020', chunkSizeWarningLimit: 1000 },
});
