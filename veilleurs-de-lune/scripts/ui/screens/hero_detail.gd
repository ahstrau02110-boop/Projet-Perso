class_name HeroDetail
extends Control
## Fiche héros : portrait, niveau (essence + or), étoiles (fragments), éveil,
## statistiques, 4 emplacements d'équipement, compétences.

const SHOWN_STATS := ["hp", "atk", "def", "spd", "crit_rate", "crit_dmg"]
const PERMILLE_STATS := ["crit_rate", "crit_dmg", "dmg_reduction", "dmg_bonus", "evasion", "accuracy"]

var hero_id: String
var _body: VBoxContainer
var _prog: HeroProgression


func _ready() -> void:
	_prog = HeroProgression.new(GameData.loader)
	set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
	var bd := ColorRect.new()
	bd.color = Color(Palette.NIGHT, 0.96)
	bd.set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
	add_child(bd)
	var safe := SafeArea.new()
	safe.set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
	add_child(safe)
	var m := MarginContainer.new()
	for side in ["left", "right"]:
		m.add_theme_constant_override("margin_" + side, 36)
	m.add_theme_constant_override("margin_top", 130)
	m.add_theme_constant_override("margin_bottom", 230)
	safe.add_child(m)
	var scroll := ScrollContainer.new()
	scroll.horizontal_scroll_mode = ScrollContainer.SCROLL_MODE_DISABLED
	m.add_child(scroll)
	_body = VBoxContainer.new()
	_body.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	_body.add_theme_constant_override("separation", 18)
	scroll.add_child(_body)
	EventBus.game_state_changed.connect(_build)
	_build()
	modulate.a = 0.0
	position.x = 80
	var tw := create_tween().set_parallel().set_trans(Tween.TRANS_CUBIC).set_ease(Tween.EASE_OUT)
	tw.tween_property(self, "modulate:a", 1.0, 0.25)
	tw.tween_property(self, "position:x", 0.0, 0.25)


func _close() -> void:
	var tw := create_tween().set_parallel()
	tw.tween_property(self, "modulate:a", 0.0, 0.2)
	tw.tween_property(self, "position:x", 80.0, 0.2)
	tw.chain().tween_callback(queue_free)


func _build() -> void:
	if not is_inside_tree():
		return
	for c in _body.get_children():
		c.queue_free()
	var gs := SaveService.game()
	var hd: HeroDef = GameData.hero(hero_id)
	var h := gs.hero(hero_id)
	var stats := _prog.final_stats(gs, hero_id)
	# en-tête : retour + nom
	var head := HBoxContainer.new()
	head.add_child(UiKit.button("battle.back", _close, false, Vector2(170, 90)))
	var names := VBoxContainer.new()
	names.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	var n := UiKit.label(hd.name_key, &"TitleLabel")
	n.horizontal_alignment = HORIZONTAL_ALIGNMENT_RIGHT
	names.add_child(n)
	var sub := UiKit.label("", &"HintLabel", false)
	sub.text = "%s · %s · %s" % [tr(hd.title_key), tr("faction." + hd.faction), tr("role." + hd.role)]
	sub.horizontal_alignment = HORIZONTAL_ALIGNMENT_RIGHT
	names.add_child(sub)
	head.add_child(names)
	_body.add_child(head)
	# portrait + étoiles + puissance
	var top := HBoxContainer.new()
	top.add_theme_constant_override("separation", 24)
	var art := Control.new()
	art.custom_minimum_size = Vector2(380, 540)
	var splash := TextureRect.new()
	splash.texture = Assets.texture(hd.assets["splash"])
	splash.expand_mode = TextureRect.EXPAND_IGNORE_SIZE
	splash.stretch_mode = TextureRect.STRETCH_KEEP_ASPECT_COVERED
	splash.size = Vector2(380, 540)
	art.add_child(splash)
	var frame := RarityFrame.new()
	frame.rarity = hd.rarity
	frame.size = Vector2(380, 540)
	art.add_child(frame)
	top.add_child(art)
	var right := VBoxContainer.new()
	right.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	right.add_theme_constant_override("separation", 14)
	top.add_child(right)
	var pw := UiKit.label("", &"HeaderLabel", false)
	pw.text = tr("heroes.power") % NumberFormat.compact(HeroProgression.power(stats))
	right.add_child(pw)
	right.add_child(_level_block(gs, h))
	right.add_child(_star_block(gs, h))
	right.add_child(_awaken_block(gs, h))
	_body.add_child(top)
	_body.add_child(_section("heroes.stats"))
	_body.add_child(_stats_grid(stats))
	_body.add_child(_section("heroes.equipment"))
	_body.add_child(_equipment_row(gs, h))
	_body.add_child(_section("heroes.skills"))
	_body.add_child(_skills_row(hd))


