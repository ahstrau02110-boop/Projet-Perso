/*
  Reliques passives cumulables. Chaque relique déclare des « hooks » appelés par le système
  de reliques (src/systems/Relics.js) lors des événements de combat :
    apply(p)                         à l'obtention (modificateurs de stats)
    onHit(ctx), onFinisher(ctx), onParry(ctx), onKill(ctx), onPerfectDodge(ctx), onSpell(ctx), onTick(ctx, dt)
  ctx = { game, player, target, damage, ... } ; ctx.fx = effets visuels (src/systems/Vfx.js).
*/
export const RELICS = {
  // --- Communes ---
  plume: { name: 'Plume du vent', icon: '🪶', rarity: 'commun', desc: '+12 % de vitesse d’attaque.',
    apply: (p) => { p.stats.attackSpeed += 0.12; } },
  bandeau: { name: 'Bandeau rouge', icon: '🎗️', rarity: 'commun', desc: '+8 % de chances de coup critique.',
    apply: (p) => { p.stats.crit += 0.08; } },
  riz: { name: 'Boulette de riz', icon: '🍙', rarity: 'commun', desc: 'Chaque ennemi vaincu rend 4 PV.',
    onKill: ({ player, fx }) => { player.vitals.heal(4); fx.heal(player); } },
  sandales: { name: 'Sandales légères', icon: '🩴', rarity: 'commun', desc: 'Esquives : −35 % d’endurance.',
    apply: (p) => { p.stats.dodgeCostMult *= 0.65; } },
  // --- Rares ---
  miroir: { name: 'Miroir de bronze', icon: '🪞', rarity: 'rare', desc: 'Contre parfait = explosion autour de vous (20 dégâts).',
    onParry: ({ game, player, fx }) => { fx.blast(player.position, 3, '#9fe8ff'); game.combat.area(player.position, 3, 20, player, { kind: 'relic' }); } },
  croc: { name: 'Croc du loup', icon: '🦷', rarity: 'rare', desc: '10 % des dégâts de finisher rendus en vie.',
    onFinisher: ({ player, damage, fx }) => { player.vitals.heal(damage * 0.1); fx.heal(player); } },
  eclat: { name: 'Éclat de lune', icon: '🌙', rarity: 'rare', desc: 'Sorts : +20 % de dégâts.',
    apply: (p) => { p.stats.spellMult += 0.2; } },
  braise: { name: 'Braise éternelle', icon: '🕯️', rarity: 'rare', desc: 'Les coups ont 15 % de chances d’enflammer.',
    onHit: ({ target, rand }) => { if (rand() < 0.15) target.addStatus?.('burn', { t: 3, dps: 4 }); } },
  // --- Épiques ---
  rebond: { name: 'Pierre ricochet', icon: '🪨', rarity: 'epique', desc: 'Les boules de feu rebondissent 2 fois sur d’autres ennemis.',
    apply: (p) => { p.stats.bounces += 2; } },
  echo: { name: 'Gong de l’écho', icon: '🔔', rarity: 'epique', desc: 'Chaque finisher libère une onde de choc (15 dégâts).',
    onFinisher: ({ game, player, fx }) => { fx.blast(player.position, 3.2, '#ffd25e'); game.combat.area(player.position, 3.2, 15, player, { kind: 'relic' }); } },
  tempete: { name: 'Œil de la tempête', icon: '🌩️', rarity: 'epique', desc: 'Un coup sur cinq invoque un éclair sur la cible (14 dégâts).',
    onHit: ({ game, player, target, fx, state }) => {
      state.n = (state.n || 0) + 1;
      if (state.n % 5 === 0 && target.alive) { fx.bolt(target.position.clone().setY(target.position.y + 6), target.position.clone().setY(target.position.y + 1)); game.combat.hit(target, { damage: 14, source: player, kind: 'relic', dir: null, from: player.position }); }
    } },
  givre: { name: 'Cœur de givre', icon: '🧊', rarity: 'epique', desc: 'Esquive parfaite : gèle les ennemis proches 1,5 s.',
    onPerfectDodge: ({ game, player, fx }) => {
      fx.blast(player.position, 3.5, '#cfe9ff');
      for (const m of game.mobs) if (m.alive && m.position.distanceTo(player.position) < 3.5) m.addStatus?.('freeze', { t: 1.5 });
    } },
  // --- Légendaires ---
  dragon: { name: 'Perle du dragon', icon: '🐉', rarity: 'legendaire', desc: 'Le ki se recharge seul ; sorts −30 % de temps de recharge.',
    apply: (p) => { p.stats.cooldownMult *= 0.7; },
    onTick: ({ player }, dt) => { player.ki = Math.min(player.kiMax, player.ki + 4 * dt); } },
  maitre: { name: 'Sceau du maître', icon: '☯️', rarity: 'legendaire', desc: 'Contre parfait : recharge tous vos sorts et +30 ki.',
    onParry: ({ player }) => { for (const s of player.spells) s.cd = 0; player.ki = Math.min(player.kiMax, player.ki + 30); } },
};
for (const [id, r] of Object.entries(RELICS)) r.id = id;
