class_name UltButton
extends Control
## Bouton d'ultime d'un héros : icône de l'ultime, anneau d'énergie, halo quand prêt.

signal requested(uid: int)

var uid: int
var hero_name_key: String
var icon: Texture2D
var energy := 0
var alive := true
var _t := 0.0


func _init() -> void:
	custom_minimum_size = Vector2(190, 230)
	mouse_filter = Control.MOUSE_FILTER_STOP


func _ready() -> void:
	var lbl := Label.new()
	lbl.theme_type_variation = &"NavLabel"
	lbl.text = hero_name_key
	lbl.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	lbl.position = Vector2(0, 186)
	lbl.size = Vector2(190, 40)
	lbl.mouse_filter = Control.MOUSE_FILTER_IGNORE
	add_child(lbl)
	pivot_offset = Vector2(95, 95)


func set_energy(v: int) -> void:
	var was_ready := energy >= 100
	energy = v
	if energy >= 100 and not was_ready:
		var tw := create_tween().set_trans(Tween.TRANS_BACK).set_ease(Tween.EASE_OUT)
		tw.tween_property(self, "scale", Vector2(1.15, 1.15), 0.12)
		tw.tween_property(self, "scale", Vector2.ONE, 0.2)
	queue_redraw()


func set_dead() -> void:
	alive = false
	modulate = Color(0.45, 0.45, 0.5, 0.7)
	queue_redraw()


func is_ready() -> bool:
	return alive and energy >= 100


func _process(delta: float) -> void:
	_t += delta
	if is_ready():
		queue_redraw()


func _gui_input(event: InputEvent) -> void:
	var pressed: bool = (event is InputEventMouseButton and event.pressed and event.button_index == MOUSE_BUTTON_LEFT) \
		or (event is InputEventScreenTouch and event.pressed)
	if pressed and is_ready():
		requested.emit(uid)
		Haptics.tap(20)
		AudioService.play_sfx("ui_ult")
		accept_event()


func _draw() -> void:
	var c := Vector2(95, 95)
	var r := 78.0
	if is_ready():
		for i in 6:
			draw_circle(c, r + 14 + i * 4, Color(Palette.CYAN.lerp(Palette.VIOLET, 0.5 + 0.5 * sin(_t * 5.0)), 0.07))
	draw_circle(c, r + 8, Palette.NIGHT)
	if icon:
		draw_texture_rect(icon, Rect2(c - Vector2(r, r) * 0.82, Vector2(r, r) * 1.64), false,
			Color.WHITE if is_ready() else Color(0.55, 0.55, 0.65))
	draw_arc(c, r + 4, 0, TAU, 64, Palette.INDIGO, 10.0, true)
	var frac := clampf(energy / 100.0, 0, 1)
	if frac > 0:
		draw_arc(c, r + 4, -PI / 2, -PI / 2 + TAU * frac, 64, Palette.GOLD if is_ready() else Palette.VIOLET, 10.0, true)
	draw_arc(c, r + 10, 0, TAU, 64, Palette.GOLD_DARK, 3.0, true)
