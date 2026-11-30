class_name ArenaRules
extends RefCounted
## Règles d'arène côté client (affichage, aperçu des gains). Le serveur fait autorité ;
## mêmes formules que server/src/elo.js, contrôlées par tests/fixtures/elo_vectors.json.


static func expected(ra: int, rb: int) -> float:
	return 1.0 / (1.0 + pow(10.0, float(rb - ra) / 400.0))


## {attacker, defender} : variation de cote après un combat (bornée par min_rating).
static func deltas(ra: int, rd: int, won: bool, cfg: Dictionary) -> Dictionary:
	var e := expected(ra, rd)
	var s := 1.0 if won else 0.0
	var da := roundi(float(cfg["k_attack"]) * (s - e))
	var dd := -roundi(float(cfg["k_defense"]) * (s - e))
	var floor_r := int(cfg["min_rating"])
	return {"attacker": maxi(floor_r, ra + da) - ra, "defender": maxi(floor_r, rd + dd) - rd}


static func rewards_for_rank(rank: int, cfg: Dictionary) -> Dictionary:
	var tiers: Array = cfg["daily_rewards"]
	for t in tiers:
		if rank <= int(t["max_rank"]):
			return t["rewards"]
	return tiers[tiers.size() - 1]["rewards"]


## Setup de combat d'arène : graine et défense imposées par le serveur, équipe du joueur
## figée au moment du défi. Passé par un aller-retour JSON pour être identique, au bit
## près, à ce que rejoue le vérificateur du serveur.
static func battle_setup(fight: Dictionary, team_a: Array) -> BattleSetup:
	var d := {
		"seed": int(fight["seed"]), "team_a": team_a, "team_b": fight["team_b"], "ult_mode_a": "manual",
		"max_ms": int(fight["max_ms"]), "inputs": [], "stage_id": "", "mode": "arena", "context_id": String(fight["ticket"]),
	}
	return BattleSetup.from_dict(JsonUtil.normalize_ints(JSON.parse_string(JSON.stringify(d))))
