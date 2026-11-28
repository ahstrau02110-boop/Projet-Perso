/*
  Bestiaire. Un mob = un archétype (comportement + stats) + une variante visuelle par biome.
  Ajouter un mob : une entrée dans BESTIARY[biome] avec un archétype existant.

  Archétypes :
    brawler  approche, armé visible, coup de poing en fente          (contrable)
    charger  armé long + couloir au sol, charge en ligne droite      (contrable / esquivable)
    shooter  garde ses distances, tire un projectile                  (renvoyable au contre)
    jumper   bondit sur la position du joueur, onde de choc à l'atterrissage (cercle au sol)
    swarm    petit, rapide, fragile, arrive en groupe
    boss     mini-boss : enchaîne coups, onde de choc et charge ; super-armure
*/
export const ARCHETYPES = {
  brawler: { hp: 50, speed: 3.2, range: 1.7, windup: 0.6, recover: 0.6, damage: 12, hitRadius: 0.9, lunge: 5, poise: 18, cost: 2, xp: 10 },
  charger: { hp: 60, speed: 2.6, range: 11, windup: 0.85, recover: 0.9, damage: 16, chargeSpeed: 13, chargeTime: 0.75, poise: 26, cost: 3, xp: 14 },
  shooter: { hp: 34, speed: 2.8, range: 14, keep: 9, windup: 0.6, recover: 1.4, damage: 10, projSpeed: 11, poise: 12, cost: 2, xp: 10 },
  jumper: { hp: 44, speed: 3.0, range: 9, windup: 0.55, recover: 0.8, damage: 15, airTime: 0.7, aoe: 2.3, poise: 18, cost: 3, xp: 12 },
  swarm: { hp: 14, speed: 5.2, range: 1.2, windup: 0.32, recover: 0.5, damage: 5, hitRadius: 0.6, lunge: 4, poise: 4, cost: 1, xp: 4, group: 3, scale: 0.82 },
  boss: {
    hp: 420, speed: 2.7, range: 2.4, windup: 0.7, recover: 0.7, damage: 15, hitRadius: 1.4, lunge: 6,
    chargeSpeed: 14, chargeTime: 0.8, aoe: 4, poise: 90, superArmor: true, cost: 12, xp: 80, scale: 1.35,
    pattern: ['punch', 'punch', 'slam', 'charge', 'punch', 'slam'],
  },
};

/*
  Combattants humains par biome : même squelette, recolorés (combinaison M_Main + articulations
  M_Joints), avec accessoires (src/entities/Accessories.js). asset : 'mannequin' ou 'mannequin_f'.
  Chaque biome = un clan aux couleurs du terrain.
*/
const H = (name, archetype, asset, main, joints, acc, extra = {}) => ({
  name, archetype, model: 'gltf', asset, colors: { M_Main: main, M_Joints: joints },
  accessories: acc, acc: { a: extra.a || joints, b: extra.b }, outfit: main, ...extra,
});

