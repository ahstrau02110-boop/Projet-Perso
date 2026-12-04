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
## Cibles supplémentaires des armes en chaîne.
const CHAIN_BONUS: StringName = &"chain_bonus"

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
	CHAIN_BONUS: 0.0,
	# Dégâts par élément (cf. Element.damage_stat), multiplient les dégâts des armes de l'élément.
	&"damage_feu": 1.0,
	&"damage_glace": 1.0,
	&"damage_foudre": 1.0,
	&"damage_poison": 1.0,
	&"damage_roche": 1.0,
	&"damage_lumiere": 1.0,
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
	CHAIN_BONUS: "cible de chaîne",
	&"damage_feu": "dégâts de feu",
	&"damage_glace": "dégâts de glace",
	&"damage_foudre": "dégâts de foudre",
	&"damage_poison": "dégâts de poison",
	&"damage_roche": "dégâts de roche",
	&"damage_lumiere": "dégâts de lumière",
}

## Stats affichées en pourcentage (ajout de 0.1 → « +10 % »).
const PERCENT: Array[StringName] = [
	DAMAGE, ATTACK_SPEED, RANGE, CRIT_CHANCE, CRIT_DAMAGE, XP_GAIN,
	&"damage_feu", &"damage_glace", &"damage_foudre", &"damage_poison", &"damage_roche", &"damage_lumiere",
]


static func label(stat: StringName) -> String:
	return str(LABELS.get(stat, stat))
