class_name BattleFormulas
extends RefCounted
## Formules de combat en entiers (déterministes sur toutes les plateformes).
## Dégâts = ATK × mult × K/(K+DEF) × faction × crit × bonus × variance, plancher min_damage.

## +1 : l'attaquant a l'avantage ; -1 : le défenseur a l'avantage ; 0 : neutre.
## Cycle : chaque faction bat la suivante (Lune > Sylve > Abysse > Braise > Aube > Lune).
static func faction_relation(cycle: Array, attacker: String, defender: String) -> int:
	var ia := cycle.find(attacker)
	var id := cycle.find(defender)
	if ia < 0 or id < 0 or ia == id:
		return 0
	if (ia + 1) % cycle.size() == id:
		return 1
	if (id + 1) % cycle.size() == ia:
		return -1
	return 0


## Multiplicateur de faction en ‰ : avantage = +dmg_dealt, désavantage = -dmg_taken.
static func faction_mult(relation: int, bonus: Dictionary) -> int:
	if relation > 0:
		return 1000 + int(bonus["dmg_dealt"])
	if relation < 0:
		return 1000 - int(bonus["dmg_taken"])
	return 1000


## Paramètres : stat de base (ATK…), mult ‰, défense effective, constante K,
## faction ‰, crit ‰ (1000 si non critique), bonus ‰ (dmg_bonus - dmg_reduction), variance ‰.
static func damage(stat_value: int, mult: int, defense: int, k: int, faction: int, crit: int,
		bonus: int, variance: int, min_damage: int) -> int:
	var d: int = stat_value * mult              # ×1000
	d = d * k / (k + maxi(0, defense))          # réduction par la défense
	d = d * faction / 1000
	d = d * crit / 1000
	d = d * maxi(0, 1000 + bonus) / 1000
	d = d * variance / 1000
	d = d / 1000                                # retire l'échelle du mult
	return maxi(min_damage, d)


## Défense après pénétration (ignore_def en ‰).
static func effective_defense(defense: int, ignore_def: int) -> int:
	return defense * maxi(0, 1000 - ignore_def) / 1000


## Chance de toucher en ‰, bornée par min_hit_chance.
static func hit_chance(accuracy: int, evasion: int, min_hit: int) -> int:
	return clampi(accuracy - evasion, min_hit, 1000)


static func scaled(stat_value: int, mult: int) -> int:
	return stat_value * mult / 1000
