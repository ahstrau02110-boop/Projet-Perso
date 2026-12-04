class_name OrbitWeapon
extends Weapon
## Objets en orbite autour du dragon (orbes, boucliers de pierre) : touchent les ennemis au contact,
## au plus une fois par `area_tick` et par ennemi. Option : détruisent les projectiles ennemis.

var _angle: float = 0.0
## id d'instance de l'ennemi -> temps restant avant de pouvoir le retoucher.
var _rehit: Dictionary = {}
var _orbs: PackedVector2Array = []
var _size: float = 12.0


func _ready() -> void:
	top_level = true
	Events.wave_ended.connect(func(_plan: WavePlan) -> void: _rehit.clear())


func _physics_process(delta: float) -> void:
	if data == null or not GameState.is_running:
		return
	var stats: Stats = GameState.stats
	var count: int = data.get_projectile_count(level)
	var distance: float = data.area_radius * sqrt(stats.get_value(Stat.RANGE))
	_size = data.projectile_radius
	_angle = wrapf(_angle + data.orbit_speed * stats.get_value(Stat.ATTACK_SPEED) * delta, 0.0, TAU)
	global_position = GameState.player_position
	_orbs.resize(count)
	for i: int in count:
		_orbs[i] = global_position + Vector2.from_angle(_angle + TAU * i / count) * distance
	_tick_rehit(delta)
	_hit_enemies(stats)
	if data.blocks_projectiles:
		_block_projectiles()
	queue_redraw()


func _tick_rehit(delta: float) -> void:
	if _rehit.is_empty():
		return
	for key: int in _rehit.keys():
		var left: float = _rehit[key] - delta
		if left <= 0.0:
			_rehit.erase(key)
		else:
			_rehit[key] = left


func _hit_enemies(stats: Stats) -> void:
	var enemies: Array[Node2D] = active_enemies()
	var power: float = status_power(stats)
	var interval: float = data.area_tick / maxf(0.1, stats.get_value(Stat.ATTACK_SPEED))
	for i: int in range(enemies.size() - 1, -1, -1):
		if i >= enemies.size():
			continue
		var enemy: Enemy = enemies[i] as Enemy
		if not enemy.is_targetable() or _rehit.has(enemy.get_instance_id()):
			continue
		for orb: Vector2 in _orbs:
			var reach: float = _size + enemy.radius
			var offset: Vector2 = enemy.global_position - orb
			if offset.length_squared() <= reach * reach:
				_rehit[enemy.get_instance_id()] = interval
				Weapon.strike(enemy, roll_damage(stats), (enemy.global_position - global_position).normalized() * data.knockback, data, power)
				break


func _block_projectiles() -> void:
	var pool: NodePool = PoolRegistry.get_pool(PoolRegistry.ENEMY_PROJECTILES)
	if pool == null:
		return
	for i: int in range(pool.active.size() - 1, -1, -1):
		var projectile: Node2D = pool.active[i]
		for orb: Vector2 in _orbs:
			if projectile.global_position.distance_squared_to(orb) <= (_size + 10.0) * (_size + 10.0):
				FxLayer.burst(projectile.global_position, 18.0, data.color, 0.2)
				pool.release(projectile)
				break


func orb_positions() -> PackedVector2Array:
	return _orbs


func _draw() -> void:
	if data == null:
		return
	for orb: Vector2 in _orbs:
		var local: Vector2 = orb - global_position
		draw_circle(local, _size, data.color.darkened(0.45))
		draw_circle(local, _size - 3.0, data.color)
		draw_circle(local + Vector2(-_size * 0.3, -_size * 0.3), _size * 0.3, Color(1, 1, 1, 0.5))
