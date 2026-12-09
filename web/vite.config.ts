import { defineConfig } from 'vite';

// Chemins relatifs : le site peut être servi depuis un sous-dossier (GitHub Pages : /Projet-Perso/).
export default defineConfig({
  base: './',
  build: { outDir: 'dist', emptyOutDir: true },
});
