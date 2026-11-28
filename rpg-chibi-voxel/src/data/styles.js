/*
  Styles de combat : changent la façon de jouer, interchangeables en cours de run (touche V).
  mods : deltas ajoutés aux stats du joueur tant que le style est actif.
*/
export const STYLES = {
  ruisseau: {
    name: 'Style du Ruisseau', icon: '🌊', rarity: 'commun', color: '#9fd8ff',
    desc: 'Équilibré : aucun bonus, aucun malus.',
    mods: {},
  },
  grue: {
    name: 'Style de la Grue', icon: '🦢', rarity: 'rare', color: '#e4f2ff',
    desc: 'Rapide, tourné vers les contres : fenêtre de contre +0,08 s, ripostes +50 %, vitesse d’attaque +12 %, dégâts −10 %.',
    mods: { parryBonus: 0.08, counterMult: 0.5, attackSpeed: 0.12, meleeMult: -0.1 },
  },
  ours: {
    name: 'Style de l’Ours', icon: '🐻', rarity: 'rare', color: '#ff8f6a',
    desc: 'Lourd : dégâts +35 %, vos attaques ne sont pas interrompues par les coups (super-armure), vitesse d’attaque −15 %, endurance des coups +20 %.',
    mods: { meleeMult: 0.35, attackSpeed: -0.15, superArmor: 1, costMult: 0.2 },
  },
  faucon: {
    name: 'Style du Faucon', icon: '🦅', rarity: 'rare', color: '#ffe27a',
    desc: 'À distance : ki gagné +50 %, sorts −25 % de ki, onde de ki triple et deux fois plus fréquente, mêlée −15 %.',
    mods: { kiGain: 0.5, spellCostMult: -0.25, kiTriple: 1, kiCdMult: -0.5, meleeMult: -0.15 },
  },
};
for (const [id, s] of Object.entries(STYLES)) s.id = id;
