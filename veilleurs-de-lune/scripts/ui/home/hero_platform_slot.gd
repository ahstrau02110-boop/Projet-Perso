class_name HeroPlatformSlot
extends Control
## Emplacement du héros sur la plateforme runique de BG-06 (vide en P0).
## Anneau runique pulsant + indication. Position relative au plan 6.

const REL_POS := Vector2(0.5, 0.79)   # centre de la plateforme dans BG-06

var _t := 0.0
var _hint: Label


func _ready() -> void:
	mouse_filter = Control.MOUSE_FILTER_IGNORE
	size = Vector2(560, 360)
	_hint = Label.new()
	_hint.theme_type_variation = &"HintLabel"
	_hint.text = "home.platform_hint"
	_hint.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	_hint.size = Vector2(size.x, 60)
	_hint.position = Vector2(0, size.y * 0.5 - 150)
	add_child(_hint)
	get_parent().resized.connect(_layout)
	_layout()


func _layout() -> void:
	var host := get_parent() as Control
	position = host.size * REL_POS - size / 2


func _process(delta: float) -> void:
	_t += delta
	_hint.modulate.a = 0.45 + 0.35 * sin(_t * 1.6)
	queue_redraw()


func _draw() -> void:
	var c := size / 2
	var pulse := 0.5 + 0.5 * sin(_t * 2.0)
	draw_set_transform(c, 0, Vector2(1.0, 0.3))
	for i in 3:
		var r := 150.0 + i * 26 + pulse * 10
		draw_arc(Vector2.ZERO, r, 0, TAU, 64, Color(Palette.CYAN, 0.35 - i * 0.1), 4.0, true)
	draw_arc(Vector2.ZERO, 120.0, _t, _t + PI * 1.2, 48, Color(Palette.GOLD, 0.6), 5.0, true)
	draw_set_transform(Vector2.ZERO)