func _section(key: String) -> Control:
	var v := VBoxContainer.new()
	var l := UiKit.label(key, &"HeaderLabel")
	l.add_theme_font_size_override("font_size", 40)
	v.add_child(l)
	var div := UiKit.icon(Assets.texture("UI-14"), 30)
	div.custom_minimum_size = Vector2(0, 30)
	div.stretch_mode = TextureRect.STRETCH_SCALE
	v.add_child(div)
	return v


func _level_block(gs: GameState, h: Dictionary) -> Control:
	var panel := GamePanel.new()
	panel.animate_in = false
	var v := VBoxContainer.new()
	panel.add_child(v)
	var l := UiKit.label("", &"CurrencyLabel", false)
	l.text = "%s  ·  %s" % [tr("heroes.level") % int(h["level"]), tr("heroes.cap") % _prog.level_cap(h)]
	v.add_child(l)
	if int(h["level"]) >= _prog.level_cap(h):
		v.add_child(UiKit.label("heroes.maxed", &"HintLabel"))
		return panel
	v.add_child(UiKit.cost_row(_prog.level_cost(int(h["level"])), gs))
	var row := HBoxContainer.new()
	row.add_child(TutorialAnchor.mark(UiKit.button("heroes.level_up", func() -> void:
		var ok := _prog.level_up(SaveService.game(), hero_id) == HeroProgression.Err.OK
		_act(ok)
		if ok:
			EventBus.tutorial_event.emit("hero_leveled"), true, Vector2(250, 100)), "hero:level_up"))
	row.add_child(UiKit.button("heroes.level_up_max", func() -> void: _act(_prog.level_up_max(SaveService.game(), hero_id) > 0), false, Vector2(230, 100)))
	v.add_child(row)
	return panel


func _star_block(gs: GameState, h: Dictionary) -> Control:
	var panel := GamePanel.new()
	panel.animate_in = false
	var v := VBoxContainer.new()
	panel.add_child(v)
	var max_stars := int(GameData.loader.progression["stars"]["max"])
	v.add_child(UiKit.stars(int(h["stars"]), max_stars, 40))
	if int(h["stars"]) >= max_stars:
		v.add_child(UiKit.label("heroes.maxed", &"HintLabel"))
		return panel
	var need := _prog.star_cost(int(h["stars"]))
	var have := gs.balance(_prog.shard_id(hero_id))
	var sl := UiKit.label("", &"HintLabel", false)
	sl.text = tr("heroes.shards") % [have, need]
	v.add_child(sl)
	var b := UiKit.button("heroes.star_up", func() -> void: _act(_prog.star_up(SaveService.game(), hero_id) == HeroProgression.Err.OK), have >= need, Vector2(250, 96))
	v.add_child(b)
	return panel


