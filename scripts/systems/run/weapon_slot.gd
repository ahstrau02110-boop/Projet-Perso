class_name WeaponSlot
extends RefCounted
## Arme possédée pendant la run, avec son niveau (1 à WeaponData.MAX_LEVEL).

var data: WeaponData
var level: int = 1


func _init(weapon_data: WeaponData, weapon_level: int = 1) -> void:
	data = weapon_data
	level = weapon_level


func is_max_level() -> bool:
	return level >= WeaponData.MAX_LEVEL
