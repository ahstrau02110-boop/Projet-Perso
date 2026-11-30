class_name GuildScreen
extends BaseScreen
## Guilde : sans guilde → création + recherche ; en guilde → en-tête (niveau, XP),
## présence quotidienne, membres (actions selon le rôle), demandes, discussion.

const CHAT_POLL_S := 8.0

var _content: VBoxContainer
var _guild: Dictionary = {}
var _role := ""
var _chat_list: VBoxContainer
var _last_msg := 0
var _poll: Timer
var _gen := 0   # chargements concurrents : seul le plus récent s'affiche


static func make() -> GuildScreen:
	var s := GuildScreen.new()
	s.screen_id = &"guild"
	s.title_key = "screen.guild.title"
	s.empty_key = ""
	s.full_backdrop = true
	return s


func _ready() -> void:
	super._ready()
	var scroll := ScrollContainer.new()
	scroll.size_flags_vertical = Control.SIZE_EXPAND_FILL
	scroll.horizontal_scroll_mode = ScrollContainer.SCROLL_MODE_DISABLED
	column.add_child(scroll)
	_content = VBoxContainer.new()
	_content.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	_content.add_theme_constant_override("separation", 18)
	scroll.add_child(_content)
	_poll = Timer.new()
	_poll.wait_time = CHAT_POLL_S
	_poll.timeout.connect(_poll_chat)
	add_child(_poll)
	reload()


func _clear() -> void:
	for c in _content.get_children():
		c.queue_free()
	_chat_list = null
	_poll.stop()


func reload() -> void:
	if not is_inside_tree():
		return
	_gen += 1
	var gen := _gen
	_clear()
	var loading := UiKit.label("social.loading", &"HintLabel")
	loading.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	_content.add_child(loading)
	var holder := VBoxContainer.new()
	_content.add_child(holder)
	var ok: bool = await SocialGate.check(holder, reload)
	if not is_inside_tree() or gen != _gen:
		holder.queue_free()
		return
	if not ok:
		loading.queue_free()
		return
	var r: Dictionary = await BackendService.call_api("GET", "/v1/guilds/mine")
	if not is_inside_tree() or gen != _gen:
		return
	_clear()
	if not r["ok"]:
		SocialGate._offline(_content, "social.offline", reload)
		return
	_apply(r)


func _apply(r: Dictionary) -> void:
	_clear()
	if r.get("guild") == null:
		_no_guild()
		return
	_guild = r["guild"]
	_role = String(r["role"])
	_header()
	_members()
	if _role != "member" and not (_guild.get("requests", []) as Array).is_empty():
		_requests()
	_chat()


# ---------------------------------------------------------------- sans guilde

func _panel() -> VBoxContainer:
	var p := GamePanel.new()
	p.animate_in = false
	_content.add_child(p)
	var v := VBoxContainer.new()
	v.add_theme_constant_override("separation", 12)
	p.add_child(v)
	return v


func _no_guild() -> void:
	var cfg: Dictionary = GameData.loader.guild
	var c := _panel()
	c.add_child(UiKit.label("guild.create", &"HeaderLabel"))
	var name_e := LineEdit.new()
	name_e.placeholder_text = "guild.name_placeholder"
	name_e.max_length = int(cfg["name_max"])
	c.add_child(name_e)
	var desc_e := LineEdit.new()
	desc_e.placeholder_text = "guild.desc_placeholder"
	desc_e.max_length = int(cfg["desc_max"])
	c.add_child(desc_e)
	var open_c := CheckButton.new()
	open_c.text = "guild.open"
	open_c.button_pressed = true
	c.add_child(open_c)
	var row := HBoxContainer.new()
	row.alignment = BoxContainer.ALIGNMENT_CENTER
	row.add_theme_constant_override("separation", 16)
	c.add_child(row)
	var cost: Dictionary = Rewards.flatten(cfg["create_cost"])
	cost.erase("equipment")
	row.add_child(UiKit.cost_row(cost, SaveService.game()))
	row.add_child(UiKit.button("guild.create_button", func() -> void: _create(name_e.text, desc_e.text, open_c.button_pressed), true, Vector2(300, 110)))
	var s := _panel()
	s.add_child(UiKit.label("guild.search", &"HeaderLabel"))
	var srow := HBoxContainer.new()
	srow.add_theme_constant_override("separation", 12)
	s.add_child(srow)
	var q := LineEdit.new()
	q.placeholder_text = "guild.search_placeholder"
	q.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	srow.add_child(q)
	var results := VBoxContainer.new()
	results.add_theme_constant_override("separation", 10)
	srow.add_child(UiKit.button("guild.search_button", func() -> void: _search(q.text, results), false, Vector2(220, 96)))
	s.add_child(results)
	_search("", results)


