class_name HazardLayer
extends Node2D
## Attaques ennemies sans nœud par instance : projectiles, zones au sol annoncées, cônes de regard.
## Tout est en tableaux et testé contre la position du dragon (pas de physique).
## Accès statique ; sans calque dans la scène, les appels sont ignorés.

## Rayon de la hurtbox du dragon.
const PLAYER_RADIUS: float = 22.0
const MAX_PROJECTILES: int = 600

static var _instance: HazardLayer

var bounds: Rect2 = Rect2(-5000, -5000, 10000, 10000)

# Projectiles
var _p_pos: PackedVector2Array = []
var _p_vel: PackedVector2Array = []
var _p_radius: PackedFloat32Array = []
var _p_damage: PackedFloat32Array = []
var _p_life: PackedFloat32Array = []
var _p_color: PackedColorArray = []

# Zones au sol
var _z_pos: PackedVector2Array = []
var _z_radius: PackedFloat32Array = []
var _z_left: PackedFloat32Array = []
var _z_total: PackedFloat32Array = []
var _z_damage: PackedFloat32Array = []
var _z_color: PackedColorArray = []

# Cônes de regard
var _g_origin: PackedVector2Array = []
var _g_dir: PackedVector2Array = []
var _g_half: PackedFloat32Array = []
var _g_range: PackedFloat32Array = []
var _g_left: PackedFloat32Array = []
var _g_total: PackedFloat32Array = []
var _g_damage: PackedFloat32Array = []
var _g_slow: PackedFloat32Array = []
var _g_slow_time: PackedFloat32Array = []
var _g_color: PackedColorArray = []


func _enter_tree() -> void:
	_instance = self


func _exit_tree() -> void:
	if _instance == self:
		_instance = null


func _ready() -> void:
	Events.wave_ended.connect(func(_plan: WavePlan) -> void: clear())


static func instance() -> HazardLayer:
	return _instance


static func fire(at: Vector2, velocity: Vector2, radius: float, damage: float, life: float, color: Color) -> void:
	if _instance == null or _instance._p_pos.size() >= MAX_PROJECTILES:
		return
	_instance._p_pos.append(at)
	_instance._p_vel.append(velocity)
	_instance._p_radius.append(radius)
	_instance._p_damage.append(damage)
	_instance._p_life.append(life)
	_instance._p_color.append(color)


static func zone(at: Vector2, radius: float, delay: float, damage: float, color: Color) -> void:
	if _instance == null:
		return
	_instance._z_pos.append(at)
	_instance._z_radius.append(radius)
	_instance._z_left.append(delay)
	_instance._z_total.append(maxf(delay, 0.01))
	_instance._z_damage.append(damage)
	_instance._z_color.append(color)


static func gaze(origin: Vector2, direction: Vector2, angle_degrees: float, reach: float, delay: float,
		damage: float, slow: float, slow_time: float, color: Color) -> void:
	if _instance == null:
		return
	_instance._g_origin.append(origin)
	_instance._g_dir.append(direction)
	_instance._g_half.append(deg_to_rad(angle_degrees) * 0.5)
	_instance._g_range.append(reach)
	_instance._g_left.append(delay)
	_instance._g_total.append(maxf(delay, 0.01))
	_instance._g_damage.append(damage)
	_instance._g_slow.append(slow)
	_instance._g_slow_time.append(slow_time)
	_instance._g_color.append(color)


## Détruit les projectiles ennemis touchant un des cercles (boucliers) ; retourne le nombre détruit.
static func block_projectiles(centers: PackedVector2Array, radius: float, color: Color) -> int:
	if _instance == null:
		return 0
	var blocked: int = 0
	var layer: HazardLayer = _instance
	for i: int in range(layer._p_pos.size() - 1, -1, -1):
		for center: Vector2 in centers:
			var reach: float = radius + layer._p_radius[i]
			if layer._p_pos[i].distance_squared_to(center) <= reach * reach:
				FxLayer.burst(layer._p_pos[i], 18.0, color, 0.2)
				layer._remove_projectile(i)
				blocked += 1
				break
	return blocked


func projectile_count() -> int:
	return _p_pos.size()


func zone_count() -> int:
	return _z_pos.size()


func gaze_count() -> int:
	return _g_origin.size()


func clear() -> void:
	for i: int in range(_p_pos.size() - 1, -1, -1):
		_remove_projectile(i)
	for i: int in range(_z_pos.size() - 1, -1, -1):
		_remove_zone(i)
	for i: int in range(_g_origin.size() - 1, -1, -1):
		_remove_gaze(i)
	queue_redraw()


