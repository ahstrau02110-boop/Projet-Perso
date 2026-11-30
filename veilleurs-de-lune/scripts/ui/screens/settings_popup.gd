class_name SettingsPopup
extends RefCounted
## Paramètres en 3 onglets : Général (son, langue, vibrations, gyroscope),
## Accessibilité (taille du texte, animations réduites, économie d'énergie),
## Compte (sauvegarde en ligne, transfert, signalement de bug, confidentialité, version).

const TABS := ["general", "access", "account"]


static func open(host: Node, tab: String = "general") -> GamePopup:
	var p := GamePopup.create("popup.settings.title")
	var ctx := {"tab": tab}
	var tabs := HBoxContainer.new()
	tabs.alignment = BoxContainer.ALIGNMENT_CENTER
	tabs.add_theme_constant_override("separation", 12)
	p.content.add_child(tabs)
	var body := VBoxContainer.new()
	body.add_theme_constant_override("separation", 18)
	p.content.add_child(body)
	var redraw := func() -> void: pass
	redraw = func() -> void:
		for c in tabs.get_children():
			c.queue_free()
		for t in TABS:
			tabs.add_child(UiKit.button("settings.tab." + t, func() -> void:
				ctx["tab"] = t
				redraw.call(), t == ctx["tab"], Vector2(250, 90)))
		for c in body.get_children():
			c.queue_free()
		match ctx["tab"]:
			"access": _access(body)
			"account": _account(body, host)
			_: _general(body)
	redraw.call()
	host.add_child(p)
	return p


static func _general(body: VBoxContainer) -> void:
	_slider(body, "settings.music", "music_volume")
	_slider(body, "settings.sfx", "sfx_volume")
	_toggle(body, "settings.gyro", "gyro")
	_toggle(body, "settings.haptics", "haptics")
	var lang_row := HBoxContainer.new()
	lang_row.add_theme_constant_override("separation", 20)
	var lbl := Label.new()
	lbl.text = "settings.language"
	lbl.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	lang_row.add_child(lbl)
	for loc in ["fr", "en"]:
		var b := GameButton.new()
		b.text = "settings.language." + loc
		b.theme_type_variation = &"Button" if Loc.get_locale().begins_with(loc) else &"SecondaryButton"
		b.custom_minimum_size = Vector2(250, 110)
		b.pressed.connect(func() -> void:
			Loc.set_locale(loc)
			SaveService.set_setting("locale", loc)
			for c in lang_row.get_children():
				if c is GameButton:
					c.theme_type_variation = &"Button" if c == b else &"SecondaryButton")
		lang_row.add_child(b)
	body.add_child(lang_row)


static func _access(body: VBoxContainer) -> void:
	var row := HBoxContainer.new()
	row.add_theme_constant_override("separation", 14)
	var lbl := Label.new()
	lbl.text = "settings.text_size"
	lbl.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	row.add_child(lbl)
	for s in [100, 115, 130]:
		var b := GameButton.new()
		b.text = "settings.text_size." + str(s)
		b.theme_type_variation = &"Button" if int(SaveService.get_setting("text_scale")) == s else &"SecondaryButton"
		b.custom_minimum_size = Vector2(150, 100)
		b.pressed.connect(func() -> void:
			SaveService.set_setting("text_scale", s)
			for c in row.get_children():
				if c is GameButton:
					c.theme_type_variation = &"Button" if c == b else &"SecondaryButton")
		row.add_child(b)
	body.add_child(row)
	_toggle(body, "settings.reduce_motion", "reduce_motion", false)
	_hint(body, "settings.reduce_motion_hint")
	_toggle(body, "settings.battery_saver", "battery_saver", false)
	_hint(body, "settings.battery_saver_hint")


