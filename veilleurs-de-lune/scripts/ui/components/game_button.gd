class_name GameButton
extends Button
## Bouton du jeu : 9-patch du thème + feedback « juicy » (écrasement, rebond,
## son, vibration). `text` doit être une clé de localisation.

@export var sfx_id: String = "ui_tap"
@export var press_scale: float = 0.93

var _tween: Tween


func _ready() -> void:
	focus_mode = Control.FOCUS_NONE
	button_down.connect(_on_down)
	button_up.connect(_on_up)
	resized.connect(_center_pivot)
	_center_pivot()


func _center_pivot() -> void:
	pivot_offset = size / 2


func _on_down() -> void:
	_animate(Vector2.ONE * press_scale, 0.06, Tween.TRANS_QUAD)
	AudioService.play_sfx(sfx_id, 0.05)
	Haptics.tap()


func _on_up() -> void:
	_animate(Vector2.ONE, 0.35, Tween.TRANS_ELASTIC)


func _animate(target: Vector2, duration: float, trans: Tween.TransitionType) -> void:
	if _tween:
		_tween.kill()
	_tween = create_tween().set_trans(trans).set_ease(Tween.EASE_OUT)
	_tween.tween_property(self, "scale", target, duration)
