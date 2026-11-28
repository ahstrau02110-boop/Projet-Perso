/*
  Récompenses proposées entre les vagues (3 au hasard, pondérées par rareté).
  type : soin | amelioration (les armes, sorts et reliques arrivent en phase 7).
  apply(player) modifie les stats du joueur (player.stats, player.vitals).
*/
export const RARITY = {
  commun: { weight: 60, color: '#cfe3ff', label: 'Commun' },
  rare: { weight: 28, color: '#9ee6a8', label: 'Rare' },
  epique: { weight: 12, color: '#d3b5ff', label: 'Épique' },
  legendaire: { weight: 4, color: '#ffd25e', label: 'Légendaire' },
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

import { WEAPONS } from './weapons.js';
import { SPELLS, MAX_SPELL_SLOTS } from './spells.js';
import { RELICS, MAX_RELIC_LEVEL } from './relics.js';
import { STYLES } from './styles.js';

export const TYPE_LABEL = { soin: 'Soin', amelioration: 'Amélioration', arme: 'Arme', sort: 'Sort', relique: 'Relique', fusion: 'Fusion', style: 'Style', repos: 'Repos', marchand: 'Marchand', entrainement: 'Entraînement', evenement: 'Événement' };

/*
  Construit la liste des récompenses possibles selon l'inventaire du joueur :
  soins / améliorations, armes non possédées, sorts nouveaux (si emplacement libre)
  ou montée de niveau d'un sort possédé, reliques non possédées.
*/
export function rewardPool(player) {
  const pool = REWARDS.map((r) => ({ ...r, key: r.id }));
  // Méta-progression : un objet verrouillé (dojo) n'apparaît pas
  const ok = (key) => !player.game?.unlocked || player.game.unlocked.has(key);
  for (const w of Object.values(WEAPONS)) {
    const lvl = player.weaponLevels[w.id] || 0;
    if (lvl >= 3 || (!lvl && !ok(`weapon:${w.id}`))) continue;
    // Arme possédée : fusion (+1 niveau, +20 % de dégâts)
    if (lvl) pool.push({ key: `w_${w.id}`, type: 'fusion', name: `${w.name} niv. ${lvl + 1}`, icon: w.icon, rarity: lvl === 2 ? 'epique' : 'rare', desc: `Fusion : +20 % de dégâts avec cette arme (niv. ${lvl + 1}).`, apply: (p) => p.addWeapon(w.id) });
    else pool.push({ key: `w_${w.id}`, type: 'arme', name: w.name, icon: w.icon, rarity: w.rarity, desc: w.desc, apply: (p) => p.addWeapon(w.id) });
  }
  for (const st of Object.values(STYLES)) {
    if (player.styles.includes(st.id) || !ok(`style:${st.id}`)) continue;
    pool.push({ key: `st_${st.id}`, type: 'style', name: st.name, icon: st.icon, rarity: st.rarity, desc: st.desc + ' (V pour changer de style)', apply: (p) => p.addStyle(st.id) });
  }
  for (const sp of Object.values(SPELLS)) {
    const owned = player.spells.find((x) => x.id === sp.id);
    if (owned && owned.level >= sp.levels.length) continue;
    if (!owned && (player.spells.length >= MAX_SPELL_SLOTS || !ok(`spell:${sp.id}`))) continue;
    const lvl = owned ? owned.level + 1 : 1;
    const L = sp.levels[lvl - 1], P = owned ? sp.levels[lvl - 2] : null;
    const up = P ? ` Niv. ${lvl} : ${Math.round(L.damage)} dégâts, recharge ${L.cooldown}s.` : '';
    pool.push({
      key: `s_${sp.id}`, type: 'sort', name: owned ? `${sp.name} +` : sp.name, icon: sp.icon,
      rarity: owned ? (lvl === 3 ? 'epique' : 'rare') : sp.rarity, desc: (owned ? 'Amélioration.' : sp.desc) + up, level: lvl,
      apply: (p) => p.addSpell(sp.id),
    });
  }
  for (const r of Object.values(RELICS)) {
    const lvl = player.relicLevels[r.id] || 0;
    if (lvl >= MAX_RELIC_LEVEL || (!lvl && !ok(`relic:${r.id}`))) continue;
    if (lvl) {
      pool.push({ key: `r_${r.id}`, type: 'fusion', name: `${r.name} niv. ${lvl + 1}`, icon: r.icon, rarity: r.rarity, desc: `Fusion : ${r.desc}`, apply: (p) => p.addRelic(r.id) });
      continue;
    }
    pool.push({ key: `r_${r.id}`, type: 'relique', name: r.name, icon: r.icon, rarity: r.rarity, desc: r.desc, apply: (p) => p.addRelic(r.id) });
  }
  return pool;
}

// Poids par type : on favorise un peu le contenu « build » (armes, sorts, reliques)
const TYPE_WEIGHT = { soin: 0.7, amelioration: 0.8, arme: 1.0, sort: 1.3, relique: 1.4, fusion: 0.9, style: 0.8 };

// Tirage de n récompenses distinctes, pondéré par rareté et type
export function rollRewards(rand, player, n = 3) {
  const pool = rewardPool(player);
  const weight = (r) => RARITY[r.rarity].weight * (TYPE_WEIGHT[r.type] || 1) * (r.type === 'soin' && player.vitals.hp < player.vitals.maxHp * 0.5 ? 3 : 1);
  const out = [];
  while (out.length < n && pool.length) {
    const total = pool.reduce((s, r) => s + weight(r), 0);
    let x = rand() * total;
    let i = 0;
    for (; i < pool.length - 1; i++) { x -= weight(pool[i]); if (x <= 0) break; }
    out.push(pool.splice(i, 1)[0]);
  }
  return out;
}