func _create(name: String, desc: String, open: bool) -> void:
	var cost: Dictionary = Rewards.flatten(GameData.loader.guild["create_cost"])
	cost.erase("equipment")
	var gs := SaveService.game()
	if not Wallet.new(gs).can_afford(cost):
		UiKit.toast(self, "summon.not_enough")
		return
	var r: Dictionary = await BackendService.call_api("POST", "/v1/guilds", {"name": name, "description": desc, "open": open})
	if not r["ok"]:
		_error(String(r["error"]))
		return
	Wallet.new(gs).spend(cost, "guild_create")
	SaveService.commit()
	_apply(r)


func _search(q: String, results: VBoxContainer) -> void:
	var r: Dictionary = await BackendService.call_api("GET", "/v1/guilds?q=" + q.uri_encode())
	if not is_instance_valid(results):
		return
	for c in results.get_children():
		c.queue_free()
	if not r["ok"] or (r["guilds"] as Array).is_empty():
		results.add_child(UiKit.label("guild.none_found", &"HintLabel"))
		return
	for g in r["guilds"]:
		var p := PanelContainer.new()
		p.theme_type_variation = &"PillPanel"
		var h := HBoxContainer.new()
		h.add_theme_constant_override("separation", 12)
		p.add_child(h)
		var col := VBoxContainer.new()
		col.size_flags_horizontal = Control.SIZE_EXPAND_FILL
		h.add_child(col)
		var n := UiKit.label("", &"HeaderLabel", false)
		n.text = String(g["name"])
		col.add_child(n)
		var info := UiKit.label("", &"HintLabel", false)
		info.text = tr("guild.summary") % [int(g["level"]), int(g["members_count"]), int(g["max_members"])]
		col.add_child(info)
		if String(g["description"]) != "":
			var d := UiKit.label("", &"HintLabel", false)
			d.text = String(g["description"])
			d.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
			col.add_child(d)
		var gid: String = g["id"]
		var b := UiKit.button("guild.join" if g["open"] else "guild.request", func() -> void: _join(gid), true, Vector2(220, 100))
		b.size_flags_vertical = Control.SIZE_SHRINK_CENTER
		h.add_child(b)
		results.add_child(p)


func _join(gid: String) -> void:
	var r: Dictionary = await BackendService.call_api("POST", "/v1/guilds/%s/join" % gid)
	if not r["ok"]:
		_error(String(r["error"]))
		return
	if r.get("joined", false):
		_apply(r)
	else:
		UiKit.toast(self, "guild.request_sent")


# ---------------------------------------------------------------- en guilde

