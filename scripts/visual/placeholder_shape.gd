@tool
class_name PlaceholderShape
extends Node2D
## Forme colorée provisoire, remplacée par un Sprite2D quand les assets existent.

enum Kind { CIRCLE, DIAMOND, TRIANGLE, SQUARE }

@export var kind: Kind = Kind.CIRCLE:
	set(value):
		kind = value
		queue_redraw()
@export var radius: float = 16.0:
	set(value):
		radius = value
		queue_redraw()
@export var color: Color = Color.WHITE:
	set(value):
		color = value
		queue_redraw()
@export var outline: float = 3.0:
	set(value):
		outline = value
		queue_redraw()


func _draw() -> void:
	if outline > 0.0:
		_draw_kind(radius, color.darkened(0.45))
	_draw_kind(radius - outline, color)


func _draw_kind(r: float, c: Color) -> void:
	match kind:
		Kind.CIRCLE:
			draw_circle(Vector2.ZERO, r, c)
		Kind.DIAMOND:
			draw_colored_polygon(PackedVector2Array([Vector2(0, -r), Vector2(r * 0.75, 0), Vector2(0, r), Vector2(-r * 0.75, 0)]), c)
		Kind.TRIANGLE:
			draw_colored_polygon(PackedVector2Array([Vector2(r, 0), Vector2(-r * 0.6, -r * 0.8), Vector2(-r * 0.6, r * 0.8)]), c)
		Kind.SQUARE:
			draw_rect(Rect2(-r, -r, r * 2.0, r * 2.0), c)
