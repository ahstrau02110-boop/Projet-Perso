/*
  Méta-progression : ce qui est disponible dès le départ et ce qui s'achète au dojo
  avec les pétales 🌸 gagnés à chaque run. Un objet verrouillé n'apparaît pas dans les
  récompenses. Identifiants : « type:id » (weapon, spell, relic, style, character).
*/
export const STARTER = new Set([
  'weapon:poings', 'weapon:epee', 'weapon:gants',
  'spell:boule', 'spell:onde',
  'relic:plume', 'relic:bandeau', 'relic:riz', 'relic:sandales', 'relic:croc', 'relic:braise',
  'style:ruisseau', 'style:grue',
  'character:kaito',
]);

// Prix au dojo (pétales)
export const SHOP = [
  { key: 'weapon:baton', price: 60 },
  { key: 'weapon:lames', price: 110 },
  { key: 'weapon:lance', price: 110 },
  { key: 'spell:eclair', price: 70 },
  { key: 'spell:glace', price: 100 },
  { key: 'style:ours', price: 80 },
  { key: 'style:faucon', price: 80 },
  { key: 'relic:miroir', price: 50 },
  { key: 'relic:eclat', price: 50 },
  { key: 'relic:rebond', price: 90 },
  { key: 'relic:echo', price: 90 },
  { key: 'relic:tempete', price: 90 },
  { key: 'relic:givre', price: 90 },
  { key: 'relic:dragon', price: 160 },
  { key: 'relic:maitre', price: 160 },
  { key: 'character:rin', price: 120 },
  { key: 'character:garo', price: 150 },
];

/*
  Personnages : modèle, couleurs, équipement et bonus de départ.
  loadout = { weapons, spells, style, stats } appliqué au début de la run.
*/
export const CHARACTERS = {
  kaito: {
    name: 'Kaito', icon: '🧑', asset: 'mannequin', colors: { M_Main: '#6f8fb8', M_Joints: '#2e2a3a' },
    desc: 'Combattant polyvalent. Commence aux poings, sans bonus particulier.',
    loadout: { weapons: ['poings'], spells: [], style: 'ruisseau', stats: {} },
  },
  rin: {
    name: 'Rin', icon: '👩', asset: 'mannequin_f', colors: { M_Main: '#7fc4a0', M_Joints: '#2e2a3a' },
    desc: 'Adepte du ki. Commence avec la boule de feu, 50 ki et +20 % de ki gagné.',
    loadout: { weapons: ['poings'], spells: ['boule'], style: 'ruisseau', stats: { kiGain: 0.2 }, ki: 50 },
  },
  garo: {
    name: 'Garo', icon: '🧔', asset: 'mannequin', colors: { M_Main: '#b85a4a', M_Joints: '#2e2a3a' },
    desc: 'Cogneur. Commence avec les gants de fer et le Style de l’Ours, +20 vie max.',
    loadout: { weapons: ['poings', 'gants'], spells: [], style: 'ours', stats: {}, hp: 20 },
  },
};

// Pétales gagnés à la fin d'une run
export function petalsFor({ kills, waves, victory, threat }) {
  return Math.round(kills * 1 + waves * 4 + (victory ? 40 : 0) + threat * 8);
}