func _header() -> void:
	var v := _panel()
	var row := HBoxContainer.new()
	row.add_theme_constant_override("separation", 18)
	v.add_child(row)
	row.add_child(UiKit.icon(Assets.texture("UI-26"), 150))
	var col := VBoxContainer.new()
	col.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	row.add_child(col)
	var n := UiKit.label("", &"TitleLabel", false)
	n.text = String(_guild["name"])
	col.add_child(n)
	var info := UiKit.label("", &"CurrencyLabel", false)
	info.text = tr("guild.summary") % [int(_guild["level"]), int(_guild["members_count"]), int(_guild["max_members"])]
	col.add_child(info)
	if String(_guild["description"]) != "":
		var d := UiKit.label("", &"HintLabel", false)
		d.text = String(_guild["description"])
		d.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
		col.add_child(d)
	if _guild.get("next_xp") != null:
		var bar := ProgressBar.new()
		bar.show_percentage = false
		bar.custom_minimum_size.y = 18
		bar.max_value = float(_guild["next_xp"])
		bar.value = float(_guild["xp"])
		v.add_child(bar)
		var xp := UiKit.label("", &"HintLabel", false)
		xp.text = tr("guild.xp") % [int(_guild["xp"]), int(_guild["next_xp"])]
		v.add_child(xp)
	var actions := HBoxContainer.new()
	actions.alignment = BoxContainer.ALIGNMENT_CENTER
	actions.add_theme_constant_override("separation", 16)
	v.add_child(actions)
	var me: Dictionary = {}
	for m in _guild["members"]:
		if m["me"]:
			me = m
	var ci := UiKit.button("guild.checkin_done" if me.get("checked_in", false) else "guild.checkin", func() -> void: _checkin(), true, Vector2(320, 110))
	ci.disabled = me.get("checked_in", false)
	actions.add_child(ci)
	actions.add_child(UiKit.button("guild.leave", func() -> void: _confirm_leave(), false, Vector2(240, 110)))


func _members() -> void:
	var v := _panel()
	v.add_child(UiKit.label("guild.members", &"HeaderLabel"))
	for m in _guild["members"]:
		var h := HBoxContainer.new()
		h.add_theme_constant_override("separation", 12)
		var n := UiKit.label("", &"BodyLabel", false)
		n.text = ("✓ " if m["checked_in"] else "") + String(m["name"])
		n.size_flags_horizontal = Control.SIZE_EXPAND_FILL
		if m["me"]:
			n.add_theme_color_override("font_color", Palette.GOLD)
		h.add_child(n)
		var role := UiKit.label("guild.role." + String(m["role"]), &"HintLabel")
		h.add_child(role)
		var pw := UiKit.label("", &"HintLabel", false)
		pw.text = NumberFormat.compact(int(m["power"]))
		pw.custom_minimum_size.x = 110
		h.add_child(pw)
		var pid: String = m["id"]
		if not m["me"] and _role == "leader" and m["role"] == "member":
			h.add_child(UiKit.button("guild.promote", func() -> void: _act("/role", {"player_id": pid, "role": "officer"}), false, Vector2(0, 80)))
		if not m["me"] and _role == "leader" and m["role"] == "officer":
			h.add_child(UiKit.button("guild.demote", func() -> void: _act("/role", {"player_id": pid, "role": "member"}), false, Vector2(0, 80)))
		if not m["me"] and (_role == "leader" and m["role"] != "leader" or _role == "officer" and m["role"] == "member"):
			h.add_child(UiKit.button("guild.kick", func() -> void: _act("/kick", {"player_id": pid}), false, Vector2(0, 80)))
		v.add_child(h)


func _requests() -> void:
	var v := _panel()
	v.add_child(UiKit.label("guild.requests", &"HeaderLabel"))
	for q in _guild["requests"]:
		var h := HBoxContainer.new()
		h.add_theme_constant_override("separation", 12)
		var n := UiKit.label("", &"BodyLabel", false)
		n.text = "%s · %s" % [String(q["name"]), NumberFormat.compact(int(q["power"]))]
		n.size_flags_horizontal = Control.SIZE_EXPAND_FILL
		h.add_child(n)
		var pid: String = q["id"]
		h.add_child(UiKit.button("guild.accept", func() -> void: _act("/requests/%s/accept" % pid, {}), true, Vector2(0, 80)))
		h.add_child(UiKit.button("guild.reject", func() -> void: _act("/requests/%s/reject" % pid, {}), false, Vector2(0, 80)))
		v.add_child(h)


