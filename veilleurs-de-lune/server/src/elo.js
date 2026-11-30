// Cote Elo asynchrone : l'attaquant gagne/perd k_attack × (S − E), le défenseur l'opposé
// avec k_defense (moitié : il ne joue pas). Mêmes vecteurs de test que le client (ArenaRules).

// Arrondi « au plus loin de zéro » (comme roundi de Godot) : mêmes résultats des deux côtés.
export const roundAway = (x) => Math.sign(x) * Math.round(Math.abs(x));

export function expected(ra, rb) {
  return 1 / (1 + Math.pow(10, (rb - ra) / 400));
}

export function deltas(ra, rd, won, cfg) {
  const e = expected(ra, rd);
  const s = won ? 1 : 0;
  const da = roundAway(cfg.k_attack * (s - e));
  const dd = -roundAway(cfg.k_defense * (s - e));
  return {
    attacker: Math.max(cfg.min_rating, ra + da) - ra,
    defender: Math.max(cfg.min_rating, rd + dd) - rd,
  };
}

export function rewardsForRank(rank, cfg) {
  for (const tier of cfg.daily_rewards) {
    if (rank <= tier.max_rank) return tier.rewards;
  }
  return cfg.daily_rewards[cfg.daily_rewards.length - 1].rewards;
}
