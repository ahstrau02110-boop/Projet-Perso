extends Node
## Autoload : préférences d'affichage et d'accessibilité appliquées en direct.
##  - text_scale (100/115/130 %) : tailles de police du thème mises à l'échelle ;
##  - reduce_motion : pas de secousses, ralentis, éclairs ni parallaxe animée ;
##  - battery_saver : 30 images/s au lieu de 60.

const THEME_PATH := "res://assets/ui/theme/game_theme.tres"

var reduce_motion := false
var _scale := 100
var _base: Theme


func _ready() -> void:
	EventBus.settings_changed.connect(apply)


func apply(settings: Dictionary) -> void:
	reduce_motion = bool(settings.get("reduce_motion", false))
	Engine.max_fps = 30 if bool(settings.get("battery_saver", false)) else 60
	var s := int(settings.get("text_scale", 100))
	if s != _scale:
		_scale = s
		_apply_text_scale()


func _apply_text_scale() -> void:
	if _base == null:
		_base = load(THEME_PATH) as Theme
	if _base == null:
		return
	var root := get_tree().root
	if _scale == 100:
		root.theme = null
		return
	var t := _base.duplicate() as Theme
	var k := _scale / 100.0
	for type in _base.get_font_size_type_list():
		for n in _base.get_font_size_list(type):
			t.set_font_size(n, type, roundi(_base.get_font_size(n, type) * k))
	if _base.has_default_font_size():
		t.default_font_size = roundi(_base.default_font_size * k)
	root.theme = t


## Raccourci pour les effets visuels : intensité nulle si l'animation est réduite.
func motion(amount: float) -> float:
	return 0.0 if reduce_motion else amount
