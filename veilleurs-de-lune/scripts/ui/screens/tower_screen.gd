class_name TowerScreen
extends ModeScreen
## Tour infinie : étage courant, ennemis, récompenses, prochain palier, record.


static func make() -> TowerScreen:
	var s := TowerScreen.new()
	s.screen_id = &"tower"
	s.title_key = "tower.title"
	return s


func _build_content() -> void:
	var tw := TowerService.new(GameData.loader)
	var gs := SaveService.game()
	var f := tw.current_floor(gs)
	var top := HBoxContainer.new()
	top.add_theme_constant_override("separation", 24)
	content.add_child(top)
	var art := UiKit.icon(Assets.texture("UI-24"), 420)
	art.custom_minimum_size = Vector2(330, 440)
	top.add_child(art)
	var info := VBoxContainer.new()
	info.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	info.alignment = BoxContainer.ALIGNMENT_CENTER
	info.add_theme_constant_override("separation", 10)
	top.add_child(info)
	var best := UiKit.label("", &"HintLabel", false)
	best.text = tr("tower.best") % tw.cleared_floor(gs)
	info.add_child(best)
	if f == 0:
		info.add_child(UiKit.label("tower.complete", &"HeaderLabel"))
		return
	var fl := UiKit.label("", &"TitleLabel", false)
	fl.text = tr("tower.floor") % f
	info.add_child(fl)
	if tw.is_boss(f):
		var bl := UiKit.label("tower.boss_floor", &"HeaderLabel")
		bl.add_theme_color_override("font_color", Palette.PINK)
		info.add_child(bl)
	var rec := UiKit.label("", &"BodyLabel", false)
	rec.text = tr("tower.recommended") % tw.recommended_level(f)
	info.add_child(rec)
	var power := UiKit.label("", &"CurrencyLabel", false)
	power.text = tr("heroes.power") % NumberFormat.compact(HeroProgression.new(GameData.loader).team_power(gs))
	info.add_child(power)
	# ennemis
	var ep := panel()
	ep.add_child(UiKit.label("tower.enemies", &"HeaderLabel"))
	var row := HFlowContainer.new()
	row.alignment = FlowContainer.ALIGNMENT_CENTER
	row.add_theme_constant_override("h_separation", 14)
	ep.add_child(row)
	for u in tw.enemy_team(f):
		var e: EnemyDef = GameData.enemy(u["id"])
		var pill := PanelContainer.new()
		pill.theme_type_variation = &"PillPanel"
		var l := UiKit.label("", &"CurrencyLabel", false)
		l.text = "%s · %s" % [tr(e.name_key), tr("common.level_short") % int(u["level"])]
		if e.is_boss:
			l.add_theme_color_override("font_color", Palette.PINK)
		pill.add_child(l)
		row.add_child(pill)
	# récompenses
	var rp := panel()
	rp.add_child(UiKit.label("tower.rewards", &"HeaderLabel"))
	rp.add_child(RewardStrip.create(Rewards.flatten(tw.rewards(f))))
	var m := tw.next_milestone(f)
	if m != f:
		var ml := UiKit.label("", &"HintLabel", false)
		ml.text = tr("tower.next_milestone") % m
		ml.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
		rp.add_child(ml)
	var row2 := HBoxContainer.new()
	row2.alignment = BoxContainer.ALIGNMENT_CENTER
	row2.add_theme_constant_override("separation", 20)
	content.add_child(row2)
	row2.add_child(UiKit.button("tower.climb", Session.start_tower, true, Vector2(420, 140)))
	if BackendService.is_configured():
		row2.add_child(UiKit.button("arena.leaderboard", func() -> void: LeaderboardPopup.open(self, "tower"), false, Vector2(300, 140)))
