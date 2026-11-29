class_name SettingsPopup
extends RefCounted
## Contenu de la popup Paramètres (langue, musique, effets, gyroscope, vibrations).


static func open(host: Node) -> GamePopup:
	var p := GamePopup.create("popup.settings.title")
	_slider(p.content, "settings.music", "music_volume")
	_slider(p.content, "settings.sfx", "sfx_volume")
	_toggle(p.content, "settings.gyro", "gyro")
	_toggle(p.content, "settings.haptics", "haptics")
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
	p.content.add_child(lang_row)
	host.add_child(p)
	return p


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


static func _toggle(parent: Container, key: String, setting: String) -> void:
	var c := CheckButton.new()
	c.text = key
	c.button_pressed = SaveService.get_setting(setting) != false
	c.toggled.connect(func(on: bool) -> void:
		SaveService.set_setting(setting, on)
		Haptics.tap())
	parent.add_child(c)
