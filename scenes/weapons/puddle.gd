class_name Puddle
extends Node2D
## Flaque au sol : touche périodiquement les ennemis dans son rayon. Réutilisée par PuddleWeapon.

var _weapon: WeaponData
var _radius: float = 60.0
var _damage: float = 0.0
var _power: float = 0.0
var _life: float = 0.0
var _duration: float = 1.0
var _tick: float = 0.0


func _ready() -> void:
	top_level = true
	z_index = -1
	visible = false


func is_active() -> bool:
	return _life > 0.0


func start(weapon: WeaponData, at: Vector2, radius: float, damage: float, power: float) -> void:
	_weapon = weapon
	global_position = at
	_radius = radius
	_damage = damage
	_power = power
	_duration = weapon.area_duration
	_life = _duration
	_tick = 0.0
	visible = true
	queue_redraw()


func stop() -> void:
	_life = 0.0
	visible = false


func _physics_process(delta: float) -> void:
	if _life <= 0.0:
		return
	_life -= delta
	_tick -= delta
	if _tick <= 0.0:
		_tick += _weapon.area_tick
		_hit_enemies()
	if _life <= 0.0:
		stop()
	else:
		queue_redraw()


func _hit_enemies() -> void:
	var origin: Vector2 = global_position
	var enemies: Array[Node2D] = Weapon.active_enemies()
	for i: int in range(enemies.size() - 1, -1, -1):
		# Un coup peut vider le pool (mort d'un boss en fin de vague) : on revérifie l'indice.
		if i >= enemies.size():
			continue
		var enemy: Enemy = enemies[i] as Enemy
		if not enemy.is_targetable():
			continue
		var reach: float = _radius + enemy.radius
		if origin.distance_squared_to(enemy.global_position) <= reach * reach:
			Weapon.strike(enemy, _damage, Vector2.ZERO, _weapon, _power)


func _draw() -> void:
	var t: float = clampf(_life / _duration, 0.0, 1.0)
	# Apparition rapide puis rétrécissement en fin de vie.
	var scale_factor: float = minf(1.0, (1.0 - t) * 8.0) * lerpf(0.7, 1.0, minf(1.0, t * 3.0))
	var fill: Color = _weapon.color
	fill.a = 0.32
	draw_circle(Vector2.ZERO, _radius * scale_factor, fill)
	var edge: Color = _weapon.color.lightened(0.3)
	edge.a = 0.7
	draw_arc(Vector2.ZERO, _radius * scale_factor, 0.0, TAU, 32, edge, 2.5)
