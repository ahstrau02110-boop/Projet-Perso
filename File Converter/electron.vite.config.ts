// Configuration electron-vite : main + preload (Node/Electron) et renderer (Vite).
import { defineConfig } from 'electron-vite';

export default defineConfig({
  main: {
    build: { outDir: 'out/main', sourcemap: false },
  },
  preload: {
    build: { outDir: 'out/preload', sourcemap: false },
  },
  renderer: {
    // Chemins relatifs : l'interface est chargée depuis un fichier local (file://).
    base: './',
    build: { outDir: 'out/renderer', sourcemap: false, emptyOutDir: true },
  },
});
