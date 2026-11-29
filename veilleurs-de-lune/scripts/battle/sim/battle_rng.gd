class_name BattleRng
extends RefCounted
## RNG du combat : un seul générateur seedé, tirages entiers uniquement.

var _rng := RandomNumberGenerator.new()
var draws := 0


func _init(seed_value: int) -> void:
	_rng.seed = seed_value


## Vrai avec une probabilité de p ‰.
func roll(p_permille: int) -> bool:
	if p_permille >= 1000:
		return true
	if p_permille <= 0:
		return false
	return range_int(0, 999) < p_permille


func range_int(lo: int, hi: int) -> int:
	draws += 1
	return _rng.randi_range(lo, hi)
