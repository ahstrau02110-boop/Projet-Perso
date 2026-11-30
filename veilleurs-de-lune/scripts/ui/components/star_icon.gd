class_name StarIcon
extends Control
## Étoile dessinée (pleine or ou vide gravée).

var filled := true


func _draw() -> void:
	var c := size / 2
	var r := minf(size.x, size.y) * 0.48
	var pts := PackedVector2Array()
	for i in 10:
		var a := -PI / 2 + i * PI / 5
		var rr := r if i % 2 == 0 else r * 0.45
		pts.append(c + Vector2(cos(a), sin(a)) * rr)
	if filled:
		draw_colored_polygon(pts, Palette.GOLD)
	else:
		draw_colored_polygon(pts, Color(Palette.INDIGO, 0.9))
	pts.append(pts[0])
	draw_polyline(pts, Palette.GOLD_DARK, 2.0, true)
