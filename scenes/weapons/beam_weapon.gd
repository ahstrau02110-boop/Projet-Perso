class_name BeamWeapon
extends Weapon
## Rayon continu vers l'ennemi le plus proche : à chaque recharge (courte), touche tous les
## ennemis sur le segment (largeur = `projectile_radius`, longueur = portée).

const FX_DURATION: float = 0.16

var _fx: WeaponFx


func _ready() -> void:
	_fx = WeaponFx.new()
	add_child(_fx)


func _attack(target: Enemy, reach: float, stats: Stats) -> void:
	var origin: Vector2 = GameState.player_position
	var direction: Vector2 = (target.global_position - origin).normalized()
	var end: Vector2 = origin + direction * reach
	var power: float = status_power(stats)
	var enemies: Array[Node2D] = active_enemies()
	for i: int in range(enemies.size() - 1, -1, -1):
		if i >= enemies.size():
			continue
		var enemy: Enemy = enemies[i] as Enemy
		if not enemy.is_targetable():
			continue
		var closest: Vector2 = Geometry2D.get_closest_point_to_segment(enemy.global_position, origin, end)
		var width: float = data.projectile_radius + enemy.radius
		if closest.distance_squared_to(enemy.global_position) <= width * width:
			Weapon.strike(enemy, roll_damage(stats), direction * data.knockback, data, power)
	_fx.show_beam(origin, end, data.projectile_radius, data.color, FX_DURATION)
