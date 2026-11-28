import { Game } from './core/Game.js';
import { loadAssets } from './core/Assets.js';
import { Save } from './systems/Save.js';

// Les personnages glTF doivent être chargés avant de créer la partie
const fill = document.querySelector('#loading .fill');
const label = document.querySelector('#loading p');
label.textContent = 'Chargement des personnages…';
Promise.all([loadAssets((p) => { fill.style.width = `${Math.round(p * 40)}%`; }), Save.load()])
  .then(() => {
    label.textContent = "Génération de l'île…";
    const game = new Game(document.getElementById('app'));
    game.start();
    // Accès console pour le débogage
    window.__game = game;
  })
  .catch((e) => {
    label.textContent = 'Erreur de chargement des assets (voir console)';
    console.error(e);
  });
