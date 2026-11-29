class_name GamePopup
extends Control
## Popup modale : voile sombre + cadre (UI-13) + titre + séparateur (UI-14) + fermeture.
## Usage : var p := GamePopup.create("popup.settings.title"); p.content.add_child(...); add_child(p)

signal closed

var title_key: String
var closable := true
var content: VBoxContainer
var _panel: PanelContainer
var _dim: ColorRect


static func create(key: String, can_close: bool = true) -> GamePopup:
	var p := GamePopup.new()
	p.title_key = key
	p.closable = can_close
	p._build()
	return p


func _build() -> void:
	set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
	mouse_filter = Control.MOUSE_FILTER_STOP
	_dim = ColorRect.new()
	_dim.color = Color(Palette.NIGHT, 0.75)
	_dim.set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
	_dim.gui_input.connect(func(e: InputEvent) -> void:
		if closable and (e is InputEventMouseButton and e.pressed or e is InputEventScreenTouch and e.pressed):
			close())
	add_child(_dim)
	var center := CenterContainer.new()
	center.set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
	center.mouse_filter = Control.MOUSE_FILTER_IGNORE
	add_child(center)
	_panel = PanelContainer.new()
	_panel.theme_type_variation = &"PopupFrame"
	_panel.custom_minimum_size = Vector2(880, 0)
	center.add_child(_panel)
	var v := VBoxContainer.new()
	v.add_theme_constant_override("separation", 24)
	_panel.add_child(v)
	var title := Label.new()
	title.theme_type_variation = &"HeaderLabel"
	title.text = title_key
	title.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	v.add_child(title)
	var div := TextureRect.new()
	div.texture = Assets.texture("UI-14")
	div.custom_minimum_size = Vector2(0, 40)
	div.expand_mode = TextureRect.EXPAND_IGNORE_SIZE
	div.stretch_mode = TextureRect.STRETCH_KEEP_ASPECT_CENTERED
	v.add_child(div)
	content = VBoxContainer.new()
	content.add_theme_constant_override("separation", 20)
	v.add_child(content)
	if not closable:
		return
	var close_btn := GameButton.new()
	close_btn.theme_type_variation = &"SecondaryButton"
	close_btn.text = "common.close"
	close_btn.custom_minimum_size = Vector2(360, 130)
	close_btn.size_flags_horizontal = Control.SIZE_SHRINK_CENTER
	close_btn.pressed.connect(close)
	v.add_child(close_btn)


func _ready() -> void:
	_dim.modulate.a = 0.0
	_panel.modulate.a = 0.0
	await get_tree().process_frame
	_panel.pivot_offset = _panel.size / 2
	_panel.scale = Vector2(0.85, 0.85)
	var tw := create_tween().set_parallel()
	tw.tween_property(_dim, "modulate:a", 1.0, 0.2)
	tw.tween_property(_panel, "modulate:a", 1.0, 0.18)
	tw.tween_property(_panel, "scale", Vector2.ONE, 0.32).set_trans(Tween.TRANS_BACK).set_ease(Tween.EASE_OUT)
	AudioService.play_sfx("ui_popup_open")


func close() -> void:
	mouse_filter = Control.MOUSE_FILTER_IGNORE
	var tw := create_tween().set_parallel()
	tw.tween_property(_dim, "modulate:a", 0.0, 0.18)
	tw.tween_property(_panel, "modulate:a", 0.0, 0.15)
	tw.tween_property(_panel, "scale", Vector2(0.9, 0.9), 0.15)
	tw.chain().tween_callback(func() -> void:
		closed.emit()
		queue_free())
