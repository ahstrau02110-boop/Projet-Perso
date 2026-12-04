class_name WeaponFx
extends Node2D
## Tracé éphémère d'une attaque (cône, arc, éclair), en coordonnées globales, qui s'estompe.

enum Shape { NONE, CONE, CHAIN, BEAM }

var _shape: Shape = Shape.NONE
var _color: Color = Color.WHITE
var _life: float = 0.0
var _duration: float = 0.2
var _origin: Vector2 = Vector2.ZERO
var _direction: Vector2 = Vector2.RIGHT
var _half_angle: float = 0.5
var _reach: float = 100.0
var _points: PackedVector2Array = []


func _ready() -> void:
	top_level = true
	global_position = Vector2.ZERO
	z_index = -1


func show_cone(origin: Vector2, direction: Vector2, angle_degrees: float, reach: float, color: Color, duration: float) -> void:
	_shape = Shape.CONE
	_origin = origin
	_direction = direction
	_half_angle = deg_to_rad(angle_degrees) * 0.5
	_reach = reach
	_start(color, duration)


func show_chain(points: PackedVector2Array, color: Color, duration: float) -> void:
	_shape = Shape.CHAIN
	_points = points
	_start(color, duration)


func show_beam(origin: Vector2, end: Vector2, width: float, color: Color, duration: float) -> void:
	_shape = Shape.BEAM
	_points = [origin, end]
	_reach = width
	_start(color, duration)


func _start(color: Color, duration: float) -> void:
	_color = color
	_duration = duration
	_life = duration
	visible = true
	queue_redraw()


func _process(delta: float) -> void:
	if _life <= 0.0:
		return
	_life -= delta
	if _life <= 0.0:
		visible = false
	queue_redraw()


func _draw() -> void:
	if _life <= 0.0:
		return
	var t: float = _life / _duration
	var color: Color = _color
	color.a = 0.55 * t
	match _shape:
		Shape.CONE:
			# Le cône « avance » un peu pendant qu'il s'estompe.
			var reach: float = _reach * lerpf(1.0, 0.75, t)
			var edge: Color = _color.lightened(0.4)
			edge.a = 0.8 * t
			if _half_angle >= PI - 0.01:
				# Cercle complet : un polygone centre + arc fermé ne se triangule pas.
				draw_circle(_origin, reach, color)
				draw_arc(_origin, reach, 0.0, TAU, 48, edge, 3.0)
				return
			var steps: int = maxi(4, ceili(_half_angle * 12.0))
			var polygon: PackedVector2Array = [_origin]
			var base: float = _direction.angle()
			for i: int in steps + 1:
				var a: float = base - _half_angle + 2.0 * _half_angle * float(i) / float(steps)
				polygon.append(_origin + Vector2.from_angle(a) * reach)
			draw_colored_polygon(polygon, color)
			draw_polyline(polygon.slice(1), edge, 3.0)
		Shape.CHAIN:
			var glow: Color = _color
			glow.a = 0.35 * t
			draw_polyline(_points, glow, 12.0)
			var core: Color = _color.lightened(0.6)
			core.a = t
			draw_polyline(_points, core, 3.0)
		Shape.BEAM:
			var glow: Color = _color
			glow.a = 0.4 * t
			draw_line(_points[0], _points[1], glow, _reach * 2.0)
			var core: Color = _color.lightened(0.7)
			core.a = 0.9 * t
			draw_line(_points[0], _points[1], core, maxf(3.0, _reach * 0.6))
