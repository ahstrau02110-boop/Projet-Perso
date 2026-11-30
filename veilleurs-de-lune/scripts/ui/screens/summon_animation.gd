class_name SummonAnimation
extends Control
## Cinématique d'invocation : le cristal se charge, éclate à la couleur de la meilleure
## rareté obtenue (rayons dorés pour un légendaire), puis les cartes se retournent une à une.

const RADIAL := preload("res://assets/vfx/shaders/radial_burst.gdshader")
const ORDER := {"common": 0, "rare": 1, "epic": 2, "legendary": 3}

var results: Array[Dictionary] = []
var _crystal: TextureRect
var _cards: GridContainer
var _skip: GameButton
var _revealed := 0
var _done := false


func _ready() -> void:
	set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
	mouse_filter = Control.MOUSE_FILTER_STOP
	var bg := ColorRect.new()
	bg.color = Color(Palette.NIGHT, 0.97)
	bg.set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
	add_child(bg)
	_crystal = TextureRect.new()
	_crystal.texture = Assets.texture("UI-16")
	_crystal.expand_mode = TextureRect.EXPAND_IGNORE_SIZE
	_crystal.stretch_mode = TextureRect.STRETCH_KEEP_ASPECT_CENTERED
	_crystal.size = Vector2(420, 630)
	add_child(_crystal)
	_cards = GridContainer.new()
	_cards.columns = 5 if results.size() > 1 else 1
	_cards.add_theme_constant_override("h_separation", 12)
	_cards.add_theme_constant_override("v_separation", 18)
	add_child(_cards)
	_skip = UiKit.button("summon.skip", _skip_or_close, false, Vector2(300, 110))
	add_child(_skip)
	_layout()
	_play()


func _layout() -> void:
	var s := get_viewport_rect().size
	_crystal.position = Vector2(s.x / 2 - 210, s.y / 2 - 380)
	_crystal.pivot_offset = _crystal.size / 2
	_skip.position = Vector2(s.x / 2 - 150, s.y - 260)


func best_rarity() -> String:
	var best := "common"
	for r in results:
		if ORDER[r["rarity"]] > ORDER[best]:
			best = r["rarity"]
	return best


func _play() -> void:
	var best := best_rarity()
	var col: Color = Palette.RARITY[best]
	AudioService.play_sfx("summon_charge")
	var tw := create_tween()
	tw.tween_property(_crystal, "scale", Vector2(1.08, 1.08), 0.25).set_trans(Tween.TRANS_SINE)
	for i in 4:
		tw.tween_property(_crystal, "rotation", deg_to_rad(3 if i % 2 == 0 else -3), 0.06)
	tw.tween_property(_crystal, "rotation", 0.0, 0.06)
	tw.parallel().tween_property(_crystal, "modulate", col.lightened(0.5) * 1.6, 0.4)
	tw.tween_callback(func() -> void: _burst(col, best))
	tw.tween_property(_crystal, "modulate:a", 0.0, 0.2)
	tw.tween_interval(0.35 if best != "legendary" else 0.7)
	tw.tween_callback(_start_reveal)


func _burst(col: Color, best: String) -> void:
	AudioService.play_sfx("summon_burst_" + best)
	Haptics.tap(40 if best == "legendary" else 20)
	var s := Sprite2D.new()
	var tex := GradientTexture2D.new()
	tex.width = 256
	tex.height = 256
	s.texture = tex
	s.position = _crystal.position + _crystal.size / 2
	s.scale = Vector2.ONE * (1600.0 / 256.0)
	var m := ShaderMaterial.new()
	m.shader = RADIAL
	m.set_shader_parameter("color", col)
	s.material = m
	add_child(s)
	var tw := create_tween()
	tw.tween_method(func(v: float) -> void: m.set_shader_parameter("progress", v), 0.0, 1.0, 0.9 if best == "legendary" else 0.6)
	tw.tween_callback(s.queue_free)
	var flash := ColorRect.new()
	flash.color = Color(col, 0.0)
	flash.set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
	flash.mouse_filter = Control.MOUSE_FILTER_IGNORE
	add_child(flash)
	var tw2 := create_tween()
	# éclair plein écran atténué si les animations sont réduites (photosensibilité)
	tw2.tween_property(flash, "color:a", (0.55 if best == "legendary" else 0.3) * (0.25 if Prefs.reduce_motion else 1.0), 0.08)
	tw2.tween_property(flash, "color:a", 0.0, 0.5)
	tw2.tween_callback(flash.queue_free)


