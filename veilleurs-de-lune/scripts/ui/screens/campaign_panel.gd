class_name CampaignPanel
extends GamePanel
## Panneau de campagne de l'accueil : choix du chapitre, chemin des 10 étapes
## (terminée / disponible / verrouillée, boss), étape choisie et bouton Combattre.

var chapter_id := "ch1"
var selected := ""
var _title: Label
var _nodes: HBoxContainer
var _info: Label
var _fight: GameButton
var _prev: GameButton
var _next: GameButton


func _ready() -> void:
	super._ready()
	var v := VBoxContainer.new()
	v.add_theme_constant_override("separation", 14)
	add_child(v)
	var head := HBoxContainer.new()
	head.alignment = BoxContainer.ALIGNMENT_CENTER
	v.add_child(head)
	_prev = _arrow(head, "campaign.prev", -1)
	_title = Label.new()
	_title.theme_type_variation = &"HeaderLabel"
	_title.add_theme_font_size_override("font_size", 38)
	_title.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	_title.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	head.add_child(_title)
	_next = _arrow(head, "campaign.next_chapter", 1)
	_nodes = HBoxContainer.new()
	_nodes.alignment = BoxContainer.ALIGNMENT_CENTER
	_nodes.add_theme_constant_override("separation", 6)
	v.add_child(_nodes)
	_info = Label.new()
	_info.theme_type_variation = &"BodyLabel"
	_info.auto_translate_mode = Node.AUTO_TRANSLATE_MODE_DISABLED
	_info.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	v.add_child(_info)
	_fight = GameButton.new()
	_fight.text = "campaign.fight"
	_fight.custom_minimum_size = Vector2(460, 140)
	_fight.size_flags_horizontal = Control.SIZE_SHRINK_CENTER
	_fight.pressed.connect(func() -> void: Session.start_stage(selected))
	TutorialAnchor.mark(_fight, "campaign:fight")
	v.add_child(_fight)
	EventBus.locale_changed.connect(func(_l: String) -> void: _refresh())
	if SaveService.is_ready():
		chapter_id = SaveService.game().data["campaign"]["chapter"]
	_show_chapter(chapter_id)


func _arrow(parent: Control, key: String, dir: int) -> GameButton:
	var b := GameButton.new()
	b.theme_type_variation = &"SecondaryButton"
	b.text = key
	b.custom_minimum_size = Vector2(90, 80)
	b.pressed.connect(func() -> void: _step_chapter(dir))
	parent.add_child(b)
	return b


func _step_chapter(dir: int) -> void:
	var list := Session.campaign().chapters()
	for i in list.size():
		if list[i].id == chapter_id and i + dir >= 0 and i + dir < list.size():
			_show_chapter(list[i + dir].id)
			return


func _show_chapter(id: String) -> void:
	chapter_id = id
	var ch: ChapterDef = GameData.chapter(id)
	_title.text = ch.name_key
	for c in _nodes.get_children():
		c.queue_free()
	for sid in ch.stages:
		var st: StageDef = GameData.stage(sid)
		var b := StageNode.new()
		b.stage_id = sid
		b.index = st.index
		b.is_boss = st.is_boss
		b.pressed.connect(_select.bind(sid))
		_nodes.add_child(b)
	selected = Session.next_stage(id) if SaveService.is_ready() else ch.stages[0]
	_refresh()


func _select(sid: String) -> void:
	if not Session.is_unlocked(sid):
		return
	selected = sid
	_refresh()


func _refresh() -> void:
	var st: StageDef = GameData.stage(selected)
	var list := Session.campaign().chapters()
	_prev.disabled = list[0].id == chapter_id
	_next.disabled = list[list.size() - 1].id == chapter_id
	for n in _nodes.get_children():
		var sn := n as StageNode
		if sn == null or sn.is_queued_for_deletion():
			continue
		sn.state = "cleared" if Session.is_cleared(sn.stage_id) else ("open" if Session.is_unlocked(sn.stage_id) else "locked")
		sn.selected = sn.stage_id == selected
		sn.queue_redraw()
	var unlocked := Session.is_unlocked(selected)
	_fight.disabled = not unlocked
	if not unlocked:
		_info.text = tr("campaign.chapter_locked")
		return
	var ch: ChapterDef = GameData.chapter(chapter_id)
	var name_txt := tr("campaign.stage") % [ch.index, st.index]
	if st.is_boss:
		name_txt += " · " + tr("campaign.boss")
	_info.text = name_txt + "  —  " + (tr("campaign.recommended") % st.recommended_level)
