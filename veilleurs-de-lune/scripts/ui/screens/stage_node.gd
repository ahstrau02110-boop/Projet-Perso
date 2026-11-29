class_name StageNode
extends Button
## Pastille d'étape sur le chemin de campagne (dessinée : pas de composant par défaut).

var stage_id := ""
var index := 1
var is_boss := false
var state := "locked"   # locked | open | cleared
var selected := false
var _t := 0.0


func _ready() -> void:
	theme_type_variation = &"FlatButton"
	focus_mode = Control.FOCUS_NONE
	custom_minimum_size = Vector2(86 if not is_boss else 104, 104)


func _process(delta: float) -> void:
	if selected:
		_t += delta
		queue_redraw()


func _draw() -> void:
	var c := size / 2
	var r := 34.0 if not is_boss else 44.0
	if selected:
		draw_circle(c, r + 10 + 3 * sin(_t * 4.0), Color(Palette.CYAN, 0.25))
	var fill := Palette.INDIGO
	var ring := Palette.GOLD_DARK
	match state:
		"cleared":
			fill = Palette.VIOLET.darkened(0.2)
			ring = Palette.GOLD
		"open":
			fill = Palette.INDIGO.lightened(0.15)
			ring = Palette.CYAN if selected else Palette.GOLD
	draw_circle(c, r, fill)
	draw_arc(c, r, 0, TAU, 48, ring, 4.0, true)
	var font := get_theme_default_font()
	var txt := str(index)
	var col := Palette.ICE if state != "locked" else Color(Palette.ICE, 0.35)
	if is_boss:
		# couronne de boss
		var pts := PackedVector2Array([c + Vector2(-20, -6), c + Vector2(-20, -24), c + Vector2(-8, -14), c + Vector2(0, -28),
			c + Vector2(8, -14), c + Vector2(20, -24), c + Vector2(20, -6)])
		draw_colored_polygon(pts, Palette.GOLD if state != "locked" else Color(Palette.GOLD, 0.35))
	var fs := 30
	var w := font.get_string_size(txt, HORIZONTAL_ALIGNMENT_CENTER, -1, fs).x
	draw_string(font, c + Vector2(-w / 2, 12 if not is_boss else 22), txt, HORIZONTAL_ALIGNMENT_CENTER, -1, fs, col)
	if state == "cleared":
		draw_line(c + Vector2(r * 0.4, r * 0.55), c + Vector2(r * 0.6, r * 0.8), Palette.GOLD, 4.0)
		draw_line(c + Vector2(r * 0.6, r * 0.8), c + Vector2(r * 1.0, r * 0.35), Palette.GOLD, 4.0)
