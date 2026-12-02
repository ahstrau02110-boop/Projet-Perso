class_name StatModifier
extends Resource
## Bonus appliqué à une stat : ajout (flat) et/ou multiplicateur.

@export var stat: StringName = Stat.DAMAGE
@export var flat: float = 0.0
@export var multiplier: float = 1.0


static func create(stat_id: StringName, flat_value: float, mult: float = 1.0) -> StatModifier:
	var modifier: StatModifier = StatModifier.new()
	modifier.stat = stat_id
	modifier.flat = flat_value
	modifier.multiplier = mult
	return modifier


func describe() -> String:
	var parts: PackedStringArray = []
	if not is_zero_approx(flat):
		if stat in Stat.PERCENT:
			parts.append("%+d %%" % roundi(flat * 100.0))
		else:
			parts.append(("+" if flat > 0.0 else "") + str(snappedf(flat, 0.01)))
	if not is_equal_approx(multiplier, 1.0):
		parts.append("×%s" % snappedf(multiplier, 0.01))
	return "%s %s" % [" ".join(parts), Stat.label(stat)]
