class_name NavBar
extends PanelContainer
## Barre de navigation à onglets : icône actif/inactif (UI-04..08) + libellé.
## L'onglet sélectionné grossit avec un rebond et un halo glisse sous lui.

signal tab_selected(id: StringName, index: int)

## [{id, label_key, icon}] — fourni par l'écran principal.
var tabs: Array[Dictionary] = []
var selected := -1

var _buttons: Array[Button] = []
var _icons: Array[TextureRect] = []
var _labels: Array[Label] = []
var _glow: Control
var _row: HBoxContainer


func setup(tab_defs: Array[Dictionary], initial: int) -> void:
	tabs = tab_defs
	theme_type_variation = &"NavPanel"
	var holder := Control.new()
	holder.mouse_filter = Control.MOUSE_FILTER_IGNORE
	holder.custom_minimum_size.y = 190
	add_child(holder)
	_glow = NavGlow.new()
	holder.add_child(_glow)
	_row = HBoxContainer.new()
	_row.set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
	_row.add_theme_constant_override("separation", 0)
	_row.mouse_filter = Control.MOUSE_FILTER_IGNORE
	holder.add_child(_row)
	for i in tabs.size():
		var b := Button.new()
		b.theme_type_variation = &"FlatButton"
		b.size_flags_horizontal = Control.SIZE_EXPAND_FILL
		b.focus_mode = Control.FOCUS_NONE
		b.pressed.connect(select.bind(i))
		_row.add_child(b)
		var box := VBoxContainer.new()
		box.set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
		box.alignment = BoxContainer.ALIGNMENT_CENTER
		box.mouse_filter = Control.MOUSE_FILTER_IGNORE
		box.add_theme_constant_override("separation", 0)
		b.add_child(box)
		var icon := TextureRect.new()
		icon.custom_minimum_size = Vector2(120, 120)
		icon.expand_mode = TextureRect.EXPAND_IGNORE_SIZE
		icon.stretch_mode = TextureRect.STRETCH_KEEP_ASPECT_CENTERED
		icon.mouse_filter = Control.MOUSE_FILTER_IGNORE
		box.add_child(icon)
		var lbl := Label.new()
		lbl.theme_type_variation = &"NavLabel"
		lbl.text = tabs[i]["label_key"]
		lbl.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
		lbl.mouse_filter = Control.MOUSE_FILTER_IGNORE
		box.add_child(lbl)
		_buttons.append(b)
		_icons.append(icon)
		_labels.append(lbl)
	resized.connect(func() -> void: _move_glow(false))
	select(initial, false)


func select(index: int, animate: bool = true) -> void:
	if index == selected:
		return
	selected = index
	for i in tabs.size():
		var active := i == index
		_icons[i].texture = Assets.texture(tabs[i]["icon"], "active" if active else "inactive")
		_icons[i].pivot_offset = _icons[i].custom_minimum_size / 2
		_labels[i].add_theme_color_override("font_color", Palette.GOLD if active else Color(Palette.ICE, 0.55))
		var target := Vector2(1.18, 1.18) if active else Vector2.ONE
		if animate:
			var tw := create_tween().set_trans(Tween.TRANS_BACK).set_ease(Tween.EASE_OUT)
			tw.tween_property(_icons[i], "scale", target, 0.28)
		else:
			_icons[i].scale = target
	if animate:
		AudioService.play_sfx("ui_tab")
		Haptics.tap(8)
	_move_glow(animate)
	tab_selected.emit(tabs[index]["id"], index)


func _move_glow(animate: bool) -> void:
	if selected < 0 or _buttons.is_empty():
		return
	await get_tree().process_frame
	var b := _buttons[selected]
	var target := Vector2(b.position.x, 0)
	_glow.size = Vector2(b.size.x, _row.size.y)
	if animate:
		create_tween().set_trans(Tween.TRANS_CUBIC).set_ease(Tween.EASE_OUT).tween_property(_glow, "position", target, 0.25)
	else:
		_glow.position = target
