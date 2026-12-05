class_name LairUpgradeData
extends Resource
## Amélioration permanente du repaire. Rendements décroissants : le niveau n apporte
## `value × decay^(n-1)` ; coût = `base_cost × cost_growth^niveau`, plafonné à `max_level`.

enum Currency { GOLD, GEMS }
enum Effect {
	## Modifie une stat en run (ajout, ou multiplicateur 1 + total si `as_multiplier`).
	STAT,
	## Or produit par heure par le trésor.
	GOLD_RATE,
	## Vitesse d'incubation des œufs (+total, en fraction).
	EGG_RATE,
	## Or au début de chaque run.
	START_GOLD,
	## Emplacements d'arme en plus.
	WEAPON_SLOTS,
}

@export var id: StringName
@export var display_name: String = ""
@export_multiline var description: String = ""
@export var effect: Effect = Effect.STAT
@export var stat: StringName
@export var as_multiplier: bool = false
@export var value: float = 1.0
@export_range(0.1, 1.0) var decay: float = 1.0
@export var max_level: int = 5
@export var currency: Currency = Currency.GOLD
@export var base_cost: int = 50
@export var cost_growth: float = 1.5


## Effet cumulé au niveau donné.
func total(level: int) -> float:
	if level <= 0:
		return 0.0
	if is_equal_approx(decay, 1.0):
		return value * level
	return value * (1.0 - pow(decay, level)) / (1.0 - decay)


## Prix du niveau suivant (-1 si au maximum).
func cost(level: int) -> int:
	if level >= max_level:
		return -1
	return roundi(base_cost * pow(cost_growth, level))


func modifier(level: int) -> StatModifier:
	var amount: float = total(level)
	if as_multiplier:
		return StatModifier.create(stat, 0.0, 1.0 + amount)
	return StatModifier.create(stat, amount)


## Texte de l'effet au niveau donné (« +12 PV max », « +40 or/h »…).
func describe(level: int) -> String:
	var amount: float = total(level)
	match effect:
		Effect.STAT:
			if as_multiplier or stat in Stat.PERCENT:
				return "+%d %% %s" % [roundi(amount * 100.0), Stat.label(stat)]
			return "+%s %s" % [snappedf(amount, 0.1), Stat.label(stat)]
		Effect.GOLD_RATE:
			return "+%d or/h" % roundi(amount)
		Effect.EGG_RATE:
			return "+%d %% incubation" % roundi(amount * 100.0)
		Effect.START_GOLD:
			return "+%d or de départ" % roundi(amount)
		Effect.WEAPON_SLOTS:
			return "+%d emplacement%s d'arme" % [roundi(amount), "s" if roundi(amount) > 1 else ""]
	return ""
