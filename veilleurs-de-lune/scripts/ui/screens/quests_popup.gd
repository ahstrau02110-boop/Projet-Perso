class_name QuestsPopup
extends RefCounted
## Quêtes : onglets Quotidiennes / Hebdomadaires / Succès, barre d'activité avec coffres,
## liste des quêtes (progression, récompense, réclamer). Rafraîchie après chaque action.

const KINDS := ["daily", "weekly", "achievement"]


static func open(host: Node, kind: String = "daily") -> GamePopup:
	var p := GamePopup.create("quests.title")
	var ctx := {"kind": kind}
	var tabs := HBoxContainer.new()
	tabs.alignment = BoxContainer.ALIGNMENT_CENTER
	tabs.add_theme_constant_override("separation", 12)
	p.content.add_child(tabs)
	var body := VBoxContainer.new()
	body.add_theme_constant_override("separation", 14)
	p.content.add_child(body)
	var redraw := func() -> void: pass
	redraw = func() -> void:
		for c in tabs.get_children():
			c.queue_free()
		for k in KINDS:
			tabs.add_child(UiKit.button("quests.tab." + k, func() -> void:
				ctx["kind"] = k
				redraw.call(), k == ctx["kind"], Vector2(260, 90)))
		for c in body.get_children():
			c.queue_free()
		_fill(body, ctx["kind"], redraw)
	redraw.call()
	host.add_child(p)
	return p


static func _fill(body: VBoxContainer, kind: String, redraw: Callable) -> void:
	var qs := QuestService.new(GameData.loader)
	var gs := SaveService.game()
	qs.refresh(gs, ModeScreen.now())
	var unlocked := Unlocks.new(GameData.loader).checker(gs)
	if kind != "achievement":
		body.add_child(_activity(qs, gs, kind, redraw))
	var scroll := ScrollContainer.new()
	scroll.custom_minimum_size = Vector2(800, 820)
	scroll.horizontal_scroll_mode = ScrollContainer.SCROLL_MODE_DISABLED
	body.add_child(scroll)
	var list := VBoxContainer.new()
	list.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	list.add_theme_constant_override("separation", 10)
	scroll.add_child(list)
	var quests := qs.list(gs, kind)
	# à réclamer d'abord, puis en cours, puis réclamées
	quests.sort_custom(func(a: Dictionary, b: Dictionary) -> bool:
		return _rank(qs, gs, a) < _rank(qs, gs, b))
	for q in quests:
		list.add_child(_row(qs, gs, q, unlocked, redraw))


static func _rank(qs: QuestService, gs: GameState, q: Dictionary) -> int:
	if qs.is_claimed(gs, q["id"]):
		return 2
	return 0 if qs.is_done(gs, q["id"]) else 1


static func _activity(qs: QuestService, gs: GameState, period: String, redraw: Callable) -> Control:
	var v := VBoxContainer.new()
	var chests := qs.chests(period)
	var max_pts := int(chests[chests.size() - 1]["points"])
	var pts := qs.points(gs, period)
	var l := UiKit.label("", &"CurrencyLabel", false)
	l.text = tr_s("quests.activity") % [pts, max_pts]
	v.add_child(l)
	var bar := ProgressBar.new()
	bar.show_percentage = false
	bar.custom_minimum_size.y = 18
	bar.max_value = max_pts
	bar.value = pts
	v.add_child(bar)
	var row := HBoxContainer.new()
	row.alignment = BoxContainer.ALIGNMENT_CENTER
	row.add_theme_constant_override("separation", 18)
	v.add_child(row)
	for i in chests.size():
		var c: Dictionary = chests[i]
		var b := Button.new()
		b.theme_type_variation = &"FlatButton"
		b.icon = Assets.texture("UI-22")
		b.expand_icon = true
		b.custom_minimum_size = Vector2(120, 120)
		b.text = str(int(c["points"]))
		b.icon_alignment = HORIZONTAL_ALIGNMENT_CENTER
		b.vertical_icon_alignment = VERTICAL_ALIGNMENT_TOP
		var claimed := qs.chest_claimed(gs, period, i)
		var ready := not claimed and pts >= int(c["points"])
		b.modulate = Color(0.45, 0.45, 0.5) if claimed else (Color(1.25, 1.15, 0.9) if ready else Color.WHITE)
		b.pressed.connect(func() -> void:
			var r := qs.claim_chest(SaveService.game(), period, i)
			if r["error"] == QuestService.Err.OK:
				SaveService.commit()
				RewardPopup.open(b.get_tree().current_scene, "quests.chest_claimed", r["granted"])
				redraw.call()
			else:
				var preview := GamePopup.create("quests.chest_preview")
				preview.content.add_child(RewardStrip.create(Rewards.flatten(c["rewards"])))
				b.get_tree().current_scene.add_child(preview))
		row.add_child(b)
	return v


static func _row(qs: QuestService, gs: GameState, q: Dictionary, unlocked: Callable, redraw: Callable) -> Control:
	var panel := PanelContainer.new()
	panel.theme_type_variation = &"PillPanel"
	var h := HBoxContainer.new()
	h.add_theme_constant_override("separation", 14)
	panel.add_child(h)
	var col := VBoxContainer.new()
	col.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	h.add_child(col)
	var name := UiKit.label("", &"BodyLabel", false)
	var txt := tr_s(q["name_key"])
	name.text = txt % int(q["count"]) if "%d" in txt else txt
	name.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	col.add_child(name)
	var prog := UiKit.label("", &"HintLabel", false)
	prog.text = "%d / %d" % [qs.progress(gs, q["id"]), int(q["count"])]
	if q.has("points"):
		prog.text += "   ·   " + tr_s("quests.points") % int(q["points"])
	col.add_child(prog)
	var strip := RewardStrip.create(Rewards.flatten(q["rewards"]))
	strip.alignment = FlowContainer.ALIGNMENT_BEGIN
	col.add_child(strip)
	var locked: bool = q.has("feature") and not unlocked.call(q["feature"])
	if qs.is_claimed(gs, q["id"]):
		h.add_child(UiKit.label("quests.claimed", &"HintLabel"))
		panel.modulate = Color(1, 1, 1, 0.55)
	elif locked:
		h.add_child(UiKit.icon(Assets.texture("UI-20"), 70))
		panel.modulate = Color(1, 1, 1, 0.55)
	else:
		var done := qs.is_done(gs, q["id"])
		var b := UiKit.button("quests.claim", func() -> void:
			var r := qs.claim(SaveService.game(), q["id"], unlocked)
			if r["error"] == QuestService.Err.OK:
				SaveService.commit()
				AudioService.play_sfx("reward_claim")
				redraw.call(), done, Vector2(210, 100))
		b.disabled = not done
		h.add_child(b)
	return panel


static func tr_s(key: String) -> String:
	return UiKit.tr_static(key)
