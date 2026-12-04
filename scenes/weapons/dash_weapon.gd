class_name DashWeapon
extends Weapon
## Charge : le dragon fonce vers l'ennemi le plus proche (invulnérable pendant la charge)
## et blesse tout ce qui se trouve sur sa trajectoire (largeur = `projectile_radius`).

const DASH_DURATION: float = 0.18
const FX_DURATION: float = 0.25

var _fx: WeaponFx


func _ready() -> void:
	_fx = WeaponFx.new()
	add_child(_fx)


func _attack(target: Enemy, reach: float, stats: Stats) -> void:
	var origin: Vector2 = GameState.player_position
	var to_target: Vector2 = target.global_position - origin
	var direction: Vector2 = to_target.normalized() if to_target.length_squared() > 1.0 else Vector2.RIGHT
	var distance: float = minf(reach, to_target.length() + 80.0)
	var end: Vector2 = origin + direction * distance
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
		var offset: Vector2 = enemy.global_position - closest
		if offset.length_squared() <= width * width:
			var side: Vector2 = offset.normalized() if offset.length_squared() > 1.0 else direction.orthogonal()
			Weapon.strike(enemy, roll_damage(stats), side * data.knockback, data, power)
	Events.dash_triggered.emit(direction * distance, DASH_DURATION)
	_fx.show_beam(origin, end, data.projectile_radius, data.color, FX_DURATION)
