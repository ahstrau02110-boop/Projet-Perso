/*
  Synergies : bonus cachés déclenchés par certaines combinaisons (découverts en jeu).
  req : { relics: [...], spells: [...], weapons: [...] (possédées), weaponsAny: [...], style: 'id' (actif) }
  Effet : soit un drapeau player.syn[id] lu par le code de combat, soit des hooks
  (onHit, onKill, onFinisher, onParry, onPerfectDodge) comme les reliques.
*/
export const SYNERGIES = {
  tempeteBraises: {
    name: 'Tempête de braises', icon: '🌋',
    desc: 'Les ennemis qui meurent en brûlant explosent et propagent le feu.',
    req: { relics: ['braise'], spells: ['boule'] },
    onKill: ({ game, player, target, fx }) => {
      if (!target.burningOnDeath) return;
      fx.blast(target.position, 2.6, '#ff8f4a');
      for (const m of game.combat.area(target.position, 2.6, 12, player, { kind: 'relic' })) m.addStatus?.('burn', { t: 3, dps: 5 });
    },
  },
  zeroAbsolu: {
    name: 'Zéro absolu', icon: '🧊',
    desc: 'Les ennemis gelés subissent +60 % de dégâts.',
    req: { relics: ['givre'], spells: ['glace'] },
  },
  acierFoudre: {
    name: 'Acier foudroyant', icon: '⚡',
    desc: 'Frapper un ennemi étourdi avec une lame déclenche un éclair (12 dégâts).',
    req: { weaponsAny: ['epee', 'lames', 'lance'], spells: ['eclair'] },
    onHit: ({ game, player, target, fx, info }) => {
      if (info?.kind !== 'melee' || !target.status?.stun || !target.alive || !player.weapon.model || player.weapon.model === 'gloves') return;
      fx.bolt(target.position.clone().setY(target.position.y + 5), target.position.clone().setY(target.position.y + 1));
      game.combat.hit(target, { damage: 12, source: player, kind: 'relic', from: player.position });
    },
  },
  poingDragon: {
    name: 'Poing du dragon', icon: '🐲',
    desc: 'Avec les gants de fer, chaque finisher projette une vague de ki.',
    req: { weapons: ['gants'], relics: ['dragon'] },
    onFinisher: ({ game, player }) => {
      if (player.weapon.id !== 'gants') return;
      const from = player.position.clone(); from.y += 1.2;
      const dir = { x: Math.sin(player.facing), y: 0, z: Math.cos(player.facing) };
      game.projectiles.spawn({ from, dir: from.clone().set(dir.x, 0, dir.z), speed: 20, gravity: 0, damage: 30, team: 'player', color: '#ffd25e', radius: 0.5, owner: player });
    },
  },
  miroirParfait: {
    name: 'Miroir parfait', icon: '💠',
    desc: 'L’explosion du contre double de rayon et gèle les ennemis.',
    req: { relics: ['miroir', 'maitre'] },
  },
  echoBrulant: {
    name: 'Écho brûlant', icon: '🔥',
    desc: 'Les ondes de choc du Gong de l’écho enflamment les ennemis.',
    req: { relics: ['echo'], spells: ['boule'] },
  },
  danseGrue: {
    name: 'Danse de la grue', icon: '🪽',
    desc: 'Style de la Grue + Plume du vent : une esquive parfaite ouvre une riposte.',
    req: { style: 'grue', relics: ['plume'] },
    onPerfectDodge: ({ player }) => { player.counterT = 0.9; },
  },
  griffeOurs: {
    name: 'Griffe de l’ours', icon: '🐾',
    desc: 'Style de l’Ours + gants de fer : l’onde de choc des gants double de puissance.',
    req: { style: 'ours', weapons: ['gants'] },
  },
};
for (const [id, s] of Object.entries(SYNERGIES)) s.id = id;
