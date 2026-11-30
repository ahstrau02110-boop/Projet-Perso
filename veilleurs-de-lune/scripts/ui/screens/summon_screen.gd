class_name SummonScreen
extends BaseScreen
## Écran Invocation : bannières (vedette / standard), art, compteur de pity, x1 / x10,
## taux affichés (base + réels), historique, animation de tirage.

var banner_id := "featured_neree"
var _content: VBoxContainer
var _tabs: HBoxContainer
var _busy := false


static func make() -> SummonScreen:
	var s := SummonScreen.new()
	s.screen_id = &"summon"
	s.title_key = "screen.summon.title"
	s.empty_key = ""
	s.full_backdrop = true
	return s


func _ready() -> void:
	super._ready()
	_tabs = HBoxContainer.new()
	_tabs.alignment = BoxContainer.ALIGNMENT_CENTER
	_tabs.add_theme_constant_override("separation", 16)
	column.add_child(_tabs)
	_rebuild_tabs(true)
	_content = VBoxContainer.new()
	_content.size_flags_vertical = Control.SIZE_EXPAND_FILL
	_content.add_theme_constant_override("separation", 14)
	column.add_child(_content)
	EventBus.game_state_changed.connect(_refresh)
	_refresh()


## Onglets des bannières disponibles (la bannière novice disparaît une fois épuisée).
## `prefer_first` : sélectionne la première (novice en priorité).
func _rebuild_tabs(prefer_first: bool = false) -> void:
	for c in _tabs.get_children():
		c.queue_free()
	var ids := GachaService.new(GameData.loader).available_banners(SaveService.game())
	if prefer_first or not (banner_id in ids):
		banner_id = ids[0]
	for id in ids:
		var b := UiKit.button(GameData.loader.banners[id]["name_key"], func() -> void:
			banner_id = id
			_refresh(), id == banner_id, Vector2(0, 100))
		b.size_flags_horizontal = Control.SIZE_EXPAND_FILL
		if ids.size() > 2:
			b.add_theme_font_size_override("font_size", 28)
		b.set_meta("banner", id)
		_tabs.add_child(b)
	if not prefer_first:
		_refresh()


