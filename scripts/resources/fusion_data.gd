class_name FusionData
extends Resource
## Fusion secrète : `weapon_a` et `weapon_b` au niveau max fusionnent en `result` (niveau max).

@export var id: StringName
@export var weapon_a: WeaponData
@export var weapon_b: WeaponData
@export var result: WeaponData
## Gemmes à la première découverte (grimoire).
@export var gem_reward: int = 10
@export_multiline var hint: String = ""