func _awaken_block(gs: GameState, h: Dictionary) -> Control:
	var panel := GamePanel.new()
	panel.animate_in = false
	var v := VBoxContainer.new()
	panel.add_child(v)
	var cfg: Dictionary = GameData.loader.progression["awaken"]
	var l := UiKit.label("", &"CurrencyLabel", false)
	l.text = tr("heroes.awaken_level") % [int(h["awaken"]), int(cfg["max"])]
	v.add_child(l)
	if int(h["awaken"]) >= int(cfg["max"]):
		v.add_child(UiKit.label("heroes.maxed", &"HintLabel"))
	elif int(h["stars"]) < int(cfg["requires_stars"]):
		var r := UiKit.label("", &"HintLabel", false)
		r.text = tr("heroes.requires_stars") % int(cfg["requires_stars"])
		v.add_child(r)
	else:
		v.add_child(UiKit.cost_row(_prog.awaken_cost(h), gs))
		v.add_child(UiKit.button("heroes.awaken", func() -> void: _act(_prog.awaken(SaveService.game(), hero_id) == HeroProgression.Err.OK), true, Vector2(250, 96)))
	return panel


func _stats_grid(stats: Dictionary) -> Control:
	var g := GridContainer.new()
	g.columns = 2
	g.add_theme_constant_override("h_separation", 40)
	for k in SHOWN_STATS:
		var row := HBoxContainer.new()
		row.size_flags_horizontal = Control.SIZE_EXPAND_FILL
		var name_l := UiKit.label("stat." + k, &"BodyLabel")
		name_l.size_flags_horizontal = Control.SIZE_EXPAND_FILL
		row.add_child(name_l)
		var v := UiKit.label("", &"CurrencyLabel", false)
		v.text = format_stat(k, int(stats.get(k, 0)))
		row.add_child(v)
		row.custom_minimum_size.x = 480
		g.add_child(row)
	return g


static func format_stat(k: String, v: int) -> String:
	if k in PERMILLE_STATS:
		return "%s %%" % String.num(v / 10.0, 1)
	return NumberFormat.compact(v)


func _equipment_row(gs: GameState, h: Dictionary) -> Control:
	var row := HBoxContainer.new()
	row.alignment = BoxContainer.ALIGNMENT_CENTER
	row.add_theme_constant_override("separation", 18)
	var eq := EquipmentSystem.new(GameData.loader)
	for slot in EquipmentSystem.SLOTS:
		var uid := int(h["equipment"][slot])
		var inst := gs.equipment_instance(uid) if uid > 0 else {}
		var tile := EquipTile.new()
		tile.slot = slot
		tile.instance = inst
		tile.pressed.connect(func() -> void: EquipPopup.open(self, hero_id, slot))
		row.add_child(tile)
	var mods := eq.set_mods(gs, hero_id)
	var col := VBoxContainer.new()
	col.add_child(row)
	if not mods.is_empty():
		var sl := UiKit.label("equip.set_bonus", &"HintLabel")
		sl.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
		col.add_child(sl)
	return col


func _skills_row(hd: HeroDef) -> Control:
	var row := HBoxContainer.new()
	row.alignment = BoxContainer.ALIGNMENT_CENTER
	row.add_theme_constant_override("separation", 20)
	for kind in ["basic", "active", "passive", "ultimate"]:
		var sk: SkillDef = GameData.skill(hd.skills[kind])
		var b := Button.new()
		b.theme_type_variation = &"FlatButton"
		b.custom_minimum_size = Vector2(200, 230)
		var v := VBoxContainer.new()
		v.mouse_filter = Control.MOUSE_FILTER_IGNORE
		v.set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
		v.add_child(UiKit.icon(Assets.texture(sk.icon), 150))
		var l := UiKit.label(sk.name_key, &"NavLabel")
		l.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
		l.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
		l.mouse_filter = Control.MOUSE_FILTER_IGNORE
		v.add_child(l)
		b.add_child(v)
		b.pressed.connect(func() -> void:
			var p := GamePopup.create(sk.name_key)
			var d := UiKit.label(sk.desc_key, &"BodyLabel")
			d.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
			d.custom_minimum_size.x = 760
			p.content.add_child(d)
			add_child(p))
		row.add_child(b)
	return row


## Après une action : succès → sauvegarde + rafraîchissement ; échec → message.
func _act(ok: bool) -> void:
	if ok:
		AudioService.play_sfx("ui_upgrade")
		Haptics.tap(18)
		SaveService.commit()
	else:
		UiKit.toast(self, "heroes.not_enough")
