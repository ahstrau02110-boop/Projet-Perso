class_name SocialGate
extends RefCounted
## Accès aux fonctions sociales : serveur joignable et pseudo choisi. Sinon, construit
## dans `parent` l'état correspondant (hors-ligne + réessayer, ou saisie du pseudo).
## Retourne true si l'écran social peut s'afficher.


static func check(parent: Control, retry: Callable) -> bool:
	if not BackendService.is_configured():
		_offline(parent, "social.not_configured", retry)
		return false
	if not await BackendService.ensure_session():
		_offline(parent, "social.offline", retry)
		return false
	# puissance d'équipe à jour (guilde : seuil d'adhésion, liste des membres)
	BackendService.call_api("PUT", "/v1/profile", {"power": HeroProgression.new(GameData.loader).team_power(SaveService.game())})
	if BackendService.display_name() == "":
		var prof: Dictionary = await BackendService.call_api("GET", "/v1/profile")
		if prof["ok"] and String(prof.get("name", "")) != "":
			SaveService.state()["profile"]["display_name"] = prof["name"]
		else:
			_name_form(parent, retry)
			return false
	return true


static func _offline(parent: Control, key: String, retry: Callable) -> void:
	var p := GamePanel.new()
	p.animate_in = false
	parent.add_child(p)
	var v := VBoxContainer.new()
	v.add_theme_constant_override("separation", 16)
	p.add_child(v)
	var l := UiKit.label(key, &"BodyLabel")
	l.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	l.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	v.add_child(l)
	var b := UiKit.button("social.retry", retry, true, Vector2(320, 110))
	b.size_flags_horizontal = Control.SIZE_SHRINK_CENTER
	v.add_child(b)


## Pseudo public (arène, guilde, classements), validé par le serveur.
static func _name_form(parent: Control, done: Callable) -> void:
	var p := GamePanel.new()
	p.animate_in = false
	parent.add_child(p)
	var v := VBoxContainer.new()
	v.add_theme_constant_override("separation", 16)
	p.add_child(v)
	var title := UiKit.label("social.name_title", &"HeaderLabel")
	title.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	v.add_child(title)
	var hint := UiKit.label("social.name_hint", &"HintLabel")
	hint.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	v.add_child(hint)
	var edit := LineEdit.new()
	edit.placeholder_text = "social.name_placeholder"
	edit.max_length = int(GameData.loader.arena["name_max"])
	edit.custom_minimum_size = Vector2(0, 100)
	v.add_child(edit)
	var err := UiKit.label("", &"HintLabel", false)
	err.add_theme_color_override("font_color", Palette.PINK)
	v.add_child(err)
	var ok := UiKit.button("common.confirm", func() -> void:
		var r: Dictionary = await BackendService.set_display_name(edit.text)
		if r["ok"]:
			done.call()
		else:
			err.text = UiKit.tr_static("social.error." + String(r["error"])), true, Vector2(320, 110))
	ok.size_flags_horizontal = Control.SIZE_SHRINK_CENTER
	v.add_child(ok)


## Message d'erreur serveur traduit (clé social.error.<code>, repli générique).
static func error_text(code: String) -> String:
	var key := "social.error." + code
	var t := UiKit.tr_static(key)
	return t if t != key else UiKit.tr_static("social.error.generic")
