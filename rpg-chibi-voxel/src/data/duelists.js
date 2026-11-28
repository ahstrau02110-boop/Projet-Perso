/*
  Duellistes de l'ascension. Chaque adversaire a son style, ses enchaînements et sa personnalité.
    hp, posture, speed            vie, jauge de posture, vitesse
    range                         distance de garde préférée (il tourne autour à cette distance)
    aggression (0..1)             fréquence des attaques ; blockChance / parryChance : défense
    moves : { anims: [...] (enchaînement), windup (s), damage, range, lunge, weight,
              type: 'normal' | 'feint' (fausse attaque puis vraie) | 'unblockable' (rouge, à esquiver),
              projectile?: { speed, color } (onde de ki) }
    phases (champion) : [{ at: ratio de vie, moves, callout, tint }]
  Visuel : asset (mannequin / mannequin_f), colors, accessories (src/entities/Accessories.js), weapon.
*/
const P = (anims, o) => ({ anims, windup: 0.55, damage: 12, range: 1.8, lunge: 5, weight: 3, type: 'normal', ...o });

export const DUELISTS = {
  // --- Étages 1-2 ---
  jun: {
    style: 'Boxe des ruelles', name: 'Jun', title: 'Jun le Bagarreur', tier: 1, asset: 'mannequin', colors: { M_Main: '#d8823a', M_Joints: '#2e2a3a' },
    accessories: ['headband', 'wraps'], acc: { a: '#ffffff', b: '#ffffff' }, weapon: null,
    hp: 120, posture: 90, speed: 3.6, range: 2.4, aggression: 0.65, blockChance: 0.25, parryChance: 0.05,
    moves: [P(['mobJab', 'mobCross'], { damage: 9 }), P(['mobJab', 'mobJab', 'mobHook'], { damage: 8, weight: 2 }), P(['mobHook'], { damage: 16, windup: 0.75, weight: 1 })],
  },
  mei: {
    style: 'Jambes de tonnerre', name: 'Mei', title: 'Mei Coup-de-Pied', tier: 1, asset: 'mannequin_f', colors: { M_Main: '#7fbf6a', M_Joints: '#2e3a2a' },
    accessories: ['headband', 'belt'], acc: { a: '#ff9fbf', b: '#2e3a2a' }, weapon: null,
    hp: 110, posture: 85, speed: 4.0, range: 2.8, aggression: 0.6, blockChance: 0.2, parryChance: 0.08,
    moves: [P(['mobKickF'], { damage: 12, range: 2.2 }), P(['mobKickF', 'mobKickR'], { damage: 11, range: 2.2 }), P(['mobKickAxe'], { damage: 18, windup: 0.8, range: 2.1, type: 'unblockable', weight: 1 })],
  },
  // --- Étage 3 ---
  bao: {
    style: 'Bâton du pèlerin', name: 'Bao', title: 'Bao du Bâton', tier: 2, asset: 'mannequin', colors: { M_Main: '#a07850', M_Joints: '#2e2a3a' },
    accessories: ['strawHat', 'belt'], acc: { b: '#f3d9a0' }, weapon: 'staff',
    hp: 150, posture: 110, speed: 3.3, range: 3.0, aggression: 0.55, blockChance: 0.35, parryChance: 0.08,
    moves: [P(['mobStaff', 'mobSwordA'], { damage: 12, range: 2.8 }), P(['mobStaff', 'mobStaff', 'mobSwordHeavy'], { damage: 11, range: 2.8, weight: 2 }), P(['mobSwordHeavy'], { damage: 20, range: 2.9, windup: 0.85, type: 'unblockable', weight: 1 })],
  },
  lin: {
    style: 'Lames jumelles', name: 'Lin', title: 'Lin Double-Lame', tier: 2, asset: 'mannequin_f', colors: { M_Main: '#6f8fc9', M_Joints: '#2e2a3a' },
    accessories: ['mask', 'scarf'], acc: { b: '#cfe3ff' }, weapon: 'blades',
    hp: 130, posture: 90, speed: 4.4, range: 2.4, aggression: 0.75, blockChance: 0.2, parryChance: 0.1,
    moves: [P(['mobSwordA', 'mobSwordB', 'mobSwordA'], { damage: 8, windup: 0.45 }), P(['mobSwordB'], { damage: 10, windup: 0.4, type: 'feint' }), P(['mobSpin'], { damage: 16, windup: 0.8, range: 2.2, weight: 1 })],
  },
  // --- Mini-boss (étage 4) ---
  toru: {
    style: 'Gantelets de fer', name: 'Toru', title: 'Gardien Toru', tier: 'mini', boss: true, scale: 1.2, asset: 'mannequin', colors: { M_Main: '#5a5a6a', M_Joints: '#2a2a2a' },
    accessories: ['horns', 'shoulders', 'belt'], acc: { b: '#c0392b' }, weapon: 'gloves',
    hp: 320, posture: 180, speed: 2.9, range: 2.6, aggression: 0.55, blockChance: 0.4, parryChance: 0.05,
    moves: [P(['mobHook', 'mobCross'], { damage: 16, lunge: 6 }), P(['mobPalm'], { damage: 22, windup: 0.9, type: 'unblockable', weight: 2 }), P(['mobJab', 'mobJab', 'mobHook'], { damage: 12, weight: 2 })],
  },
  // --- Étages 5-6 ---
  sora: {
    style: 'Lance du vent', name: 'Sora', title: 'Sora Lance-du-Vent', tier: 3, asset: 'mannequin', colors: { M_Main: '#7fc4c9', M_Joints: '#2e2a3a' },
    accessories: ['scarf', 'shoulders'], acc: { b: '#ffe27a' }, weapon: 'spear',
    hp: 170, posture: 110, speed: 3.8, range: 3.4, aggression: 0.6, blockChance: 0.3, parryChance: 0.1,
    moves: [P(['mobSpear', 'mobSpear'], { damage: 13, range: 3.3 }), P(['mobDashStrike'], { damage: 18, range: 4.5, lunge: 11, windup: 0.75, type: 'unblockable', weight: 1 }), P(['mobSpear'], { damage: 12, range: 3.3, type: 'feint', weight: 2 })],
  },
  kaede: {
    style: 'École de la grue', name: 'Kaede', title: 'Kaede Pas-de-Grue', tier: 3, asset: 'mannequin_f', colors: { M_Main: '#f5f9ff', M_Joints: '#c0392b' },
    accessories: ['flower', 'belt'], acc: { b: '#c0392b' }, weapon: null,
    hp: 150, posture: 120, speed: 4.6, range: 2.6, aggression: 0.45, blockChance: 0.3, parryChance: 0.3,
    moves: [P(['mobKickR', 'mobJab'], { damage: 12, range: 2.2 }), P(['mobJab', 'mobKickF', 'mobKickR'], { damage: 10, range: 2.2, weight: 2 }), P(['mobCross'], { damage: 12, type: 'feint', weight: 2 })],
  },
  ishin: {
    style: 'Paume du ki', name: 'Ishin', title: 'Ishin le Moine', tier: 3, asset: 'mannequin', colors: { M_Main: '#e9b44a', M_Joints: '#6b4a3a' },
    accessories: ['beanie', 'wraps'], acc: { a: '#e9b44a', b: '#fff1c9' }, weapon: null,
    hp: 160, posture: 130, speed: 3.4, range: 5.5, aggression: 0.55, blockChance: 0.35, parryChance: 0.12,
    moves: [P(['mobPalm'], { damage: 14, range: 12, windup: 0.6, projectile: { speed: 13, color: '#ffd25e' }, weight: 3 }), P(['mobJab', 'mobPalm'], { damage: 12, range: 2.2, weight: 2 }), P(['mobPalm'], { damage: 22, range: 2.4, windup: 0.95, type: 'unblockable', weight: 1 })],
  },
  // --- Étage 7 ---
  rokuro: {
    style: 'Sabre de l\u2019ombre', name: 'Rokuro', title: 'Rokuro le Sabreur', tier: 4, asset: 'mannequin', colors: { M_Main: '#3b3350', M_Joints: '#c0392b' },
    accessories: ['hood', 'cape'], acc: { a: '#3b3350', b: '#c0392b' }, weapon: 'sword',
    hp: 200, posture: 130, speed: 4.0, range: 2.8, aggression: 0.65, blockChance: 0.35, parryChance: 0.2,
    moves: [P(['mobSwordA', 'mobSwordB', 'mobSwordHeavy'], { damage: 13, range: 2.4 }), P(['mobSwordB'], { damage: 12, type: 'feint', weight: 2 }), P(['mobDashStrike'], { damage: 22, range: 4.5, lunge: 11, windup: 0.7, type: 'unblockable', weight: 1 })],
  },
  // --- Champion (étage 8) : trois phases ---
  hakuun: {
    style: 'Les trois voies', name: 'Hakuun', title: 'Maître Hakuun', tier: 'champion', boss: true, scale: 1.15, asset: 'mannequin', colors: { M_Main: '#f0eadc', M_Joints: '#2e2a3a' },
    accessories: ['crown', 'cape', 'shoulders'], acc: { a: '#ffd25e', b: '#c0392b' }, weapon: null,
    hp: 420, posture: 200, speed: 4.0, range: 2.6, aggression: 0.7, blockChance: 0.35, parryChance: 0.2,
    moves: [P(['mobJab', 'mobCross', 'mobKickR'], { damage: 12 }), P(['mobKickAxe'], { damage: 20, windup: 0.8, type: 'unblockable', weight: 1 }), P(['mobHook'], { damage: 14, type: 'feint', weight: 2 })],
    phases: [
      { at: 0.66, callout: 'MAÎTRE HAKUUN DÉGAINE', weapon: 'sword', tint: '#ffb86b',
        moves: [P(['mobSwordA', 'mobSwordB', 'mobSwordHeavy'], { damage: 14, range: 2.5 }), P(['mobDashStrike'], { damage: 22, range: 4.8, lunge: 12, windup: 0.65, type: 'unblockable', weight: 2 }), P(['mobSwordB'], { damage: 12, type: 'feint', weight: 2 })] },
      { at: 0.33, callout: 'ÉVEIL DU KI', weapon: 'sword', tint: '#9fe8ff',
        moves: [P(['mobPalm'], { damage: 16, range: 12, windup: 0.5, projectile: { speed: 15, color: '#9fe8ff', count: 3 } }), P(['mobSpin'], { damage: 18, windup: 0.6, range: 2.3, type: 'unblockable', weight: 2 }), P(['mobSwordA', 'mobSwordB', 'mobSwordA', 'mobSwordHeavy'], { damage: 12, windup: 0.4, range: 2.5 })] },
    ],
  },
};
for (const [id, d] of Object.entries(DUELISTS)) d.id = id;

// Tirage des 8 étages : 2 de tier 1, 1 de tier 2, mini-boss, 2 de tier 3, 1 de tier 4, champion
export const FLOORS = [1, 1, 2, 'mini', 3, 3, 4, 'champion'];
export function pickRoster(rand) {
  const used = new Set();
  return FLOORS.map((tier) => {
    const pool = Object.values(DUELISTS).filter((d) => d.tier === tier && !used.has(d.id));
    const d = pool[Math.floor(rand() * pool.length)] || Object.values(DUELISTS).find((x) => x.tier === tier);
    used.add(d.id);
    return d;
  });
}
