/*
  Récompenses proposées entre les vagues (3 au hasard, pondérées par rareté).
  type : soin | amelioration (les armes, sorts et reliques arrivent en phase 7).
  apply(player) modifie les stats du joueur (player.stats, player.vitals).
*/
export const RARITY = {
  commun: { weight: 60, color: '#cfe3ff', label: 'Commun' },
  rare: { weight: 28, color: '#9ee6a8', label: 'Rare' },
  epique: { weight: 10, color: '#d3b5ff', label: 'Épique' },
  legendaire: { weight: 2, color: '#ffd25e', label: 'Légendaire' },
};

export const REWARDS = [
  { id: 'onigiri', name: 'Onigiri doux', type: 'soin', rarity: 'commun', icon: '🍙',
    desc: 'Rend 40 % de la vie.', apply: (p) => p.vitals.heal(p.vitals.maxHp * 0.4) },
  { id: 'bento', name: 'Grand bento', type: 'soin', rarity: 'rare', icon: '🍱',
    desc: 'Rend toute la vie.', apply: (p) => p.vitals.heal(p.vitals.maxHp) },
  { id: 'poing', name: "Poing d'acier", type: 'amelioration', rarity: 'commun', icon: '👊',
    desc: '+15 % de dégâts au corps à corps.', apply: (p) => { p.stats.meleeMult += 0.15; } },
  { id: 'coeur', name: 'Cœur vaillant', type: 'amelioration', rarity: 'commun', icon: '💗',
    desc: '+20 vie max (et soigne 20).', apply: (p) => { p.vitals.maxHp += 20; p.vitals.heal(20); } },
  { id: 'souffle', name: 'Souffle long', type: 'amelioration', rarity: 'commun', icon: '🌬️',
    desc: '+20 endurance max.', apply: (p) => { p.vitals.maxStamina += 20; p.vitals.stamina += 20; } },
  { id: 'pas', name: 'Pas léger', type: 'amelioration', rarity: 'rare', icon: '🪶',
    desc: '+10 % de vitesse de déplacement.', apply: (p) => { p.stats.speedMult += 0.1; } },
  { id: 'esprit', name: 'Esprit vif', type: 'amelioration', rarity: 'rare', icon: '✨',
    desc: "Onde de ki : +25 % dégâts, −15 % d'endurance.", apply: (p) => { p.stats.kiMult += 0.25; p.stats.kiCostMult *= 0.85; } },
  { id: 'jade', name: 'Garde de jade', type: 'amelioration', rarity: 'rare', icon: '🛡️',
    desc: 'Fenêtre de contre parfait +0,06 s.', apply: (p) => { p.stats.parryBonus += 0.06; } },
  { id: 'recup', name: 'Récupération', type: 'amelioration', rarity: 'commun', icon: '🍃',
    desc: "+30 % de régénération d'endurance.", apply: (p) => { p.stats.regenMult += 0.3; } },
  { id: 'finale', name: 'Final éclatant', type: 'amelioration', rarity: 'epique', icon: '💥',
    desc: '+40 % de dégâts sur les finishers et ripostes.', apply: (p) => { p.stats.finisherMult += 0.4; } },
  { id: 'phenix', name: 'Plume de phénix', type: 'amelioration', rarity: 'legendaire', icon: '🔥',
    desc: 'Une fois par run : revient à 50 % de vie au lieu du K.O.', apply: (p) => { p.stats.revives += 1; } },
];

// Tirage de n récompenses distinctes, pondéré par rareté
export function rollRewards(rand, n = 3) {
  const pool = [...REWARDS];
  const out = [];
  while (out.length < n && pool.length) {
    const total = pool.reduce((s, r) => s + RARITY[r.rarity].weight, 0);
    let x = rand() * total;
    let i = 0;
    for (; i < pool.length - 1; i++) { x -= RARITY[pool[i].rarity].weight; if (x <= 0) break; }
    out.push(pool.splice(i, 1)[0]);
  }
  return out;
}
