class_name HeroCard
extends Button
## Carte de héros : cadre de rareté, portrait (splash), nom, niveau, étoiles, faction.

var hero_id: String


func _ready() -> void:
	theme_type_variation = &"FlatButton"
	focus_mode = Control.FOCUS_NONE
	custom_minimum_size = Vector2(300, 430)
	var hd: HeroDef = GameData.hero(hero_id)
	var owned := SaveService.game().has_hero(hero_id)
	var h: Dictionary = SaveService.game().hero(hero_id) if owned else {"level": 0, "stars": HeroProgression.new(GameData.loader).start_stars(hero_id)}
	var portrait := TextureRect.new()
	portrait.texture = _portrait(Assets.texture(hd.assets["splash"]))
	portrait.expand_mode = TextureRect.EXPAND_IGNORE_SIZE
	portrait.stretch_mode = TextureRect.STRETCH_KEEP_ASPECT_COVERED
	portrait.position = Vector2(16, 16)
	portrait.size = Vector2(268, 300)
	portrait.mouse_filter = Control.MOUSE_FILTER_IGNORE
	add_child(portrait)
	var frame := RarityFrame.new()
	frame.rarity = hd.rarity
	frame.position = Vector2.ZERO
	frame.size = Vector2(300, 430)
	add_child(frame)
	var name_l := UiKit.label(hd.name_key, &"HeaderLabel")
	name_l.add_theme_font_size_override("font_size", 34)
	name_l.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	name_l.position = Vector2(0, 318)
	name_l.size = Vector2(300, 46)
	name_l.mouse_filter = Control.MOUSE_FILTER_IGNORE
	add_child(name_l)
	var lvl := UiKit.label("", &"CurrencyLabel", false)
	lvl.text = tr("heroes.level") % int(h["level"]) if owned else tr("heroes.not_owned")
	lvl.position = Vector2(26, 22)
	lvl.size = Vector2(220, 40)
	lvl.clip_text = true
	lvl.mouse_filter = Control.MOUSE_FILTER_IGNORE
	add_child(lvl)
	# rareté aussi en toutes lettres (pas seulement par la couleur du cadre)
	var rar := UiKit.label("rarity.short." + hd.rarity, &"HintLabel")
	rar.add_theme_font_size_override("font_size", 22)
	rar.add_theme_color_override("font_color", Palette.RARITY[hd.rarity].lightened(0.35))
	rar.horizontal_alignment = HORIZONTAL_ALIGNMENT_RIGHT
	rar.position = Vector2(150, 288)
	rar.size = Vector2(124, 30)
	rar.mouse_filter = Control.MOUSE_FILTER_IGNORE
	add_child(rar)
	var st := UiKit.stars(int(h["stars"]), int(GameData.loader.progression["stars"]["max"]), 30)
	st.position = Vector2(55, 366)
	st.mouse_filter = Control.MOUSE_FILTER_IGNORE
	add_child(st)
	var dot := ColorRect.new()
	dot.color = GameData.faction_color(hd.faction)
	dot.position = Vector2(252, 26)
	dot.size = Vector2(24, 24)
	dot.mouse_filter = Control.MOUSE_FILTER_IGNORE
	add_child(dot)
	if not owned:
		portrait.modulate = Color(0.12, 0.12, 0.2)
		modulate = Color(0.75, 0.75, 0.85)
	pivot_offset = custom_minimum_size / 2
	button_down.connect(func() -> void: create_tween().tween_property(self, "scale", Vector2(0.96, 0.96), 0.06))
	button_up.connect(func() -> void: create_tween().tween_property(self, "scale", Vector2.ONE, 0.2).set_trans(Tween.TRANS_BACK))


## Haut du splash (visage/buste) pour le portrait de carte.
static func _portrait(tex: Texture2D) -> Texture2D:
	var a := AtlasTexture.new()
	a.atlas = tex
	var w := tex.get_width()
	var h := tex.get_height()
	a.region = Rect2(w * 0.1, h * 0.18, w * 0.8, h * 0.62)
	return a
