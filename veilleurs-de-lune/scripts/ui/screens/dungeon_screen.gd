class_name DungeonScreen
extends ModeScreen
## Donjons quotidiens : un panneau par donjon (jours d'ouverture, entrées restantes),
## sélecteur de palier, récompense, combat ou balayage.

const DAY_KEYS := ["day.sun", "day.mon", "day.tue", "day.wed", "day.thu", "day.fri", "day.sat"]

var _tier := {}   # dungeon id -> palier affiché


static func make() -> DungeonScreen:
	var s := DungeonScreen.new()
	s.screen_id = &"dungeons"
	s.title_key = "dungeon.title"
	return s


func _build_content() -> void:
	var svc := DungeonService.new(GameData.loader)
	var gs := SaveService.game()
	var t := ModeScreen.now()
	var hint := UiKit.label("dungeon.hint", &"HintLabel")
	hint.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	hint.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	content.add_child(hint)
	for id in svc.ids():
		_dungeon_panel(svc, gs, id, t)


func _dungeon_panel(svc: DungeonService, gs: GameState, id: String, t: int) -> void:
	var dg: Dictionary = GameData.loader.dungeons[id]
	var open := svc.is_open(id, t)
	var v := panel()
	var head := HBoxContainer.new()
	head.add_theme_constant_override("separation", 18)
	v.add_child(head)
	var art := UiKit.icon(Assets.texture(dg["icon"]), 200)
	art.custom_minimum_size = Vector2(260, 150)
	art.stretch_mode = TextureRect.STRETCH_KEEP_ASPECT_COVERED
	if not open:
		art.modulate = Color(0.45, 0.45, 0.55)
	head.add_child(art)
	var col := VBoxContainer.new()
	col.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	head.add_child(col)
	col.add_child(UiKit.label(dg["name_key"], &"HeaderLabel"))
	var desc := UiKit.label(dg["desc_key"], &"HintLabel")
	desc.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	col.add_child(desc)
	var state := UiKit.label("", &"CurrencyLabel", false)
	state.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	if open:
		state.text = tr("dungeon.runs") % [svc.runs_left(gs, id, t), int(dg["runs_per_day"])]
	else:
		var days: Array = (dg["days"] as Array).map(func(d: int) -> String: return tr(DAY_KEYS[d]))
		state.text = tr("dungeon.closed") % ", ".join(days)
		state.add_theme_color_override("font_color", Palette.PINK)
	col.add_child(state)
	if not open:
		return
	var tiers := svc.tiers(id)
	var tier := clampi(int(_tier.get(id, mini(svc.best_tier(gs, id) + 1, tiers.size()))), 1, tiers.size())
	var sel := HBoxContainer.new()
	sel.alignment = BoxContainer.ALIGNMENT_CENTER
	sel.add_theme_constant_override("separation", 16)
	v.add_child(sel)
	var prev := UiKit.button("campaign.prev", func() -> void:
		_tier[id] = tier - 1
		refresh(), false, Vector2(90, 80))
	prev.disabled = tier <= 1
	sel.add_child(prev)
	var tl := UiKit.label("", &"CurrencyLabel", false)
	tl.text = "%s · %s" % [tr("dungeon.tier") % tier, tr("dungeon.recommended") % int(tiers[tier - 1]["recommended_level"])]
	tl.custom_minimum_size.x = 480
	tl.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	sel.add_child(tl)
	var nxt := UiKit.button("campaign.next_chapter", func() -> void:
		_tier[id] = tier + 1
		refresh(), false, Vector2(90, 80))
	nxt.disabled = tier >= tiers.size()
	sel.add_child(nxt)
	v.add_child(RewardStrip.create(Rewards.flatten(tiers[tier - 1]["rewards"])))
	var actions := HBoxContainer.new()
	actions.alignment = BoxContainer.ALIGNMENT_CENTER
	actions.add_theme_constant_override("separation", 20)
	v.add_child(actions)
	var can := svc.can_enter(gs, id, tier, t)
	if can == DungeonService.Err.LOCKED_TIER:
		var ll := UiKit.label("dungeon.locked_tier", &"HintLabel")
		actions.add_child(ll)
		return
	var fight := UiKit.button("campaign.fight", func() -> void: Session.start_dungeon(id, tier), true, Vector2(320, 120))
	fight.disabled = can != DungeonService.Err.OK
	actions.add_child(fight)
	if tier <= svc.best_tier(gs, id):
		var sweep := UiKit.button("dungeon.sweep", func() -> void: _sweep(id, tier), false, Vector2(320, 120))
		sweep.disabled = can != DungeonService.Err.OK
		actions.add_child(sweep)


func _sweep(id: String, tier: int) -> void:
	var r := DungeonService.new(GameData.loader).sweep(SaveService.game(), id, tier, ModeScreen.now())
	if r["error"] != DungeonService.Err.OK:
		UiKit.toast(self, "dungeon.no_runs")
		return
	SaveService.commit()
	RewardPopup.open(self, "dungeon.sweep_done", r["granted"])
