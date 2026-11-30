class_name ArenaScreen
extends ModeScreen
## Arène asynchrone : cote, rang, billets, adversaires, classement, journal, récompense
## du jour. La défense = l'équipe actuelle, envoyée au serveur à chaque ouverture.

var _busy := false
var _gen := 0


static func make() -> ArenaScreen:
	var s := ArenaScreen.new()
	s.screen_id = &"arena"
	s.title_key = "arena.title"
	return s


func _build_content() -> void:
	var loading := UiKit.label("social.loading", &"HintLabel")
	loading.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	content.add_child(loading)
	_load.call_deferred()


func _load() -> void:
	_gen += 1
	var gen := _gen
	var holder := VBoxContainer.new()
	content.add_child(holder)
	var ok: bool = await SocialGate.check(holder, refresh)
	if not is_inside_tree() or gen != _gen:
		return
	if not ok:
		_clear_loading()
		return
	var gs := SaveService.game()
	var team := TeamBuilder.team_from_state(GameData.loader, gs)
	var power := HeroProgression.new(GameData.loader).team_power(gs)
	await BackendService.call_api("PUT", "/v1/arena/defense", {"team": team, "power": power})
	var st: Dictionary = await BackendService.call_api("GET", "/v1/arena")
	var op: Dictionary = await BackendService.call_api("GET", "/v1/arena/opponents")
	if not is_inside_tree() or gen != _gen:
		return
	_clear_loading()
	if not st["ok"] or not op["ok"]:
		SocialGate._offline(content, "social.offline", refresh)
		return
	_header(st)
	_opponents(st, op["opponents"])


func _clear_loading() -> void:
	if is_inside_tree() and content.get_child_count() > 0 and content.get_child(0) is Label:
		content.get_child(0).queue_free()


func _header(st: Dictionary) -> void:
	var v := panel()
	var row := HBoxContainer.new()
	row.add_theme_constant_override("separation", 20)
	v.add_child(row)
	row.add_child(UiKit.icon(Assets.texture("UI-25"), 150))
	var col := VBoxContainer.new()
	col.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	row.add_child(col)
	var rating := UiKit.label("", &"TitleLabel", false)
	rating.text = tr("arena.rating") % int(st["rating"])
	col.add_child(rating)
	var rank := UiKit.label("", &"CurrencyLabel", false)
	rank.text = tr("arena.rank") % int(st["rank"]) if int(st["rank"]) > 0 else tr("arena.unranked")
	col.add_child(rank)
	var info := UiKit.label("", &"HintLabel", false)
	info.text = tr("arena.record") % [int(st["wins"]), int(st["losses"]), int(st["tickets"]), int(st["daily_tickets"])]
	info.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	col.add_child(info)
	var def := UiKit.label("arena.defense_auto", &"HintLabel")
	def.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	v.add_child(def)
	var actions := HFlowContainer.new()
	actions.alignment = FlowContainer.ALIGNMENT_CENTER
	actions.add_theme_constant_override("h_separation", 14)
	actions.add_theme_constant_override("v_separation", 12)
	v.add_child(actions)
	actions.add_child(UiKit.button("arena.leaderboard", func() -> void: LeaderboardPopup.open(self, "arena"), false, Vector2(280, 96)))
	actions.add_child(UiKit.button("arena.log", func() -> void: _open_log(), false, Vector2(240, 96)))
	if not bool(st["reward_claimed"]) and int(st["rank"]) > 0:
		actions.add_child(UiKit.button("arena.claim", func() -> void: _claim(), true, Vector2(300, 96)))


func _opponents(st: Dictionary, list: Array) -> void:
	var v := panel()
	var head := HBoxContainer.new()
	v.add_child(head)
	var t := UiKit.label("arena.opponents", &"HeaderLabel")
	t.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	head.add_child(t)
	head.add_child(UiKit.button("shop.refresh", func() -> void: _refresh_opponents(), false, Vector2(240, 90)))
	for o in list:
		v.add_child(_opponent_row(o, int(st["tickets"]) > 0))
	if list.is_empty():
		v.add_child(UiKit.label("arena.no_opponent", &"HintLabel"))


