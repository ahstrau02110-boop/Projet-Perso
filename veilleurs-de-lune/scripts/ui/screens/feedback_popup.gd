class_name FeedbackPopup
extends RefCounted
## Signalement de bug / idée (bêta) : texte libre + contexte technique joint (version,
## appareil, langue, écran, progression) envoyé au serveur. Hors-ligne : message clair.


static func open(host: Node) -> GamePopup:
	var p := GamePopup.create("feedback.title")
	var ctx := {"kind": "bug"}
	var kinds := HBoxContainer.new()
	kinds.alignment = BoxContainer.ALIGNMENT_CENTER
	kinds.add_theme_constant_override("separation", 12)
	p.content.add_child(kinds)
	for k in ["bug", "idea", "other"]:
		var b := UiKit.button("feedback.kind." + k, func() -> void: pass, k == "bug", Vector2(240, 90))
		b.pressed.connect(func() -> void:
			ctx["kind"] = k
			for c in kinds.get_children():
				(c as GameButton).theme_type_variation = &"Button" if c == b else &"SecondaryButton")
		kinds.add_child(b)
	var text := TextEdit.new()
	text.placeholder_text = "feedback.placeholder"
	text.custom_minimum_size = Vector2(780, 360)
	text.wrap_mode = TextEdit.LINE_WRAPPING_BOUNDARY
	text.add_theme_font_size_override("font_size", 32)
	p.content.add_child(text)
	var hint := UiKit.label("feedback.hint", &"HintLabel")
	hint.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	p.content.add_child(hint)
	var status := UiKit.label("", &"HintLabel", false)
	p.content.add_child(status)
	p.content.add_child(UiKit.button("feedback.send", func() -> void:
		if text.text.strip_edges() == "":
			return
		var r: Dictionary = await BackendService.call_api("POST", "/v1/feedback", {"kind": ctx["kind"], "text": text.text, "context": context()})
		if r["ok"]:
			p.close()
			UiKit.toast(host, "feedback.thanks")
		else:
			status.text = SocialGate.error_text(String(r["error"])), true, Vector2(360, 110)))
	host.add_child(p)
	return p


## Contexte technique joint (aucune donnée personnelle).
static func context() -> Dictionary:
	var gs := SaveService.game()
	return {
		"version": str(ProjectSettings.get_setting("application/config/version", "")),
		"os": OS.get_name(), "model": OS.get_model_name(), "locale": Loc.get_locale(),
		"screen": str(DisplayServer.screen_get_size()), "fps": Engine.get_frames_per_second(),
		"stage": CampaignProgress.new(GameData.loader).frontier(gs), "heroes": gs.heroes().size(),
		"tower": TowerService.new(GameData.loader).cleared_floor(gs), "save_version": SaveSchema.VERSION,
	}
