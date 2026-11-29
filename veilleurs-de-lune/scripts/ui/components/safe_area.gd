class_name SafeArea
extends MarginContainer
## Applique les marges de la zone sûre (encoche, barre de gestes) en coordonnées
## du viewport. `simulate_*` permet de tester une encoche sur desktop.

@export var apply_top := true
@export var apply_bottom := true
@export var extra := 0
@export var simulate_top_px := 0
@export var simulate_bottom_px := 0


func _ready() -> void:
	mouse_filter = Control.MOUSE_FILTER_IGNORE
	get_viewport().size_changed.connect(_update)
	_update()


func _update() -> void:
	var insets := SafeArea.compute_insets(get_viewport())
	var top := maxf(insets.position.y, simulate_top_px)
	var bottom := maxf(insets.size.y, simulate_bottom_px)
	add_theme_constant_override("margin_left", int(insets.position.x) + extra)
	add_theme_constant_override("margin_right", int(insets.size.x) + extra)
	add_theme_constant_override("margin_top", (int(top) + extra) if apply_top else 0)
	add_theme_constant_override("margin_bottom", (int(bottom) + extra) if apply_bottom else 0)


## Rect2(gauche, haut, droite, bas) en pixels du viewport.
static func compute_insets(vp: Viewport) -> Rect2:
	var win := DisplayServer.window_get_size()
	if win.x <= 0 or win.y <= 0:
		return Rect2()
	var safe := DisplayServer.get_display_safe_area()
	if safe.size.x <= 0 or safe.size.y <= 0:
		return Rect2()
	var vp_size := vp.get_visible_rect().size
	var k := vp_size / Vector2(win)
	var left := maxf(safe.position.x, 0) * k.x
	var top := maxf(safe.position.y, 0) * k.y
	var right := maxf(win.x - safe.end.x, 0) * k.x
	var bottom := maxf(win.y - safe.end.y, 0) * k.y
	return Rect2(left, top, right, bottom)