## Direction d'esquive conseillée en `at` (bots de test) : sortir des zones et cônes annoncés,
## s'écarter de la trajectoire des projectiles proches. Vecteur nul si aucun danger.
func avoidance(at: Vector2) -> Vector2:
	var push: Vector2 = Vector2.ZERO
	for i: int in _z_pos.size():
		var offset: Vector2 = at - _z_pos[i]
		var reach: float = _z_radius[i] + PLAYER_RADIUS + 20.0
		if offset.length_squared() < reach * reach:
			push += (offset if offset.length_squared() > 1.0 else Vector2.RIGHT).normalized() * 2.0
	for i: int in _p_pos.size():
		var offset: Vector2 = at - _p_pos[i]
		if offset.length_squared() > 200.0 * 200.0 or offset.dot(_p_vel[i]) <= 0.0:
			continue
		var side: Vector2 = _p_vel[i].orthogonal().normalized()
		push += side * signf(side.dot(offset) + 0.01)
	for i: int in _g_origin.size():
		var offset: Vector2 = at - _g_origin[i]
		var dist: float = offset.length()
		if dist <= _g_range[i] + PLAYER_RADIUS + 40.0 and offset.dot(_g_dir[i]) >= dist * cos(_g_half[i] + 0.2):
			var side: Vector2 = _g_dir[i].orthogonal()
			push += side * signf(side.dot(offset) + 0.01) * 2.0
	return push


func _physics_process(delta: float) -> void:
	if not GameState.is_running:
		return
	var player: Vector2 = GameState.player_position
	_update_projectiles(delta, player)
	_update_zones(delta, player)
	_update_gazes(delta, player)
	queue_redraw()


func _update_projectiles(delta: float, player: Vector2) -> void:
	for i: int in range(_p_pos.size() - 1, -1, -1):
		_p_pos[i] += _p_vel[i] * delta
		_p_life[i] -= delta
		var reach: float = _p_radius[i] + PLAYER_RADIUS
		if _p_pos[i].distance_squared_to(player) <= reach * reach:
			Events.player_hit.emit(_p_damage[i])
			_remove_projectile(i)
		elif _p_life[i] <= 0.0 or not bounds.has_point(_p_pos[i]):
			_remove_projectile(i)


func _update_zones(delta: float, player: Vector2) -> void:
	for i: int in range(_z_pos.size() - 1, -1, -1):
		_z_left[i] -= delta
		if _z_left[i] > 0.0:
			continue
		var reach: float = _z_radius[i] + PLAYER_RADIUS
		if _z_pos[i].distance_squared_to(player) <= reach * reach:
			Events.player_hit.emit(_z_damage[i])
		FxLayer.burst(_z_pos[i], _z_radius[i], _z_color[i], 0.3)
		_remove_zone(i)


func _update_gazes(delta: float, player: Vector2) -> void:
	for i: int in range(_g_origin.size() - 1, -1, -1):
		_g_left[i] -= delta
		if _g_left[i] > 0.0:
			continue
		var offset: Vector2 = player - _g_origin[i]
		var dist: float = offset.length()
		if dist <= _g_range[i] + PLAYER_RADIUS and (dist < 1.0 or offset.dot(_g_dir[i]) >= dist * cos(_g_half[i])):
			Events.player_hit.emit(_g_damage[i])
			Events.player_slowed.emit(_g_slow[i], _g_slow_time[i])
		_remove_gaze(i)


func _remove_projectile(i: int) -> void:
	_p_pos.remove_at(i)
	_p_vel.remove_at(i)
	_p_radius.remove_at(i)
	_p_damage.remove_at(i)
	_p_life.remove_at(i)
	_p_color.remove_at(i)


func _remove_zone(i: int) -> void:
	_z_pos.remove_at(i)
	_z_radius.remove_at(i)
	_z_left.remove_at(i)
	_z_total.remove_at(i)
	_z_damage.remove_at(i)
	_z_color.remove_at(i)


func _remove_gaze(i: int) -> void:
	_g_origin.remove_at(i)
	_g_dir.remove_at(i)
	_g_half.remove_at(i)
	_g_range.remove_at(i)
	_g_left.remove_at(i)
	_g_total.remove_at(i)
	_g_damage.remove_at(i)
	_g_slow.remove_at(i)
	_g_slow_time.remove_at(i)
	_g_color.remove_at(i)


func _draw() -> void:
	for i: int in _z_pos.size():
		var t: float = 1.0 - _z_left[i] / _z_total[i]
		var fill: Color = _z_color[i]
		fill.a = 0.15 + 0.15 * t
		draw_circle(_z_pos[i], _z_radius[i], fill)
		draw_circle(_z_pos[i], _z_radius[i] * t, Color(_z_color[i], 0.35))
		draw_arc(_z_pos[i], _z_radius[i], 0.0, TAU, 40, Color(_z_color[i].darkened(0.3), 0.9), 4.0)
	for i: int in _g_origin.size():
		var t: float = 1.0 - _g_left[i] / _g_total[i]
		var polygon: PackedVector2Array = [_g_origin[i]]
		var base: float = _g_dir[i].angle()
		for k: int in 13:
			var a: float = base - _g_half[i] + 2.0 * _g_half[i] * k / 12.0
			polygon.append(_g_origin[i] + Vector2.from_angle(a) * _g_range[i])
		draw_colored_polygon(polygon, Color(_g_color[i], 0.12 + 0.25 * t))
		draw_polyline(polygon + PackedVector2Array([_g_origin[i]]), Color(_g_color[i].darkened(0.2), 0.9), 4.0)
	for i: int in _p_pos.size():
		draw_circle(_p_pos[i], _p_radius[i] + 2.5, Color(0.48, 0.12, 0.17))
		draw_circle(_p_pos[i], _p_radius[i], _p_color[i])