func _opponent_row(o: Dictionary, can_fight: bool) -> Control:
	var p := PanelContainer.new()
	p.theme_type_variation = &"PillPanel"
	var h := HBoxContainer.new()
	h.add_theme_constant_override("separation", 14)
	p.add_child(h)
	var col := VBoxContainer.new()
	col.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	h.add_child(col)
	var name_l := UiKit.label("", &"HeaderLabel", false)
	name_l.text = String(o["name"])
	col.add_child(name_l)
	var stats := UiKit.label("", &"HintLabel", false)
	stats.text = "%s · %s" % [tr("arena.rating") % int(o["rating"]), tr("heroes.power") % NumberFormat.compact(int(o["power"]))]
	col.add_child(stats)
	var heroes := HBoxContainer.new()
	heroes.add_theme_constant_override("separation", 6)
	col.add_child(heroes)
	for u in o["team"]:
		var hd: HeroDef = GameData.hero(String(u["id"]))
		if hd:
			var ic := UiKit.icon(Assets.texture(hd.assets["splash"]), 64)
			ic.stretch_mode = TextureRect.STRETCH_KEEP_ASPECT_COVERED
			ic.tooltip_text = hd.name_key
			heroes.add_child(ic)
	var b := UiKit.button("arena.challenge", func() -> void: _challenge(o), true, Vector2(240, 110))
	b.disabled = not can_fight
	b.size_flags_vertical = Control.SIZE_SHRINK_CENTER
	h.add_child(b)
	return p


func _challenge(o: Dictionary) -> void:
	if _busy:
		return
	_busy = true
	var team := TeamBuilder.team_from_state(GameData.loader, SaveService.game())
	var f: Dictionary = await BackendService.call_api("POST", "/v1/arena/fight", {"opponent_id": o["id"], "team": team})
	_busy = false
	if not f["ok"]:
		_show_error(String(f["error"]))
		return
	Session.start_arena(f, team)


func _refresh_opponents() -> void:
	var r: Dictionary = await BackendService.call_api("GET", "/v1/arena/opponents?refresh=1")
	if not r["ok"]:
		_show_error(String(r["error"]))
		return
	refresh()


func _claim() -> void:
	var r: Dictionary = await BackendService.call_api("POST", "/v1/arena/claim")
	if not r["ok"]:
		_show_error(String(r["error"]))
		return
	var granted := Rewards.grant(GameData.loader, SaveService.game(), r["rewards"], "arena_daily")
	SaveService.commit()
	RewardPopup.open(self, "arena.claim", granted)
	refresh()


func _open_log() -> void:
	var r: Dictionary = await BackendService.call_api("GET", "/v1/arena/log")
	var p := GamePopup.create("arena.log")
	if not r["ok"] or (r["entries"] as Array).is_empty():
		p.content.add_child(UiKit.label("arena.log_empty", &"HintLabel"))
	else:
		for e in r["entries"]:
			var l := UiKit.label("", &"BodyLabel", false)
			var key := ("arena.log_attack_" if e["attack"] else "arena.log_defense_") + ("won" if e["won"] else "lost")
			l.text = tr(key) % [String(e["opponent"]), ("+%d" % e["delta"]) if int(e["delta"]) >= 0 else str(e["delta"])]
			l.add_theme_color_override("font_color", Palette.CYAN if e["won"] else Palette.PINK)
			p.content.add_child(l)
	add_child(p)


func _show_error(code: String) -> void:
	var p := GamePopup.create("social.error_title")
	var l := UiKit.label("", &"BodyLabel", false)
	l.text = SocialGate.error_text(code)
	l.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	p.content.add_child(l)
	add_child(p)
