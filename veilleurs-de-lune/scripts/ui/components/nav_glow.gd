class_name NavGlow
extends Control
## Halo de l'onglet actif : ellipse violette/cyan + liseré or au sommet.


func _ready() -> void:
	mouse_filter = Control.MOUSE_FILTER_IGNORE


func _draw() -> void:
	var c := size / 2
	for i in range(10, 0, -1):
		var k := i / 10.0
		draw_set_transform(Vector2(c.x, c.y * 0.9), 0, Vector2(1.0, 0.75))
		draw_circle(Vector2.ZERO, size.x * 0.42 * k, Color(Palette.VIOLET.lerp(Palette.CYAN, 1.0 - k), 0.06))
	draw_set_transform(Vector2.ZERO)
	draw_line(Vector2(size.x * 0.2, 2), Vector2(size.x * 0.8, 2), Palette.GOLD, 6.0, true)


func _notification(what: int) -> void:
	if what == NOTIFICATION_RESIZED:
		queue_redraw()
