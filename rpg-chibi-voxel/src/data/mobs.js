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
  brawler: { hp: 50, speed: 3.2, range: 1.5, windup: 0.6, recover: 0.6, damage: 12, hitRadius: 0.9, lunge: 5, poise: 18, cost: 2, xp: 10 },
  charger: { hp: 60, speed: 2.6, range: 11, windup: 0.85, recover: 0.9, damage: 16, chargeSpeed: 13, chargeTime: 0.75, poise: 26, cost: 3, xp: 14 },
  shooter: { hp: 34, speed: 2.8, range: 14, keep: 9, windup: 0.6, recover: 1.4, damage: 10, projSpeed: 11, poise: 12, cost: 2, xp: 10 },
  jumper: { hp: 44, speed: 3.0, range: 9, windup: 0.55, recover: 0.8, damage: 15, airTime: 0.7, aoe: 2.3, poise: 18, cost: 3, xp: 12 },
  swarm: { hp: 14, speed: 5.2, range: 1.0, windup: 0.32, recover: 0.5, damage: 5, hitRadius: 0.6, lunge: 4, poise: 4, cost: 1, xp: 4, group: 3, scale: 0.62 },
  boss: {
    hp: 420, speed: 2.7, range: 2.4, windup: 0.7, recover: 0.7, damage: 18, hitRadius: 1.4, lunge: 6,
    chargeSpeed: 14, chargeTime: 0.8, aoe: 4, poise: 90, superArmor: true, cost: 12, xp: 80, scale: 1.8,
    pattern: ['punch', 'punch', 'slam', 'charge', 'punch', 'slam'],
  },
};

// Variantes visuelles par biome (0 prairie, 1 forêt, 2 désert, 3 neige)
export const BESTIARY = {
  0: [
    { name: 'Pomponchat', archetype: 'brawler', skin: '#ffd9e6', outfit: '#ff9fbf', parts: ['earsCat'] },
    { name: 'Bélinou', archetype: 'charger', skin: '#fff4e0', outfit: '#cdb8f0', parts: ['hornsCurl', 'wool'] },
    { name: 'Pétalier', archetype: 'shooter', skin: '#fff7c9', outfit: '#9fd39a', parts: ['petals'], projColor: '#ffe27a' },
    { name: 'Grenouillette', archetype: 'jumper', skin: '#bfeea0', outfit: '#8fd3a0', parts: ['frogEyes'] },
    { name: 'Coccinine', archetype: 'swarm', skin: '#ffb3a8', outfit: '#ff8f8f', parts: ['antenna'] },
  ],
  1: [
    { name: 'Mousseron', archetype: 'brawler', skin: '#fff1e2', outfit: '#b9a1d9', parts: ['capMushroom'] },
    { name: 'Sanglinet', archetype: 'charger', skin: '#d9b99a', outfit: '#9fc9a8', parts: ['tusks', 'earsRound'] },
    { name: 'Glandeur', archetype: 'shooter', skin: '#f3d9b0', outfit: '#a3e2c4', parts: ['capAcorn'], projColor: '#c9a27e' },
    { name: 'Bondilapin', archetype: 'jumper', skin: '#ffffff', outfit: '#b2ebc6', parts: ['earsBunny'] },
    { name: 'Lucinette', archetype: 'swarm', skin: '#fff7a8', outfit: '#9ee0b5', parts: ['antenna'] },
  ],
  2: [
    { name: 'Scorpinou', archetype: 'brawler', skin: '#ffd8a8', outfit: '#ffb86b', parts: ['hornsSmall', 'tailSting'] },
    { name: 'Dromadou', archetype: 'charger', skin: '#efd6ab', outfit: '#e9c48f', parts: ['earsRound', 'hump'] },
    { name: 'Cactiseur', archetype: 'shooter', skin: '#b4dfa8', outfit: '#9fd39a', parts: ['spikes'], projColor: '#b4dfa8' },
    { name: 'Gerbouille', archetype: 'jumper', skin: '#f7e6bf', outfit: '#ffc98f', parts: ['earsBig'] },
    { name: 'Sablinet', archetype: 'swarm', skin: '#fdf1d6', outfit: '#efd6ab', parts: ['earsCat'] },
  ],
  3: [
    { name: 'Pingouinet', archetype: 'brawler', skin: '#ffffff', outfit: '#6f7fa8', parts: ['beak'] },
    { name: 'Morsinet', archetype: 'charger', skin: '#e9d6c9', outfit: '#a9c4e8', parts: ['tusks'] },
    { name: 'Flocomage', archetype: 'shooter', skin: '#e4efff', outfit: '#b9c8ff', parts: ['crystal'], projColor: '#cfe9ff' },
    { name: 'Lapineige', archetype: 'jumper', skin: '#f5f9ff', outfit: '#cfe3ff', parts: ['earsBunny'] },
    { name: 'Givrelet', archetype: 'swarm', skin: '#dceaff', outfit: '#b0d4ff', parts: ['crystal'] },
  ],
};

export const MINIBOSS = {
  0: { name: 'Roi Trèflu', archetype: 'boss', skin: '#d0efb3', outfit: '#ff9fbf', parts: ['crown', 'earsCat'] },
  1: { name: 'Vieux Souchon', archetype: 'boss', skin: '#dcb795', outfit: '#97dcb0', parts: ['capMushroom', 'beard'] },
  2: { name: 'Pharaminou', archetype: 'boss', skin: '#fdf1d6', outfit: '#ffcf6e', parts: ['crown', 'earsBig'] },
  3: { name: 'Yétinou', archetype: 'boss', skin: '#ffffff', outfit: '#b9c8ff', parts: ['hornsSmall', 'wool'] },
};
