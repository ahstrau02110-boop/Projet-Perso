class_name StrikeWeapon
extends Weapon
## Frappes retardées (météores, tonnerre) : marque le sol sous des ennemis, puis touche tout
## ce qui est dans `area_radius` après `strike_delay`. Première frappe sur la cible, les autres
## sur des ennemis au hasard à portée.

var _points: PackedVector2Array = []
var _timers: PackedFloat32Array = []
var _damage: PackedFloat32Array = []
var _radius: float = 60.0
var _power: float = 0.0
var _drawer: Node2D


func _ready() -> void:
	_drawer = Node2D.new()
	_drawer.top_level = true
	_drawer.z_index = -1
	_drawer.draw.connect(_draw_marks)
	add_child(_drawer)
	Events.wave_ended.connect(func(_plan: WavePlan) -> void: _clear())


func _attack(target: Enemy, reach: float, stats: Stats) -> void:
	_radius = data.area_radius * sqrt(stats.get_value(Stat.RANGE))
	_power = status_power(stats)
	var count: int = data.get_projectile_count(level)
	_mark(target.global_position, stats)
	if count <= 1:
		return
	var candidates: Array[Enemy] = []
	for node: Node2D in active_enemies():
		var enemy: Enemy = node as Enemy
		if enemy != target and enemy.is_targetable() and global_position.distance_squared_to(enemy.global_position) <= reach * reach:
			candidates.append(enemy)
	for i: int in count - 1:
		if candidates.is_empty():
			_mark(target.global_position + Vector2.from_angle(randf() * TAU) * _radius * 1.5, stats)
		else:
			var picked: Enemy = candidates.pop_at(randi() % candidates.size())
			_mark(picked.global_position, stats)


func _mark(at: Vector2, stats: Stats) -> void:
	_points.append(at)
	_timers.append(data.strike_delay)
	_damage.append(roll_damage(stats))


func pending_strikes() -> int:
	return _points.size()


func _physics_process(delta: float) -> void:
	super(delta)
	if _points.is_empty():
		return
	for i: int in range(_points.size() - 1, -1, -1):
		_timers[i] -= delta
		if _timers[i] <= 0.0:
			var at: Vector2 = _points[i]
			var damage: float = _damage[i]
			_points.remove_at(i)
			_timers.remove_at(i)
			_damage.remove_at(i)
			_impact(at, damage)
	_drawer.queue_redraw()


func _impact(at: Vector2, damage: float) -> void:
	var enemies: Array[Node2D] = active_enemies()
	for i: int in range(enemies.size() - 1, -1, -1):
		if i >= enemies.size():
			continue
		var enemy: Enemy = enemies[i] as Enemy
		if not enemy.is_targetable():
			continue
		var offset: Vector2 = enemy.global_position - at
		var reach: float = _radius + enemy.radius
		if offset.length_squared() <= reach * reach:
			Weapon.strike(enemy, damage, offset.normalized() * data.knockback, data, _power)
	FxLayer.burst(at, _radius, data.color, 0.35)


func _clear() -> void:
	_points.clear()
	_timers.clear()
	_damage.clear()
	if _drawer != null:
		_drawer.queue_redraw()


func _draw_marks() -> void:
	for i: int in _points.size():
		var t: float = clampf(1.0 - _timers[i] / maxf(data.strike_delay, 0.01), 0.0, 1.0)
		var fill: Color = data.color
		fill.a = 0.12 + 0.2 * t
		_drawer.draw_circle(_points[i], _radius, fill)
		var edge: Color = data.color.darkened(0.2)
		edge.a = 0.8
		_drawer.draw_arc(_points[i], _radius, 0.0, TAU, 32, edge, 3.0)
		_drawer.draw_circle(_points[i], _radius * t, Color(edge, 0.35))
