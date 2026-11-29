class_name StatBars
extends Node2D
## Barres au-dessus d'une unité : PV (avec traînée retardée), bouclier, énergie (équipe joueur).

const W := 150.0
const H := 14.0

var team := 0
var hp_ratio := 1.0
var trail_ratio := 1.0
var shield_ratio := 0.0
var energy_ratio := 0.0
var show_energy := true
var ult_ready := false
var _pulse := 0.0


func _process(delta: float) -> void:
	if trail_ratio > hp_ratio:
		trail_ratio = maxf(hp_ratio, trail_ratio - delta * 0.6)
	else:
		trail_ratio = hp_ratio
	_pulse += delta
	queue_redraw()


func _draw() -> void:
	var x := -W / 2
	draw_rect(Rect2(x - 3, -3, W + 6, H + 6), Color(Palette.NIGHT, 0.9))
	draw_rect(Rect2(x, 0, W * trail_ratio, H), Color(1, 1, 1, 0.75))
	var hp_col := Color("#4FE0A0") if team == 0 else Color("#FF5A7A")
	draw_rect(Rect2(x, 0, W * hp_ratio, H), hp_col)
	draw_rect(Rect2(x, 0, W * hp_ratio, H * 0.35), Color(1, 1, 1, 0.25))
	if shield_ratio > 0.0:
		draw_rect(Rect2(x, -6, W * minf(1.0, shield_ratio), 5), Palette.CYAN)
	draw_rect(Rect2(x - 3, -3, W + 6, H + 6), Palette.GOLD_DARK, false, 2.0)
	if show_energy:
		var ey := H + 5
		draw_rect(Rect2(x, ey, W, 7), Color(Palette.NIGHT, 0.9))
		var ec := Palette.VIOLET
		if ult_ready:
			ec = Palette.VIOLET.lerp(Palette.CYAN, 0.5 + 0.5 * sin(_pulse * 8.0))
		draw_rect(Rect2(x, ey, W * energy_ratio, 7), ec)
