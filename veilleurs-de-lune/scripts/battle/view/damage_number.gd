class_name DamageNumber
extends Label
## Chiffre flottant (police FONT-03) : normal, critique (gros, or, rebond), soin, texte.

static var _font: Font


static func spawn(parent: Node, at: Vector2, text_value: String, kind: String) -> DamageNumber:
	var n := DamageNumber.new()
	if _font == null:
		_font = Assets.font("FONT-03")
	n.text = text_value
	n.auto_translate_mode = Node.AUTO_TRANSLATE_MODE_DISABLED
	n.add_theme_font_override("font", _font)
	n.add_theme_constant_override("outline_size", 12)
	n.add_theme_color_override("font_outline_color", Color(0.03, 0.02, 0.08))
	var size := 54
	var col := Palette.ICE
	match kind:
		"crit":
			size = 86
			col = Palette.GOLD
		"heal":
			col = Color("#6CFFB0")
		"shield":
			col = Palette.CYAN
			size = 44
		"dot":
			size = 40
			col = Color("#FF9A7A")
		"miss", "info":
			size = 42
			col = Color(Palette.ICE, 0.85)
		"execute":
			size = 72
			col = Palette.PINK
	n.add_theme_font_size_override("font_size", size)
	n.add_theme_color_override("font_color", col)
	n.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	n.size = Vector2(400, size * 1.3)
	n.position = at - Vector2(200, size)
	n.pivot_offset = n.size / 2
	n.z_index = 100
	parent.add_child(n)
	n._animate(kind)
	return n


func _animate(kind: String) -> void:
	var drift := Vector2(randf_range(-30, 30), -110 if kind != "heal" else -90)
	var tw := create_tween().set_parallel()
	if kind in ["crit", "execute"]:
		scale = Vector2(0.3, 0.3)
		tw.tween_property(self, "scale", Vector2(1.25, 1.25), 0.12).set_trans(Tween.TRANS_BACK).set_ease(Tween.EASE_OUT)
		tw.chain().tween_property(self, "scale", Vector2.ONE, 0.12)
		tw = create_tween().set_parallel()
	else:
		scale = Vector2(0.7, 0.7)
		tw.tween_property(self, "scale", Vector2.ONE, 0.1)
	tw.tween_property(self, "position", position + drift, 0.9).set_trans(Tween.TRANS_CUBIC).set_ease(Tween.EASE_OUT)
	tw.tween_property(self, "modulate:a", 0.0, 0.35).set_delay(0.6)
	tw.chain().tween_callback(queue_free)
