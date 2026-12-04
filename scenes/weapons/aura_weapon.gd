class_name AuraWeapon
extends Weapon
## Aura autour du dragon : à chaque recharge, touche tous les ennemis dans `area_radius`.
## La portée de déclenchement (`attack_range`) doit valoir à peu près `area_radius`.

var _radius: float = 100.0
var _pulse: float = 0.0
var _time: float = 0.0


func _ready() -> void:
	z_index = -1


func _attack(_target: Enemy, _reach: float, stats: Stats) -> void:
	var power: float = status_power(stats)
	var origin: Vector2 = GameState.player_position
	var enemies: Array[Node2D] = active_enemies()
	for i: int in range(enemies.size() - 1, -1, -1):
		if i >= enemies.size():
			continue
		var enemy: Enemy = enemies[i] as Enemy
		if not enemy.is_targetable():
			continue
		var offset: Vector2 = enemy.global_position - origin
		var reach: float = _radius + enemy.radius
		if offset.length_squared() <= reach * reach:
			Weapon.strike(enemy, roll_damage(stats), offset.normalized() * data.knockback, data, power)
	_pulse = 1.0


func _physics_process(delta: float) -> void:
	_radius = data.area_radius * GameState.stats.get_value(Stat.RANGE) if data != null else _radius
	super(delta)


func _process(delta: float) -> void:
	_time += delta
	_pulse = maxf(0.0, _pulse - delta * 3.0)
	queue_redraw()


func _draw() -> void:
	if data == null:
		return
	# Dessin centré sur le dragon (l'arme peut être décalée en orbite).
	var center: Vector2 = to_local(GameState.player_position)
	var fill: Color = data.color
	fill.a = 0.1 + 0.15 * _pulse
	draw_circle(center, _radius, fill)
	var edge: Color = data.color
	edge.a = 0.45 + 0.4 * _pulse
	draw_arc(center, _radius * (0.97 + 0.03 * sin(_time * 4.0)), 0.0, TAU, 48, edge, 3.0)