static func _account(body: VBoxContainer, host: Node) -> void:
	var name := BackendService.display_name()
	var who := UiKit.label("", &"CurrencyLabel", false)
	who.text = UiKit.tr_static("settings.account_name") % (name if name != "" else UiKit.tr_static("settings.account_anonymous"))
	body.add_child(who)
	var status := UiKit.label("", &"HintLabel", false)
	status.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	body.add_child(status)
	if BackendService.is_configured():
		var grid := GridContainer.new()
		grid.columns = 2
		grid.add_theme_constant_override("h_separation", 14)
		grid.add_theme_constant_override("v_separation", 14)
		body.add_child(grid)
		grid.add_child(UiKit.button("settings.cloud_backup", func() -> void:
			var r: Dictionary = await CloudSave.backup()
			status.text = UiKit.tr_static("settings.cloud_saved" if r["ok"] else "social.offline"), true, Vector2(400, 100)))
		grid.add_child(UiKit.button("settings.transfer_code", func() -> void:
			var r: Dictionary = await CloudSave.create_code()
			if r["ok"]:
				await CloudSave.backup()
				status.text = UiKit.tr_static("settings.transfer_code_value") % String(r["code"])
			else:
				status.text = UiKit.tr_static("social.offline"), false, Vector2(400, 100)))
		var code := LineEdit.new()
		code.placeholder_text = "settings.transfer_placeholder"
		code.max_length = 12
		code.size_flags_horizontal = Control.SIZE_EXPAND_FILL
		grid.add_child(code)
		grid.add_child(UiKit.button("settings.transfer_redeem", func() -> void:
			_confirm_redeem(host, code.text, status), false, Vector2(400, 100)))
	else:
		status.text = UiKit.tr_static("social.not_configured")
	var row := HBoxContainer.new()
	row.alignment = BoxContainer.ALIGNMENT_CENTER
	row.add_theme_constant_override("separation", 14)
	body.add_child(row)
	row.add_child(UiKit.button("settings.feedback", func() -> void: FeedbackPopup.open(host), true, Vector2(380, 100)))
	row.add_child(UiKit.button("settings.privacy", func() -> void: _privacy(host), false, Vector2(380, 100)))
	var v := UiKit.label("", &"HintLabel", false)
	v.text = UiKit.tr_static("settings.version") % str(ProjectSettings.get_setting("application/config/version", ""))
	v.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	body.add_child(v)


## Récupération d'une partie : la partie locale est remplacée (confirmation obligatoire).
static func _confirm_redeem(host: Node, code: String, status: Label) -> void:
	if code.strip_edges().length() < 8:
		status.text = UiKit.tr_static("social.error.code_invalid")
		return
	var p := GamePopup.create("settings.transfer_confirm_title")
	var l := UiKit.label("settings.transfer_confirm_body", &"BodyLabel")
	l.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	p.content.add_child(l)
	p.content.add_child(UiKit.button("common.confirm", func() -> void:
		p.close()
		var r: Dictionary = await CloudSave.redeem(code)
		if r["ok"]:
			host.get_tree().change_scene_to_file("res://scenes/boot/boot.tscn")
		elif is_instance_valid(status):
			status.text = SocialGate.error_text(String(r["error"])), true))
	host.add_child(p)


static func _privacy(host: Node) -> void:
	var p := GamePopup.create("settings.privacy")
	var l := UiKit.label("settings.privacy_body", &"BodyLabel")
	l.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	l.custom_minimum_size.x = 780
	p.content.add_child(l)
	host.add_child(p)


static func _hint(parent: Container, key: String) -> void:
	var h := UiKit.label(key, &"HintLabel")
	h.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	parent.add_child(h)


static func _slider(parent: Container, key: String, setting: String) -> void:
	var row := HBoxContainer.new()
	var lbl := Label.new()
	lbl.text = key
	lbl.custom_minimum_size.x = 330
	row.add_child(lbl)
	var s := HSlider.new()
	s.min_value = 0
	s.max_value = 1000
	s.step = 50
	s.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	s.size_flags_vertical = Control.SIZE_SHRINK_CENTER
	s.value = int(SaveService.get_setting(setting))
	s.value_changed.connect(func(v: float) -> void: SaveService.set_setting(setting, int(v)))
	row.add_child(s)
	parent.add_child(row)


static func _toggle(parent: Container, key: String, setting: String, default_on: bool = true) -> void:
	var c := CheckButton.new()
	c.text = key
	var cur: Variant = SaveService.get_setting(setting)
	c.button_pressed = default_on if cur == null else bool(cur)
	c.toggled.connect(func(on: bool) -> void:
		SaveService.set_setting(setting, on)
		Haptics.tap())
	parent.add_child(c)
