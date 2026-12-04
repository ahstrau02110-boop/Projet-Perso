class_name FxLayer
extends Node2D
## Effets éphémères (explosions, impacts, réactions) dessinés en un seul _draw.
## Accès statique `FxLayer.burst(...)` : sans calque dans la scène (tests), l'appel est ignoré.

const MAX_BURSTS: int = 96

static var _instance: FxLayer

var _centers: PackedVector2Array = []
var _radii: PackedFloat32Array = []
var _colors: PackedColorArray = []
var _life: PackedFloat32Array = []
var _duration: PackedFloat32Array = []


func _enter_tree() -> void:
	_instance = self
	z_index = -1


func _exit_tree() -> void:
	if _instance == self:
		_instance = null


## Disque qui s'étend puis s'estompe.
static func burst(at: Vector2, radius: float, color: Color, duration: float = 0.3) -> void:
	if _instance == null:
		return
	_instance._add(at, radius, color, duration)


func _add(at: Vector2, radius: float, color: Color, duration: float) -> void:
	if _centers.size() >= MAX_BURSTS:
		_remove(0)
	_centers.append(at)
	_radii.append(radius)
	_colors.append(color)
	_life.append(duration)
	_duration.append(duration)
	queue_redraw()


func _process(delta: float) -> void:
	if _centers.is_empty():
		return
	for i: int in range(_life.size() - 1, -1, -1):
		_life[i] -= delta
		if _life[i] <= 0.0:
			_remove(i)
	queue_redraw()


func _remove(index: int) -> void:
	_centers.remove_at(index)
	_radii.remove_at(index)
	_colors.remove_at(index)
	_life.remove_at(index)
	_duration.remove_at(index)


func _draw() -> void:
	for i: int in _centers.size():
		var t: float = _life[i] / _duration[i]
		var r: float = _radii[i] * lerpf(1.0, 0.55, t * t)
		var fill: Color = _colors[i]
		fill.a = 0.45 * t
		draw_circle(_centers[i], r, fill)
		var edge: Color = _colors[i].lightened(0.4)
		edge.a = 0.9 * t
		draw_arc(_centers[i], r, 0.0, TAU, 32, edge, 4.0)