export const BESTIARY = {
  // Clan des Coquelicots (prairie)
  0: [
    H('Poing-Coquelicot', 'brawler', 'mannequin', '#e86a6a', '#3b3350', ['headband', 'wraps', 'belt'], { a: '#ff9fbf', b: '#fffaf3' }),
    H('Taureau des Prés', 'charger', 'mannequin', '#8c5a4a', '#2e2a3a', ['horns', 'shoulders'], { b: '#e9c48f' }),
    H('Semeuse de Pollen', 'shooter', 'mannequin_f', '#f0c75e', '#3b3350', ['strawHat', 'flower', 'scarf'], { a: '#9ee6a8', b: '#ffc4da', projColor: '#ffe27a' }),
    H('Sauterelle', 'jumper', 'mannequin_f', '#7fbf6a', '#2e3a2a', ['headband', 'belt'], { a: '#c4ecb2', b: '#2e3a2a' }),
    H('Mauvaise-Graine', 'swarm', 'mannequin', '#b0d36f', '#3b3350', ['hood']),
  ],
  // Clan de la Mousse (forêt)
  1: [
    H('Bûcheron', 'brawler', 'mannequin', '#5f8f6a', '#3a2a22', ['beanie', 'wraps', 'belt'], { a: '#c0392b', b: '#e9c48f' }),
    H('Sanglier de Mousse', 'charger', 'mannequin', '#6b5a48', '#2a2a22', ['mask', 'shoulders'], { b: '#97dcb0' }),
    H('Lanceuse de Glands', 'shooter', 'mannequin_f', '#a07850', '#2e2a3a', ['hood', 'quiver'], { a: '#5f8f6a', b: '#c9a27e', projColor: '#c9a27e' }),
    H('Écureuil Volant', 'jumper', 'mannequin_f', '#c9834a', '#3b3350', ['headband', 'cape'], { a: '#fff1e2', b: '#e9a46a' }),
    H('Brindille', 'swarm', 'mannequin', '#97dcb0', '#3a2a22', ['mask']),
  ],
  // Clan des Dunes (désert)
  2: [
    H('Scorpion', 'brawler', 'mannequin', '#d8823a', '#3b2a22', ['mask', 'wraps', 'belt'], { b: '#3b2a22' }),
    H('Dromadaire', 'charger', 'mannequin', '#c9a27e', '#4a3a2a', ['hood', 'shoulders'], { a: '#efd6ab', b: '#8c5a4a' }),
    H('Mirage', 'shooter', 'mannequin_f', '#7fc4c9', '#2e2a3a', ['mask', 'scarf', 'flower'], { b: '#ffd25e', projColor: '#9fe8ff' }),
    H('Gerboise', 'jumper', 'mannequin_f', '#efd6ab', '#6b4a3a', ['headband', 'belt'], { a: '#ff8f6a', b: '#6b4a3a' }),
    H('Grain-de-Sable', 'swarm', 'mannequin', '#f7e6bf', '#6b4a3a', ['hood'], { a: '#e9c48f' }),
  ],
  // Clan du Givre (neige)
  3: [
    H('Poing de Glace', 'brawler', 'mannequin', '#6f8fc9', '#2e2a3a', ['beanie', 'wraps'], { a: '#cfe3ff', b: '#ffffff' }),
    H('Morse', 'charger', 'mannequin', '#8a7f9a', '#2e2a3a', ['scarf', 'shoulders'], { b: '#cfe3ff' }),
    H('Flocon', 'shooter', 'mannequin_f', '#cfe3ff', '#3b3350', ['hood', 'scarf'], { a: '#ffffff', b: '#9fb8ff', projColor: '#cfe9ff' }),
    H('Lièvre des Neiges', 'jumper', 'mannequin_f', '#f5f9ff', '#5a6a8a', ['beanie', 'belt'], { a: '#ff9fbf', b: '#5a6a8a' }),
    H('Givrelet', 'swarm', 'mannequin', '#b0d4ff', '#2e2a3a', ['mask'], { b: '#ffffff' }),
  ],
};

export const MINIBOSS = {
  0: H('Grand-Maître Coquelicot', 'boss', 'mannequin', '#c0392b', '#2e2a3a', ['crown', 'headband', 'shoulders', 'belt', 'cape'], { a: '#ffd25e', b: '#ff9fbf' }),
  1: H('Vieux Chêne', 'boss', 'mannequin', '#4a6a4a', '#3a2a22', ['crown', 'mask', 'shoulders', 'cape'], { a: '#ffd25e', b: '#8c5a4a' }),
  2: H('Pharaon des Sables', 'boss', 'mannequin', '#e9b44a', '#2e2a3a', ['crown', 'mask', 'shoulders', 'belt', 'cape'], { a: '#ffd25e', b: '#3b6fa8' }),
  3: H('Yéti Blanc', 'boss', 'mannequin', '#f5f9ff', '#5a6a8a', ['horns', 'scarf', 'shoulders', 'cape'], { a: '#cfe3ff', b: '#9fb8ff' }),
};
