class_name GamePanel
extends PanelContainer
## Panneau à cadre doré gravé (UI-01). Apparition animée optionnelle.

@export var animate_in := true


func _ready() -> void:
	theme_type_variation = &"GoldPanel"
	if animate_in:
		modulate.a = 0.0
		resized.connect(func() -> void: pivot_offset = size / 2, CONNECT_ONE_SHOT)
		scale = Vector2(0.96, 0.96)
		var tw := create_tween().set_parallel().set_trans(Tween.TRANS_CUBIC).set_ease(Tween.EASE_OUT)
		tw.tween_property(self, "modulate:a", 1.0, 0.25)
		tw.tween_property(self, "scale", Vector2.ONE, 0.3)
