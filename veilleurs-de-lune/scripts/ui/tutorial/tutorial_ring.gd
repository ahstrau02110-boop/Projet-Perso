class_name TutorialRing
extends Control
## Anneau lumineux pulsé autour de l'élément désigné par le guide.

var rect := Rect2()
var _t := 0.0


func _ready() -> void:
	mouse_filter = Control.MOUSE_FILTER_IGNORE
	set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)


func _process(delta: float) -> void:
	_t += delta
	queue_redraw()


func _draw() -> void:
	if rect.size == Vector2.ZERO:
		return
	var a := 0.55 + 0.45 * sin(_t * 4.0)
	for i in 3:
		var r := rect.grow(4.0 + i * 6.0)
		draw_rect(r, Color(Palette.CYAN, a * (0.9 - i * 0.28)), false, 5.0 - i)
