/*
  Sorts (touches 1, 2, 3). Coût en ki (jauge bleue, remplie en frappant).
  levels[i] = paramètres du niveau i+1 (cadence = cooldown, taille, effets secondaires).
  Ramasser un sort déjà possédé le fait monter de niveau (max 3).
*/
export const SPELLS = {
  boule: {
    name: 'Boule de feu', icon: '🔥', rarity: 'commun', color: '#ff8f4a',
    desc: 'Explose à l’impact et enflamme les ennemis.',
    anim: 'cast',
    levels: [
      { cost: 25, cooldown: 3.0, damage: 18, radius: 2.2, burn: 0 },
      { cost: 25, cooldown: 2.5, damage: 24, radius: 2.8, burn: 3 },
      { cost: 25, cooldown: 2.0, damage: 30, radius: 3.4, burn: 5 },
    ],
  },
  onde: {
    name: "Onde d'énergie", icon: '🌀', rarity: 'rare', color: '#9fe8ff',
    desc: 'Une vague qui traverse les ennemis et les repousse.',
    anim: 'castWide',
    levels: [
      { cost: 30, cooldown: 5.0, damage: 14, width: 3, range: 12, knock: 8 },
      { cost: 30, cooldown: 4.2, damage: 18, width: 4, range: 14, knock: 10 },
      { cost: 30, cooldown: 3.5, damage: 24, width: 5, range: 16, knock: 12 },
    ],
  },
  eclair: {
    name: 'Éclair', icon: '⚡', rarity: 'rare', color: '#fff27a',
    desc: "Frappe instantanément l'ennemi visé et rebondit sur ses voisins.",
    anim: 'cast',
    levels: [
      { cost: 25, cooldown: 4.0, damage: 22, chains: 1, range: 13, stun: 0.4 },
      { cost: 25, cooldown: 3.5, damage: 26, chains: 2, range: 14, stun: 0.5 },
      { cost: 25, cooldown: 3.0, damage: 30, chains: 4, range: 15, stun: 0.6 },
    ],
  },
  glace: {
    name: 'Vague de glace', icon: '❄️', rarity: 'epique', color: '#cfe9ff',
    desc: 'Pics de glace en éventail : ralentit, puis gèle au niveau 3.',
    anim: 'castWide',
    levels: [
      { cost: 35, cooldown: 6.0, damage: 12, range: 6, slow: 0.5, slowTime: 3, freeze: 0 },
      { cost: 35, cooldown: 5.0, damage: 16, range: 7, slow: 0.4, slowTime: 3.5, freeze: 0 },
      { cost: 35, cooldown: 4.0, damage: 20, range: 8, slow: 0.4, slowTime: 4, freeze: 1.5 },
    ],
  },
};
for (const [id, s] of Object.entries(SPELLS)) s.id = id;

export const KI = { max: 100, perHit: 6, perParry: 20, perFinisher: 10 };
export const MAX_SPELL_SLOTS = 3;
