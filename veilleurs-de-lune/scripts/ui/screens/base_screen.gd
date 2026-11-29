class_name BaseScreen
extends Control
## Écran thémé générique (titre gravé, séparateur, panneau doré).
## Les écrans réels (P2+) étendent cette classe et remplissent `body`.

var screen_id: StringName
var title_key: String
var empty_key: String
var body: VBoxContainer
var full_backdrop := true
## colonne principale (titre, panneau) : permet d'ajouter un contenu en bas
var column: VBoxContainer


static func create(id: StringName, title: String, empty: String, backdrop: bool = true) -> BaseScreen:
	var s := BaseScreen.new()
	s.screen_id = id
	s.title_key = title
	s.empty_key = empty
	s.full_backdrop = backdrop
	return s


func _ready() -> void:
	set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
	mouse_filter = Control.MOUSE_FILTER_IGNORE
	if full_backdrop:
		var bd := ColorRect.new()
		bd.color = Color(Palette.NIGHT, 0.72)
		bd.set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
		bd.mouse_filter = Control.MOUSE_FILTER_STOP
		add_child(bd)
	var safe := SafeArea.new()
	safe.set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
	safe.apply_bottom = false
	add_child(safe)
	var pad := MarginContainer.new()
	pad.mouse_filter = Control.MOUSE_FILTER_IGNORE
	for side in ["left", "right"]:
		pad.add_theme_constant_override("margin_" + side, 48)
	pad.add_theme_constant_override("margin_top", 150)
	pad.add_theme_constant_override("margin_bottom", 250)
	safe.add_child(pad)
	var v := VBoxContainer.new()
	v.mouse_filter = Control.MOUSE_FILTER_IGNORE
	v.add_theme_constant_override("separation", 20)
	v.alignment = BoxContainer.ALIGNMENT_BEGIN if full_backdrop else BoxContainer.ALIGNMENT_END
	pad.add_child(v)
	column = v
	if full_backdrop:
		var title := Label.new()
		title.theme_type_variation = &"TitleLabel"
		title.text = title_key
		title.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
		v.add_child(title)
		var div := TextureRect.new()
		div.texture = Assets.texture("UI-14")
		div.custom_minimum_size = Vector2(0, 44)
		div.expand_mode = TextureRect.EXPAND_IGNORE_SIZE
		div.stretch_mode = TextureRect.STRETCH_KEEP_ASPECT_CENTERED
		v.add_child(div)
	else:
		var push := Control.new()
		push.mouse_filter = Control.MOUSE_FILTER_IGNORE
		push.size_flags_vertical = Control.SIZE_EXPAND_FILL
		v.add_child(push)
	if empty_key == "":
		return
	var panel := GamePanel.new()
	panel.size_flags_vertical = Control.SIZE_EXPAND_FILL if full_backdrop else Control.SIZE_SHRINK_END
	v.add_child(panel)
	body = VBoxContainer.new()
	body.alignment = BoxContainer.ALIGNMENT_CENTER
	panel.add_child(body)
	var empty := Label.new()
	empty.theme_type_variation = &"BodyLabel"
	empty.text = empty_key
	empty.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	empty.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	empty.custom_minimum_size = Vector2(700, 0)
	body.add_child(empty)
