class_name ChainWeapon
extends Weapon
## Éclair : frappe l'ennemi le plus proche puis rebondit sur les plus proches non touchés
## (distance de rebond = `area_radius`, nombre de cibles = nombre de projectiles).

const FX_DURATION: float = 0.22

var _fx: WeaponFx
var _hit: Array[Enemy] = []


func _ready() -> void:
	_fx = WeaponFx.new()
	add_child(_fx)


func _attack(target: Enemy, _reach: float, stats: Stats) -> void:
	var count: int = data.get_projectile_count(level) + roundi(stats.get_value(Stat.CHAIN_BONUS))
	var bounce: float = data.area_radius * stats.get_value(Stat.RANGE)
	var power: float = status_power(stats)
	var points: PackedVector2Array = [global_position]
	_hit.clear()
	var current: Enemy = target
	while current != null and _hit.size() < count:
		_hit.append(current)
		var position_hit: Vector2 = current.global_position
		points.append(position_hit)
		var from: Vector2 = points[points.size() - 2]
		Weapon.strike(current, roll_damage(stats), (position_hit - from).normalized() * data.knockback, data, power)
		var reach: float = bounce * GameState.synergies.chain_range_multiplier(current, data) if current.is_alive() else bounce
		current = find_nearest_enemy(reach, position_hit, _hit)
	_fx.show_chain(points, data.color, FX_DURATION)
