/*
  Reliques passives cumulables. Chaque relique déclare des « hooks » appelés par le système
  de reliques (src/systems/Relics.js) lors des événements de combat :
    apply(p)                         à chaque obtention / fusion (effet cumulé par niveau)
    onHit(ctx), onFinisher(ctx), onParry(ctx), onKill(ctx), onPerfectDodge(ctx), onSpell(ctx), onTick(ctx, dt)
  ctx = { game, player, target, damage, level, ... } ; ctx.fx = effets visuels (src/systems/Vfx.js).
  Fusion : reprendre une relique possédée la fait monter de niveau (max 3) ; ctx.level renforce l'effet.
*/
export const RELICS = {
  // --- Communes ---
  plume: { name: 'Plume du vent', icon: '🪶', rarity: 'commun', desc: '+12 % de vitesse d’attaque.',
    apply: (p) => { p.stats.attackSpeed += 0.12; } },
  bandeau: { name: 'Bandeau rouge', icon: '🎗️', rarity: 'commun', desc: '+8 % de chances de coup critique.',
    apply: (p) => { p.stats.crit += 0.08; } },
  riz: { name: 'Boulette de riz', icon: '🍙', rarity: 'commun', desc: 'Chaque ennemi vaincu rend 4 PV (par niveau).',
    onKill: ({ player, fx, level }) => { player.vitals.heal(4 * level); fx.heal(player); } },
  sandales: { name: 'Sandales légères', icon: '🩴', rarity: 'commun', desc: 'Esquives : −35 % d’endurance.',
    apply: (p) => { p.stats.dodgeCostMult *= 0.65; } },
  // --- Rares ---
  miroir: { name: 'Miroir de bronze', icon: '🪞', rarity: 'rare', desc: 'Contre parfait = explosion autour de vous (20 dégâts par niveau).',
    onParry: ({ game, player, fx, level }) => { const r = (game.player.syn.miroirParfait ? 6 : 3); fx.blast(player.position, r, '#9fe8ff'); const hit = game.combat.area(player.position, r, 20 * level, player, { kind: 'relic' }); if (game.player.syn.miroirParfait) for (const m of hit) m.addStatus?.('freeze', { t: 1.2 }); } },
  croc: { name: 'Croc du loup', icon: '🦷', rarity: 'rare', desc: '10 % des dégâts de finisher rendus en vie (par niveau).',
    onFinisher: ({ player, damage, fx, level }) => { player.vitals.heal(damage * 0.1 * level); fx.heal(player); } },
  eclat: { name: 'Éclat de lune', icon: '🌙', rarity: 'rare', desc: 'Sorts : +20 % de dégâts.',
    apply: (p) => { p.stats.spellMult += 0.2; } },
  braise: { name: 'Braise éternelle', icon: '🕯️', rarity: 'rare', desc: 'Les coups ont 15 % de chances d’enflammer.',
    onHit: ({ target, rand, level }) => { if (rand() < 0.15 * level) target.addStatus?.('burn', { t: 3, dps: 4 }); } },
  // --- Épiques ---
  rebond: { name: 'Pierre ricochet', icon: '🪨', rarity: 'epique', desc: 'Les boules de feu rebondissent 2 fois sur d’autres ennemis.',
    apply: (p) => { p.stats.bounces += 2; } },
  echo: { name: 'Gong de l’écho', icon: '🔔', rarity: 'epique', desc: 'Chaque finisher libère une onde de choc (15 dégâts par niveau).',
    onFinisher: ({ game, player, fx, level }) => { fx.blast(player.position, 3.2, '#ffd25e'); const hit = game.combat.area(player.position, 3.2, 15 * level, player, { kind: 'relic' }); if (player.syn.echoBrulant) for (const m of hit) m.addStatus?.('burn', { t: 3, dps: 5 }); } },
  tempete: { name: 'Œil de la tempête', icon: '🌩️', rarity: 'epique', desc: 'Un coup sur cinq invoque un éclair sur la cible (un sur quatre, puis trois avec les niveaux).',
    onHit: ({ game, player, target, fx, state, level }) => {
      state.n = (state.n || 0) + 1;
      if (state.n % Math.max(3, 6 - level) === 0 && target.alive) { fx.bolt(target.position.clone().setY(target.position.y + 6), target.position.clone().setY(target.position.y + 1)); game.combat.hit(target, { damage: 14, source: player, kind: 'relic', dir: null, from: player.position }); }
    } },
  givre: { name: 'Cœur de givre', icon: '🧊', rarity: 'epique', desc: 'Esquive parfaite : gèle les ennemis proches 1,5 s (+0,75 s par niveau).',
    onPerfectDodge: ({ game, player, fx, level }) => {
      fx.blast(player.position, 3.5, '#cfe9ff');
      for (const m of game.mobs) if (m.alive && m.position.distanceTo(player.position) < 3.5) m.addStatus?.('freeze', { t: 0.75 + 0.75 * level });
    } },
  // --- Légendaires ---
  dragon: { name: 'Perle du dragon', icon: '🐉', rarity: 'legendaire', desc: 'Le ki se recharge seul ; sorts −30 % de temps de recharge.',
    apply: (p) => { p.stats.cooldownMult *= 0.7; },
    onTick: ({ player, level }, dt) => { player.ki = Math.min(player.kiMax, player.ki + 4 * level * dt); } },
  maitre: { name: 'Sceau du maître', icon: '☯️', rarity: 'legendaire', desc: 'Contre parfait : recharge tous vos sorts et +30 ki (par niveau).',
    onParry: ({ player, level }) => { for (const s of player.spells) s.cd = 0; player.ki = Math.min(player.kiMax, player.ki + 30 * level); } },
};
for (const [id, r] of Object.entries(RELICS)) r.id = id;
export const MAX_RELIC_LEVEL = 3;
