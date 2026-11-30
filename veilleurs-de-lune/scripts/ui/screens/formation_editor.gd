class_name FormationEditor
extends RefCounted
## Éditeur d'équipe : 2 emplacements avant + 3 arrière, liste des héros possédés.
## Toucher un héros le place dans l'emplacement sélectionné (ou le premier libre) ;
## toucher un emplacement le sélectionne, le toucher à nouveau le vide.


static func open(host: Node) -> GamePopup:
	var p := GamePopup.create("team.title")
	var gs := SaveService.game()
	var ctx := {"slots": {}, "selected": -1}
	for f in gs.formation():
		ctx["slots"][int(f["slot"])] = f["hero"]
	var slots_box := VBoxContainer.new()
	p.content.add_child(slots_box)
	var roster := HFlowContainer.new()
	roster.add_theme_constant_override("h_separation", 10)
	roster.add_theme_constant_override("v_separation", 10)
	var redraw := func() -> void: pass
	redraw = func() -> void:
		for c in slots_box.get_children():
			c.queue_free()
		for row_def in [["team.front", [0, 1]], ["team.back", [2, 3, 4]]]:
			slots_box.add_child(UiKit.label(row_def[0], &"HintLabel"))
			var row := HBoxContainer.new()
			row.alignment = BoxContainer.ALIGNMENT_CENTER
			row.add_theme_constant_override("separation", 12)
			for s in row_def[1]:
				var hid: String = ctx["slots"].get(s, "")
				var b := _hero_button(hid, int(ctx["selected"]) == s)
				b.pressed.connect(func() -> void:
					if int(ctx["selected"]) == s and hid != "":
						ctx["slots"].erase(s)
					ctx["selected"] = s
					redraw.call())
				row.add_child(b)
			slots_box.add_child(row)
		for c in roster.get_children():
			c.queue_free()
		var placed: Array = ctx["slots"].values()
		for hid in gs.heroes().keys():
			if hid in placed:
				continue
			var hb := _hero_button(hid, false)
			hb.pressed.connect(func() -> void:
				var target := int(ctx["selected"])
				if target < 0 or ctx["slots"].has(target):
					target = -1
					for s in 5:
						if not ctx["slots"].has(s):
							target = s
							break
				if target >= 0:
					ctx["slots"][target] = hid
					ctx["selected"] = -1
					redraw.call())
			roster.add_child(hb)
	redraw.call()
	var scroll := ScrollContainer.new()
	scroll.custom_minimum_size = Vector2(800, 330)
	scroll.add_child(roster)
	roster.custom_minimum_size.x = 790
	p.content.add_child(scroll)
	var actions := HBoxContainer.new()
	actions.alignment = BoxContainer.ALIGNMENT_CENTER
	actions.add_child(TutorialAnchor.mark(UiKit.button("team.auto", func() -> void:
		ctx["slots"].clear()
		for e in Formation.auto(GameData.loader, SaveService.game()):
			ctx["slots"][int(e["slot"])] = e["hero"]
		redraw.call()
		EventBus.tutorial_event.emit("formation_auto"), false, Vector2(240, 100)), "formation:auto"))
	actions.add_child(TutorialAnchor.mark(UiKit.button("team.save", func() -> void:
		var entries: Array = []
		for s in ctx["slots"]:
			entries.append({"hero": ctx["slots"][s], "slot": s})
		var err := Formation.apply(SaveService.game(), entries)
		if err != "":
			UiKit.toast(p, "team.need_one")
			return
		SaveService.commit()
		p.close()
		EventBus.tutorial_event.emit("formation_saved"), true, Vector2(280, 100)), "formation:save"))
	p.content.add_child(actions)
	host.add_child(p)
	EventBus.tutorial_event.emit("formation_open")
	return p


static func _hero_button(hid: String, selected: bool) -> Button:
	var b := Button.new()
	b.theme_type_variation = &"FlatButton"
	b.custom_minimum_size = Vector2(140, 170)
	b.focus_mode = Control.FOCUS_NONE
	var bg := ColorRect.new()
	bg.color = Color(Palette.CYAN, 0.35) if selected else Color(Palette.INDIGO, 0.9)
	bg.size = Vector2(140, 170)
	bg.mouse_filter = Control.MOUSE_FILTER_IGNORE
	b.add_child(bg)
	if hid != "":
		var hd: HeroDef = GameData.hero(hid)
		var art := TextureRect.new()
		art.texture = HeroCard._portrait(Assets.texture(hd.assets["splash"]))
		art.expand_mode = TextureRect.EXPAND_IGNORE_SIZE
		art.stretch_mode = TextureRect.STRETCH_KEEP_ASPECT_COVERED
		art.size = Vector2(130, 130)
		art.position = Vector2(5, 5)
		art.mouse_filter = Control.MOUSE_FILTER_IGNORE
		b.add_child(art)
		var fr := RarityFrame.new()
		fr.rarity = hd.rarity
		fr.size = Vector2(140, 170)
		b.add_child(fr)
		var l := UiKit.label(hd.name_key, &"NavLabel")
		l.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
		l.position = Vector2(0, 132)
		l.size = Vector2(140, 34)
		l.mouse_filter = Control.MOUSE_FILTER_IGNORE
		b.add_child(l)
	else:
		var l2 := UiKit.label("team.empty_slot", &"HintLabel")
		l2.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
		l2.position = Vector2(0, 65)
		l2.size = Vector2(140, 40)
		l2.mouse_filter = Control.MOUSE_FILTER_IGNORE
		b.add_child(l2)
	return b
