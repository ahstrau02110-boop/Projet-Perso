class_name ModesBar
extends HBoxContainer
## Raccourcis de l'accueil : Tour, Donjons, Quêtes. Fonction verrouillée = cadenas +
## condition de déblocage ; pastille rose = récompenses de quêtes à réclamer.

const MODES := [
	{"id": "tower", "icon": "UI-17", "label": "feature.tower"},
	{"id": "dungeons", "icon": "UI-18", "label": "feature.dungeons"},
	{"id": "arena", "icon": "UI-25", "label": "feature.arena"},
	{"id": "quests", "icon": "UI-19", "label": "feature.quests"},
]

signal mode_pressed(id: String)


func _ready() -> void:
	alignment = BoxContainer.ALIGNMENT_CENTER
	add_theme_constant_override("separation", 16)
	EventBus.game_state_changed.connect(_rebuild)
	_rebuild()


func _rebuild() -> void:
	if not is_inside_tree() or not SaveService.is_ready():
		return
	for c in get_children():
		c.queue_free()
	var gs := SaveService.game()
	var u := Unlocks.new(GameData.loader)
	for m in MODES:
		var id: String = m["id"]
		var unlocked := u.is_unlocked(gs, id)
		var b := Button.new()
		b.theme_type_variation = &"FlatButton"
		b.focus_mode = Control.FOCUS_NONE
		b.custom_minimum_size = Vector2(190, 190)
		b.pressed.connect(func() -> void:
			if unlocked:
				mode_pressed.emit(id)
			else:
				var st: StageDef = GameData.stage(u.required_stage(id))
				UiKit.toast(get_tree().current_scene, "unlock.requires", [GameData.chapter(st.chapter).index, st.index]))
		TutorialAnchor.mark(b, "home:" + id)
		var v := VBoxContainer.new()
		v.set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
		v.alignment = BoxContainer.ALIGNMENT_CENTER
		v.mouse_filter = Control.MOUSE_FILTER_IGNORE
		b.add_child(v)
		var ic := UiKit.icon(Assets.texture(m["icon"]), 120)
		if not unlocked:
			ic.modulate = Color(0.4, 0.4, 0.5)
		v.add_child(ic)
		var l := UiKit.label(m["label"], &"NavLabel")
		l.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
		v.add_child(l)
		if not unlocked:
			var lock := UiKit.icon(Assets.texture("UI-20"), 64)
			lock.position = Vector2(124, 4)
			b.add_child(lock)
		elif id == "quests":
			var n := QuestService.new(GameData.loader).claimable_count(gs, u.checker(gs))
			if n > 0:
				b.add_child(Badge.create(n, Vector2(132, 6)))
		add_child(b)
