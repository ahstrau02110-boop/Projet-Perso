extends Node2D
## Ombre portée elliptique sous l'unité.


func _draw() -> void:
	draw_set_transform(Vector2.ZERO, 0, Vector2(1.0, 0.28))
	for i in 6:
		draw_circle(Vector2.ZERO, 90.0 - i * 12.0, Color(0, 0, 0.05, 0.08))