func _start_reveal() -> void:
	var s := get_viewport_rect().size
	for r in results:
		_cards.add_child(_make_card(r, results.size() == 1))
	await get_tree().process_frame
	_cards.position = Vector2((s.x - _cards.size.x) / 2, (s.y - _cards.size.y) / 2 - 80)
	_reveal_next()


func _reveal_next() -> void:
	if _revealed >= _cards.get_child_count():
		_done = true
		_skip.text = "summon.continue"
		return
	var card: Control = _cards.get_child(_revealed)
	_revealed += 1
	var r: Dictionary = results[_revealed - 1]
	card.pivot_offset = card.size / 2
	var tw := create_tween()
	tw.tween_property(card, "scale:x", 1.0, 0.16).from(0.0).set_trans(Tween.TRANS_BACK).set_ease(Tween.EASE_OUT)
	tw.parallel().tween_property(card, "modulate:a", 1.0, 0.1)
	var slow: bool = r["rarity"] == "legendary"
	tw.tween_interval(0.5 if slow else 0.12)
	tw.tween_callback(_reveal_next)
	if slow:
		AudioService.play_sfx("summon_legendary")


func _make_card(r: Dictionary, big: bool) -> Control:
	var hd: HeroDef = GameData.hero(r["hero"])
	var w := 380.0 if big else 190.0
	var h := 540.0 if big else 280.0
	var c := Control.new()
	c.custom_minimum_size = Vector2(w, h)
	c.modulate.a = 0.0
	var glow := ColorRect.new()
	glow.color = Color(Palette.RARITY[r["rarity"]], 0.35)
	glow.position = Vector2(-6, -6)
	glow.size = Vector2(w + 12, h + 12)
	c.add_child(glow)
	var art := TextureRect.new()
	art.texture = HeroCard._portrait(Assets.texture(hd.assets["splash"]))
	art.expand_mode = TextureRect.EXPAND_IGNORE_SIZE
	art.stretch_mode = TextureRect.STRETCH_KEEP_ASPECT_COVERED
	art.position = Vector2(w * 0.05, h * 0.04)
	art.size = Vector2(w * 0.9, h * 0.72)
	c.add_child(art)
	var frame := RarityFrame.new()
	frame.rarity = r["rarity"]
	frame.size = Vector2(w, h)
	c.add_child(frame)
	var n := UiKit.label(hd.name_key, &"HeaderLabel")
	n.add_theme_font_size_override("font_size", 40 if big else 24)
	n.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	n.position = Vector2(0, h * 0.76)
	n.size = Vector2(w, 50)
	c.add_child(n)
	var tag := UiKit.label("", &"HintLabel", false)
	tag.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	tag.add_theme_font_size_override("font_size", 30 if big else 20)
	tag.position = Vector2(0, h * 0.86)
	tag.size = Vector2(w, 40)
	if r["new"]:
		tag.text = tr("summon.new")
		tag.add_theme_color_override("font_color", Palette.GOLD)
	else:
		tag.text = tr("summon.duplicate") % int(r["shards"])
	c.add_child(tag)
	return c


func _skip_or_close() -> void:
	if not _done:
		# révèle tout d'un coup
		for i in range(_revealed, _cards.get_child_count()):
			var card: Control = _cards.get_child(i)
			card.modulate.a = 1.0
			card.scale = Vector2.ONE
		_revealed = _cards.get_child_count()
		_done = true
		_skip.text = "summon.continue"
		if _cards.get_child_count() == 0:
			_start_reveal()
		return
	var tw := create_tween()
	tw.tween_property(self, "modulate:a", 0.0, 0.2)
	tw.tween_callback(queue_free)
