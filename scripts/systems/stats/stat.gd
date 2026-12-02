class_name Stat
## Identifiants des stats du dragon, valeurs de base et libellés.
## Les stats « multiplicateur » (dégâts, cadence…) ont une base de 1.0 : +0.1 en ajout = +10 %.

const MAX_HP: StringName = &"max_hp"
const HP_REGEN: StringName = &"hp_regen"
const ARMOR: StringName = &"armor"
const MOVE_SPEED: StringName = &"move_speed"
const DAMAGE: StringName = &"damage"
const ATTACK_SPEED: StringName = &"attack_speed"
const RANGE: StringName = &"range"
const CRIT_CHANCE: StringName = &"crit_chance"
const CRIT_DAMAGE: StringName = &"crit_damage"
const PICKUP_RANGE: StringName = &"pickup_range"
const XP_GAIN: StringName = &"xp_gain"

const DEFAULTS: Dictionary = {
	MAX_HP: 20.0,
	HP_REGEN: 0.0,
	ARMOR: 0.0,
	MOVE_SPEED: 420.0,
	DAMAGE: 1.0,
	ATTACK_SPEED: 1.0,
	RANGE: 1.0,
	CRIT_CHANCE: 0.05,
	CRIT_DAMAGE: 1.5,
	PICKUP_RANGE: 140.0,
	XP_GAIN: 1.0,
}

const LABELS: Dictionary = {
	MAX_HP: "PV max",
	HP_REGEN: "PV/s",
	ARMOR: "armure",
	MOVE_SPEED: "vitesse",
	DAMAGE: "dégâts",
	ATTACK_SPEED: "cadence",
	RANGE: "portée",
	CRIT_CHANCE: "chance de critique",
	CRIT_DAMAGE: "dégâts critiques",
	PICKUP_RANGE: "rayon de ramassage",
	XP_GAIN: "expérience",
}

## Stats affichées en pourcentage (ajout de 0.1 → « +10 % »).
const PERCENT: Array[StringName] = [DAMAGE, ATTACK_SPEED, RANGE, CRIT_CHANCE, CRIT_DAMAGE, XP_GAIN]


static func label(stat: StringName) -> String:
	return str(LABELS.get(stat, stat))
