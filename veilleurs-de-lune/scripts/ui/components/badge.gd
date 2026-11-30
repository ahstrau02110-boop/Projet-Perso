class_name Badge
extends Control
## Pastille de notification (nombre de récompenses à réclamer).

var count := 0


static func create(n: int, pos: Vector2) -> Badge:
	var b := Badge.new()
	b.count = n
	b.position = pos
	b.size = Vector2(52, 52)
	b.mouse_filter = Control.MOUSE_FILTER_IGNORE
	return b


func _draw() -> void:
	draw_circle(size / 2, size.x / 2, Palette.PINK)
	draw_arc(size / 2, size.x / 2 - 1, 0, TAU, 32, Palette.NIGHT, 3.0)
	var font := get_theme_default_font()
	var txt := str(count) if count < 10 else "9+"
	var fs := 30
	var w := font.get_string_size(txt, HORIZONTAL_ALIGNMENT_CENTER, -1, fs).x
	draw_string(font, Vector2((size.x - w) / 2, size.y / 2 + fs * 0.36), txt, HORIZONTAL_ALIGNMENT_LEFT, -1, fs, Color.WHITE)
