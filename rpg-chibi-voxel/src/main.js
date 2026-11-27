import { Game } from './core/Game.js';

const game = new Game(document.getElementById('app'));
game.start();
// Accès console pour le débogage
window.__game = game;
