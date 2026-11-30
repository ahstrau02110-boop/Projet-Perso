class_name TutorialOverlay
extends CanvasLayer
## Overlay du guide : voile sombre découpé autour de l'élément ciblé (seul cliquable),
## anneau lumineux, main animée, bulle du guide. Étape « tap » : tout l'écran avance
## le tutoriel. Si l'élément n'est pas à l'écran, seule la bulle s'affiche (sans bloquer).

signal tapped
signal skip_requested

const DIM := Color(0.02, 0.02, 0.08, 0.72)
const PAD := 14.0

var step: Dictionary = {}

var _dims: Array[ColorRect] = []
var _ring: TutorialRing
var _hand: TextureRect
var _bubble: PanelContainer
var _text: Label
var _hint: Label
var _portrait: TextureRect
var _catcher: Button
var _skip: GameButton
var _hand_t := 0.0


func _ready() -> void:
	layer = 60
	for i in 4:
		var r := ColorRect.new()
		r.color = DIM
		r.mouse_filter = Control.MOUSE_FILTER_STOP
		add_child(r)
		_dims.append(r)
	_ring = TutorialRing.new()
	add_child(_ring)
	_catcher = Button.new()
	_catcher.flat = true
	_catcher.focus_mode = Control.FOCUS_NONE
	_catcher.add_theme_stylebox_override("normal", StyleBoxEmpty.new())
	_catcher.add_theme_stylebox_override("hover", StyleBoxEmpty.new())
	_catcher.add_theme_stylebox_override("pressed", StyleBoxEmpty.new())
	_catcher.set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
	_catcher.pressed.connect(func() -> void: tapped.emit())
	add_child(_catcher)
	_hand = TextureRect.new()
	_hand.texture = Assets.texture("UI-21")
	_hand.expand_mode = TextureRect.EXPAND_IGNORE_SIZE
	_hand.size = Vector2(150, 150)
	_hand.mouse_filter = Control.MOUSE_FILTER_IGNORE
	add_child(_hand)
	_build_bubble()
	_skip = GameButton.new()
	_skip.theme_type_variation = &"SecondaryButton"
	_skip.text = "tutorial.skip"
	_skip.custom_minimum_size = Vector2(230, 80)
	_skip.set_anchors_and_offsets_preset(Control.PRESET_TOP_RIGHT)
	_skip.offset_left = -260
	_skip.offset_top = 210
	_skip.offset_right = -30
	_skip.offset_bottom = 290
	_skip.pressed.connect(func() -> void: skip_requested.emit())
	add_child(_skip)


func _build_bubble() -> void:
	_bubble = PanelContainer.new()
	_bubble.theme_type_variation = &"GoldPanel"
	_bubble.mouse_filter = Control.MOUSE_FILTER_IGNORE
	_bubble.anchor_left = 0.0
	_bubble.anchor_right = 1.0
	_bubble.offset_left = 36
	_bubble.offset_right = -36
	add_child(_bubble)
	var row := HBoxContainer.new()
	row.add_theme_constant_override("separation", 22)
	row.mouse_filter = Control.MOUSE_FILTER_IGNORE
	_bubble.add_child(row)
	_portrait = TextureRect.new()
	_portrait.custom_minimum_size = Vector2(190, 250)
	_portrait.expand_mode = TextureRect.EXPAND_IGNORE_SIZE
	_portrait.stretch_mode = TextureRect.STRETCH_KEEP_ASPECT_COVERED
	_portrait.mouse_filter = Control.MOUSE_FILTER_IGNORE
	row.add_child(_portrait)
	var col := VBoxContainer.new()
	col.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	col.alignment = BoxContainer.ALIGNMENT_CENTER
	col.mouse_filter = Control.MOUSE_FILTER_IGNORE
	row.add_child(col)
	_text = UiKit.label("", &"BodyLabel")
	_text.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	_text.custom_minimum_size.x = 600
	col.add_child(_text)
	_hint = UiKit.label("tutorial.tap_hint", &"HintLabel")
	_hint.add_theme_color_override("font_color", Palette.CYAN)
	col.add_child(_hint)


func show_step(st: Dictionary) -> void:
	step = st
	_text.text = st.get("text_key", "")
	_portrait.texture = Assets.texture(st["speaker"]) if st.has("speaker") else null
	_portrait.visible = st.has("speaker")
	_hint.visible = st.get("advance", "") == "tap"
	_catcher.visible = st.get("advance", "") == "tap"
	_bubble.modulate.a = 0.0
	create_tween().tween_property(_bubble, "modulate:a", 1.0, 0.25)
	_layout()


func _process(delta: float) -> void:
	_hand_t += delta
	_layout()


func _layout() -> void:
	if step.is_empty():
		return
	var vp := get_viewport().get_visible_rect().size
	var target: Control = TutorialAnchor.find(get_tree(), step["anchor"]) if step.has("anchor") else null
	var tap_step: bool = step.get("advance", "") == "tap"
	var hole := Rect2()
	if target:
		hole = target.get_global_rect().grow(PAD)
	var dimmed := tap_step or target != null
	# voile : 4 bandes autour du trou (le trou laisse passer les appuis)
	var rects: Array[Rect2] = []
	if hole.size == Vector2.ZERO:
		rects = [Rect2(Vector2.ZERO, vp), Rect2(), Rect2(), Rect2()]
	else:
		rects = [Rect2(0, 0, vp.x, hole.position.y),
			Rect2(0, hole.end.y, vp.x, maxf(0, vp.y - hole.end.y)),
			Rect2(0, hole.position.y, maxf(0, hole.position.x), hole.size.y),
			Rect2(hole.end.x, hole.position.y, maxf(0, vp.x - hole.end.x), hole.size.y)]
	for i in 4:
		_dims[i].visible = dimmed
		_dims[i].position = rects[i].position
		_dims[i].size = rects[i].size
	_ring.visible = target != null
	_ring.rect = hole
	_ring.queue_redraw()
	_hand.visible = target != null and not tap_step
	if _hand.visible:
		var bob := sin(_hand_t * 6.0) * 18.0
		var below := hole.end.y + 170 < vp.y
		_hand.flip_v = not below
		_hand.position = Vector2(hole.get_center().x - 40, (hole.end.y - 10 + bob) if below else (hole.position.y - 140 - bob))
	# bulle : du côté opposé à la cible
	var h := _bubble.get_combined_minimum_size().y
	var top_side := target != null and hole.get_center().y > vp.y * 0.5
	_bubble.offset_top = 330.0 if top_side else vp.y - h - 330.0
	_bubble.offset_bottom = _bubble.offset_top + h