func _refresh() -> void:
	if not is_inside_tree():
		return
	for tab in _tabs.get_children():
		(tab as GameButton).theme_type_variation = &"Button" if tab.get_meta("banner") == banner_id else &"SecondaryButton"
	for c in _content.get_children():
		c.queue_free()
	var b: Dictionary = GameData.loader.banners[banner_id]
	var gs := SaveService.game()
	var svc := GachaService.new(GameData.loader)
	# art de bannière : splash + cristal
	var art := Control.new()
	art.custom_minimum_size = Vector2(0, 760)
	art.clip_contents = true
	_content.add_child(art)
	var splash := TextureRect.new()
	splash.texture = Assets.texture(b["art"])
	splash.expand_mode = TextureRect.EXPAND_IGNORE_SIZE
	splash.stretch_mode = TextureRect.STRETCH_KEEP_ASPECT_COVERED
	splash.set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
	splash.modulate = Color(1, 1, 1, 0.9)
	art.add_child(splash)
	var frame := GamePanel.new()
	frame.animate_in = false
	frame.set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
	frame.add_theme_stylebox_override("panel", _frame_only())
	art.add_child(frame)
	var info := VBoxContainer.new()
	info.set_anchors_and_offsets_preset(Control.PRESET_BOTTOM_WIDE)
	info.grow_vertical = Control.GROW_DIRECTION_BEGIN
	info.offset_bottom = -30
	info.offset_left = 40
	info.offset_right = -40
	art.add_child(info)
	var name_l := UiKit.label(b["name_key"], &"TitleLabel")
	info.add_child(name_l)
	var desc := UiKit.label(b["desc_key"], &"BodyLabel")
	desc.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	info.add_child(desc)
	if b["kind"] == "featured":
		var fl := UiKit.label("", &"HeaderLabel", false)
		fl.text = "%s : %s" % [tr("summon.featured"), tr(GameData.hero(b["featured"]).name_key)]
		fl.add_theme_color_override("font_color", Palette.RARITY["legendary"])
		info.add_child(fl)
	var pity_l := UiKit.label("", &"CurrencyLabel", false)
	pity_l.text = tr("summon.pity") % svc.pulls_to_hard_pity(gs, banner_id)
	_content.add_child(pity_l)
	if b["kind"] == "featured" and bool(svc.pity(gs, banner_id)["guaranteed"]):
		var g := UiKit.label("summon.guaranteed", &"HintLabel")
		g.add_theme_color_override("font_color", Palette.GOLD)
		_content.add_child(g)
	var tools_row := HBoxContainer.new()
	tools_row.alignment = BoxContainer.ALIGNMENT_CENTER
	tools_row.add_theme_constant_override("separation", 16)
	tools_row.add_child(UiKit.button("summon.rates", func() -> void: RatesPopup.open(self, banner_id), false, Vector2(240, 90)))
	tools_row.add_child(UiKit.button("summon.history", func() -> void: HistoryPopup.open(self), false, Vector2(260, 90)))
	_content.add_child(tools_row)
	var row := HBoxContainer.new()
	row.alignment = BoxContainer.ALIGNMENT_CENTER
	row.add_theme_constant_override("separation", 24)
	for n in svc.allowed_counts(banner_id):
		var col := VBoxContainer.new()
		col.add_child(UiKit.cost_row(svc.cost(gs, banner_id, n), gs))
		var key := "summon.single" if n == 1 else "summon.multi"
		var btn := UiKit.button(key, func() -> void: _summon(n), n == 10, Vector2(400, 140))
		if n == 10:
			TutorialAnchor.mark(btn, "summon:multi")
		col.add_child(btn)
		row.add_child(col)
	if svc.pulls_left(gs, banner_id) > 0:
		var left := UiKit.label("", &"HintLabel", false)
		left.text = tr("summon.pulls_left") % svc.pulls_left(gs, banner_id)
		left.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
		_content.add_child(left)
	_content.add_child(row)


func _frame_only() -> StyleBoxTexture:
	var sb: StyleBoxTexture = get_theme_stylebox("panel", &"GoldPanel").duplicate()
	sb.draw_center = false
	return sb


func _summon(n: int) -> void:
	if _busy:
		return
	var now := int(BackendService.impl.server_time()["unix"])
	var svc := GachaService.new(GameData.loader)
	var gs := SaveService.game()
	var r: Dictionary
	var check := svc.can_summon(gs, banner_id, n)
	if check != GachaService.Err.OK:
		UiKit.toast(self, "summon.not_enough" if check == GachaService.Err.NOT_ENOUGH else "summon.limit")
		return
	if BackendService.is_configured():
		# en ligne : le serveur tire (pity et aléa côté serveur), le coût est débité ici
		_busy = true
		var srv: Dictionary = await BackendService.call_api("POST", "/v1/gacha/summon",
			{"banner": banner_id, "count": n, "paid": svc.payment(gs, banner_id, n), "owned": gs.heroes().keys()})
		_busy = false
		if not srv["ok"]:
			UiKit.toast(self, "summon.online_required" if String(srv["error"]) in ["offline", "network"] else "summon.limit")
			return
		r = svc.apply_server(SaveService.game(), banner_id, n, srv, now)
	else:
		r = svc.summon(gs, banner_id, n, now)
	if r["error"] != GachaService.Err.OK:
		UiKit.toast(self, "summon.not_enough" if r["error"] == GachaService.Err.NOT_ENOUGH else "summon.limit")
		return
	SaveService.commit()
	SaveService.save_now()
	Analytics.log_event("summon", {"banner": banner_id, "count": n})
	var anim := SummonAnimation.new()
	anim.results = r["results"]
	Onboarding.suspend(true)
	anim.tree_exited.connect(func() -> void:
		Onboarding.suspend(false)
		EventBus.tutorial_event.emit("summon_done")
		if is_inside_tree():
			_rebuild_tabs())
	get_tree().current_scene.add_child(anim)
