class_name EquipPopup
extends RefCounted
## Popup d'emplacement : pièce portée (stats, amélioration, retrait) + pièces disponibles.


static func open(host: Node, hero_id: String, slot: String) -> GamePopup:
	var p := GamePopup.create("slot." + slot)
	_fill(p, hero_id, slot)
	host.add_child(p)
	return p


static func _fill(p: GamePopup, hero_id: String, slot: String) -> void:
	for c in p.content.get_children():
		c.queue_free()
	var gs := SaveService.game()
	var eq := EquipmentSystem.new(GameData.loader)
	var cur_uid := int(gs.hero(hero_id)["equipment"][slot])
	if cur_uid > 0:
		var inst := gs.equipment_instance(cur_uid)
		p.content.add_child(_item_row(inst, eq, gs, ""))
		var actions := HBoxContainer.new()
		actions.alignment = BoxContainer.ALIGNMENT_CENTER
		var max_lv := int(inst["level"]) >= eq.max_level(inst)
		if not max_lv:
			var cost_col := VBoxContainer.new()
			cost_col.add_child(UiKit.cost_row(eq.upgrade_cost(inst), gs))
			cost_col.add_child(UiKit.button("equip.upgrade", func() -> void:
				if eq.upgrade(SaveService.game(), cur_uid) == EquipmentSystem.Err.OK:
					SaveService.commit()
					_fill(p, hero_id, slot)
				else:
					UiKit.toast(p, "heroes.not_enough"), true, Vector2(280, 100)))
			actions.add_child(cost_col)
		actions.add_child(UiKit.button("equip.unequip", func() -> void:
			eq.unequip(SaveService.game(), hero_id, slot)
			SaveService.commit()
			_fill(p, hero_id, slot), false, Vector2(240, 100)))
		p.content.add_child(actions)
	var title := UiKit.label("equip.choose", &"HeaderLabel")
	title.add_theme_font_size_override("font_size", 36)
	p.content.add_child(title)
	var scroll := ScrollContainer.new()
	scroll.custom_minimum_size = Vector2(800, 520)
	scroll.horizontal_scroll_mode = ScrollContainer.SCROLL_MODE_DISABLED
	var list := VBoxContainer.new()
	list.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	scroll.add_child(list)
	p.content.add_child(scroll)
	var any := false
	for inst in eq.candidates(gs, slot):
		if int(inst["uid"]) == cur_uid:
			continue
		any = true
		var row := _item_row(inst, eq, gs, eq.wearer(gs, int(inst["uid"])))
		var uid := int(inst["uid"])
		row.add_child(UiKit.button("equip.equip", func() -> void:
			eq.equip(SaveService.game(), hero_id, uid)
			SaveService.commit()
			_fill(p, hero_id, slot), true, Vector2(200, 90)))
		list.add_child(row)
	if not any:
		list.add_child(UiKit.label("equip.none", &"HintLabel"))


static func _item_row(inst: Dictionary, eq: EquipmentSystem, gs: GameState, wearer: String) -> HBoxContainer:
	var d := eq.def_of(inst)
	var row := HBoxContainer.new()
	row.add_theme_constant_override("separation", 14)
	var ic := UiKit.icon(Assets.texture(d["icon"]), 110)
	ic.modulate = Color.WHITE
	row.add_child(ic)
	var v := VBoxContainer.new()
	v.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	var n := UiKit.label("", &"CurrencyLabel", false)
	n.text = "%s  %s" % [UiKit.tr_static(d["name_key"]), UiKit.tr_static("equip.level") % int(inst["level"])]
	n.add_theme_color_override("font_color", GameData.rarity_color(d["rarity"]))
	v.add_child(n)
	var parts: PackedStringArray = []
	var st := eq.item_stats(inst)
	for k in st:
		parts.append("%s +%s" % [UiKit.tr_static("stat." + k), HeroDetail.format_stat(k, int(st[k]))])
	var s := UiKit.label("", &"HintLabel", false)
	s.text = " · ".join(parts)
	s.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	v.add_child(s)
	var set_l := UiKit.label("", &"HintLabel", false)
	set_l.text = UiKit.tr_static(GameData.loader.sets[d["set"]]["name_key"])
	if wearer != "":
		set_l.text += "  ·  " + UiKit.tr_static("equip.equipped_by") % UiKit.tr_static(GameData.hero(wearer).name_key)
	v.add_child(set_l)
	row.add_child(v)
	return row