func _chat() -> void:
	var v := _panel()
	v.add_child(UiKit.label("guild.chat", &"HeaderLabel"))
	var scroll := ScrollContainer.new()
	scroll.custom_minimum_size.y = 520
	scroll.horizontal_scroll_mode = ScrollContainer.SCROLL_MODE_DISABLED
	v.add_child(scroll)
	_chat_list = VBoxContainer.new()
	_chat_list.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	_chat_list.add_theme_constant_override("separation", 6)
	scroll.add_child(_chat_list)
	var row := HBoxContainer.new()
	row.add_theme_constant_override("separation", 12)
	v.add_child(row)
	var e := LineEdit.new()
	e.placeholder_text = "guild.chat_placeholder"
	e.max_length = int(GameData.loader.guild["chat_max_len"])
	e.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	row.add_child(e)
	var send := func() -> void:
		if e.text.strip_edges() == "":
			return
		var r: Dictionary = await BackendService.call_api("POST", "/v1/guilds/%s/chat" % _guild["id"], {"text": e.text, "after": _last_msg})
		if r["ok"]:
			e.text = ""
			_add_messages(r["messages"])
		else:
			_error(String(r["error"]))
	e.text_submitted.connect(func(_t: String) -> void: send.call())
	row.add_child(UiKit.button("guild.send", send, true, Vector2(180, 96)))
	_last_msg = 0
	_poll_chat()
	_poll.start()


func _poll_chat() -> void:
	if _chat_list == null or _guild.is_empty() or not is_visible_in_tree():
		return
	var r: Dictionary = await BackendService.call_api("GET", "/v1/guilds/%s/chat?after=%d" % [_guild["id"], _last_msg])
	if r["ok"] and _chat_list != null and is_instance_valid(_chat_list):
		_add_messages(r["messages"])


func _add_messages(msgs: Array) -> void:
	for m in msgs:
		if int(m["id"]) <= _last_msg:
			continue
		_last_msg = int(m["id"])
		var l := UiKit.label("", &"BodyLabel", false)
		l.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
		if String(m["kind"]) == "chat":
			l.text = "%s : %s" % [String(m["name"]), String(m["text"])]
			if m["me"]:
				l.add_theme_color_override("font_color", Palette.GOLD)
		else:
			l.text = tr("guild.event." + String(m["kind"])) % String(m["name"])
			l.add_theme_color_override("font_color", Palette.CYAN)
		_chat_list.add_child(l)
	while _chat_list.get_child_count() > int(GameData.loader.guild["chat_history"]):
		_chat_list.get_child(0).free()


func _checkin() -> void:
	var r: Dictionary = await BackendService.call_api("POST", "/v1/guilds/%s/checkin" % _guild["id"])
	if not r["ok"]:
		_error(String(r["error"]))
		return
	var gs := SaveService.game()
	var granted := Rewards.grant(GameData.loader, gs, r["rewards"], "guild_checkin")
	QuestTracker.record(gs, "guild_checkin")
	SaveService.commit()
	RewardPopup.open(self, "guild.checkin", granted)
	_apply(r)


func _act(suffix: String, body: Dictionary) -> void:
	var r: Dictionary = await BackendService.call_api("POST", "/v1/guilds/%s%s" % [_guild["id"], suffix], body)
	if not r["ok"]:
		_error(String(r["error"]))
		return
	_apply(r)


func _confirm_leave() -> void:
	var p := GamePopup.create("guild.leave_title")
	var l := UiKit.label("guild.leave_body", &"BodyLabel")
	l.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	p.content.add_child(l)
	p.content.add_child(UiKit.button("guild.leave", func() -> void:
		p.close()
		var r: Dictionary = await BackendService.call_api("POST", "/v1/guilds/%s/leave" % _guild["id"])
		if r["ok"]:
			_guild = {}
			reload()
		else:
			_error(String(r["error"])), true))
	add_child(p)


func _error(code: String) -> void:
	var p := GamePopup.create("social.error_title")
	var l := UiKit.label("", &"BodyLabel", false)
	l.text = SocialGate.error_text(code)
	l.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	p.content.add_child(l)
	add_child(p)
