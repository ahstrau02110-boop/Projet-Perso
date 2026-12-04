class_name WeaponData
extends Resource
## Définition d'une arme. `weapon_scene` porte le comportement (projectile, cône, aura…).
## 4 niveaux (amélioration par doublons).

const MAX_LEVEL: int = 4

@export var id: StringName
@export var display_name: String = ""
@export var tags: PackedStringArray = []
@export var weapon_scene: PackedScene
@export var base_price: int = 20
@export var in_shop: bool = true

@export_group("Combat")
@export var damage: float = 6.0
@export var cooldown: float = 0.6
@export var attack_range: float = 500.0
@export var knockback: float = 120.0

@export_group("Projectile")
@export var projectile_speed: float = 900.0
@export var projectile_count: int = 1
@export var spread_degrees: float = 12.0
@export var pierce: int = 0
@export var projectile_radius: float = 10.0

@export_group("Zone")
## Ouverture du cône / de l'arc (armes de zone), en degrés.
@export var area_angle_degrees: float = 60.0
## Rayon des flaques, distance de rebond des chaînes.
@export var area_radius: float = 80.0
## Durée de vie des flaques.
@export var area_duration: float = 3.0
## Intervalle entre deux dégâts d'une flaque.
@export var area_tick: float = 0.5
## Libellé du nombre (« projectiles », « rebonds », « flaques »…).
@export var count_label: String = "projectiles"

@export_group("Statut")
@export var status: StatusData
@export_range(0.0, 1.0) var status_chance: float = 1.0
## Dégâts par tick du statut (avant niveau et stat Dégâts), pour les statuts de dégâts.
@export var status_power: float = 0.0

@export_group("Niveaux (index 0 = niveau 1)")
@export var level_damage: PackedFloat32Array = PackedFloat32Array([1.0, 1.4, 1.9, 2.6])
@export var level_cooldown: PackedFloat32Array = PackedFloat32Array([1.0, 0.92, 0.84, 0.75])
@export var level_extra_projectiles: PackedInt32Array = PackedInt32Array([0, 0, 1, 1])
@export var level_extra_pierce: PackedInt32Array = PackedInt32Array([0, 0, 0, 1])

@export_group("Visuel")
@export var projectile_texture: Texture2D
@export var color: Color = Color(1.0, 0.6, 0.2)


func get_damage(level: int) -> float:
	return damage * _at(level_damage, level, 1.0)


func get_cooldown(level: int) -> float:
	return cooldown * _at(level_cooldown, level, 1.0)


func get_projectile_count(level: int) -> int:
	return maxi(1, projectile_count + roundi(_at(level_extra_projectiles, level, 0.0)))


func get_pierce(level: int) -> int:
	return pierce + roundi(_at(level_extra_pierce, level, 0.0))


func get_status_power(level: int) -> float:
	return status_power * _at(level_damage, level, 1.0)


func describe(level: int) -> String:
	var lines: PackedStringArray = []
	lines.append("%s dégâts · %s s" % [snappedf(get_damage(level), 0.1), snappedf(get_cooldown(level), 0.01)])
	var count: int = get_projectile_count(level)
	if count > 1:
		lines.append("%d %s" % [count, count_label])
	var pierce_value: int = get_pierce(level)
	if pierce_value > 0:
		lines.append("perfore %d ennemi%s" % [pierce_value, "s" if pierce_value > 1 else ""])
	if status != null:
		var chance: String = "" if status_chance >= 1.0 else " (%d %%)" % roundi(status_chance * 100.0)
		lines.append(status.display_name + chance)
	lines.append("portée %d" % roundi(attack_range))
	return "\n".join(lines)


static func _at(values: Variant, level: int, fallback: float) -> float:
	var index: int = clampi(level, 1, MAX_LEVEL) - 1
	if values is PackedFloat32Array:
		var floats: PackedFloat32Array = values
		return floats[index] if index < floats.size() else fallback
	if values is PackedInt32Array:
		var ints: PackedInt32Array = values
		return float(ints[index]) if index < ints.size() else fallback
	return fallback
