import { rollRewards, RARITY } from './rewards.js';

/*
  Interludes entre deux duels : le joueur choisit sa voie parmi deux propositions.
  Chaque interlude est une « carte » (comme les récompenses) dont apply(player, asc)
  peut ouvrir un second choix (marchand, événement).
  Monnaie de run : ryō 🪙 (gagnés à chaque duel, dépensés chez le marchand).
*/
export const PRICE = { commun: 30, rare: 50, epique: 80, legendaire: 120 };

export const INTERLUDES = {
  repos: {
    name: 'Feu de camp', icon: '🔥', rarity: 'commun', type: 'repos',
    desc: 'Rend 40 % de la vie.',
    apply: (p) => { p.vitals.heal(p.vitals.maxHp * 0.4); },
  },
  marchand: {
    name: 'Marchand ambulant', icon: '🏮', rarity: 'rare', type: 'marchand',
    desc: 'Achète un objet avec tes ryō 🪙.',
    apply: (p, asc) => {
      const items = rollRewards(asc.rand, p, 3).map((r) => {
        const price = r.type === 'soin' ? 20 : PRICE[r.rarity];
        const ok = asc.ryo >= price;
        return { ...r, name: `${r.name} · ${price} 🪙`, desc: ok ? r.desc : `${r.desc} (pas assez de ryō)`, disabled: !ok,
          apply: (pl) => { if (asc.ryo < price) return; asc.ryo -= price; r.apply(pl); } };
      });
      items.push({ key: 'leave', name: 'Repartir', icon: '🚶', rarity: 'commun', type: 'marchand', desc: 'Garder ses ryō.', apply: () => {} });
      asc.subChoice(items);
    },
  },
  entrainement: {
    name: 'Entraînement', icon: '🥋', rarity: 'rare', type: 'entrainement',
    desc: 'Fusion gratuite : ton arme en main gagne un niveau (+20 % de dégâts).',
    apply: (p) => { p.addWeapon(p.weapon.id); },
  },
  evenement: {
    name: 'Rencontre', icon: '❓', rarity: 'epique', type: 'evenement',
    desc: 'Un événement imprévu sur le chemin…',
    apply: (p, asc) => asc.subChoice(EVENTS[Math.floor(asc.rand() * EVENTS.length)](p, asc)),
  },
};

// Événements : chaque fonction renvoie 2 ou 3 choix
const EVENTS = [
  (p, asc) => [
    { name: 'Écouter le vieil ermite', icon: '🧙', rarity: 'rare', type: 'evenement', desc: 'Il t’enseigne : +12 % de vitesse d’attaque.', apply: (pl) => { pl.stats.attackSpeed += 0.12; } },
    { name: 'Lui voler sa bourse', icon: '💰', rarity: 'commun', type: 'evenement', desc: '+60 🪙, mais −15 vie max.', apply: (pl) => { asc.ryo += 60; pl.vitals.maxHp -= 15; pl.vitals.hp = Math.min(pl.vitals.hp, pl.vitals.maxHp); } },
  ],
  (p, asc) => [
    { name: 'Source chaude', icon: '♨️', rarity: 'rare', type: 'evenement', desc: 'Vie entièrement rendue.', apply: (pl) => pl.vitals.heal(pl.vitals.maxHp) },
    { name: 'Méditer sous la cascade', icon: '🌊', rarity: 'rare', type: 'evenement', desc: '+25 posture max (tu tiens mieux la garde).', apply: (pl) => { pl.posture.max += 25; } },
  ],
  (p, asc) => [
    { name: 'Parier 30 🪙', icon: '🎲', rarity: 'epique', type: 'evenement', desc: 'Une chance sur deux de gagner 90 🪙.', disabled: asc.ryo < 30, apply: () => { if (asc.ryo < 30) return; asc.ryo -= 30; if (asc.rand() < 0.5) { asc.ryo += 90; asc.game.hud.callout('GAGNÉ ! +90 🪙', '#ffd25e'); } else asc.game.hud.callout('PERDU…', '#ff8fb1'); } },
    { name: 'Passer son chemin', icon: '🚶', rarity: 'commun', type: 'evenement', desc: 'Rien ne se passe.', apply: () => {} },
  ],
  (p, asc) => [
    { name: 'Sanctuaire oublié', icon: '⛩️', rarity: 'epique', type: 'evenement', desc: 'Une relique au hasard, mais tu perds 20 % de ta vie.', apply: (pl) => { const r = rollRewards(asc.rand, pl, 6).find((x) => x.type === 'relique'); if (r) { r.apply(pl); asc.game.hud.callout(r.name, '#d3b5ff'); } pl.vitals.damage(pl.vitals.maxHp * 0.2); if (pl.vitals.hp < 1) pl.vitals.hp = 1; } },
    { name: 'Prier et repartir', icon: '🙏', rarity: 'commun', type: 'evenement', desc: '+20 vie.', apply: (pl) => pl.vitals.heal(20) },
  ],
];

export function rollInterludes(rand) {
  const keys = Object.keys(INTERLUDES);
  const a = keys[Math.floor(rand() * keys.length)];
  let b = a;
  while (b === a) b = keys[Math.floor(rand() * keys.length)];
  return [a, b].map((k) => ({ ...INTERLUDES[k], key: k }));
}
export { RARITY };
