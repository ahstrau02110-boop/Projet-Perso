class_name ConeWeapon
extends Weapon
## Souffle ou coup de queue : touche tous les ennemis dans un cône (ou arc) partant du dragon,
## orienté vers l'ennemi le plus proche. Ouverture = `area_angle_degrees`, longueur = portée.

const FX_DURATION: float = 0.18

var _fx: WeaponFx


func _ready() -> void:
	_fx = WeaponFx.new()
	add_child(_fx)


func _attack(target: Enemy, reach: float, stats: Stats) -> void:
	var origin: Vector2 = GameState.player_position
	var to_target: Vector2 = target.global_position - origin
	var direction: Vector2 = to_target.normalized() if to_target.length_squared() > 1.0 else Vector2.RIGHT
	var half_angle: float = deg_to_rad(data.area_angle_degrees) * 0.5
	var cos_limit: float = cos(half_angle)
	var power: float = status_power(stats)
	var enemies: Array[Node2D] = active_enemies()
	for i: int in range(enemies.size() - 1, -1, -1):
		# Un coup peut vider le pool (mort d'un boss en fin de vague) : on revérifie l'indice.
		if i >= enemies.size():
			continue
		var enemy: Enemy = enemies[i] as Enemy
		if not enemy.is_targetable():
			continue
		var offset: Vector2 = enemy.global_position - origin
		var dist: float = offset.length()
		if dist > reach + enemy.radius:
			continue
		# Un ennemi collé au dragon est toujours touché ; sinon, test d'angle.
		if dist > enemy.radius and offset.dot(direction) < dist * cos_limit:
			continue
		var push: Vector2 = (offset / maxf(dist, 1.0)) * data.knockback
		Weapon.strike(enemy, roll_damage(stats), push, data, power)
	_fx.show_cone(origin, direction, data.area_angle_degrees, reach, data.color, FX_DURATION)
