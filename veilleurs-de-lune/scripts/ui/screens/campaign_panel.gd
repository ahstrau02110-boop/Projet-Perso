class_name CampaignPanel
extends GamePanel
## Panneau de campagne de l'accueil : nom du chapitre, chemin des 10 étapes
## (terminée / disponible / verrouillée, boss), étape choisie et bouton Combattre.

const CHAPTER := "ch1"

var selected := ""
var _nodes: HBoxContainer
var _info: Label
var _fight: GameButton


func _ready() -> void:
	super._ready()
	var v := VBoxContainer.new()
	v.add_theme_constant_override("separation", 14)
	add_child(v)
	var ch: ChapterDef = GameData.chapter(CHAPTER)
	var title := Label.new()
	title.theme_type_variation = &"HeaderLabel"
	title.add_theme_font_size_override("font_size", 40)
	title.text = ch.name_key
	title.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	v.add_child(title)
	_nodes = HBoxContainer.new()
	_nodes.alignment = BoxContainer.ALIGNMENT_CENTER
	_nodes.add_theme_constant_override("separation", 6)
	v.add_child(_nodes)
	for sid in ch.stages:
		var st: StageDef = GameData.stage(sid)
		var b := StageNode.new()
		b.stage_id = sid
		b.index = st.index
		b.is_boss = st.is_boss
		b.pressed.connect(_select.bind(sid))
		_nodes.add_child(b)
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
	v.add_child(_fight)
	EventBus.locale_changed.connect(func(_l: String) -> void: _refresh())
	_select(Session.next_stage(CHAPTER))


func _select(sid: String) -> void:
	if not Session.is_unlocked(sid):
		return
	selected = sid
	_refresh()


func _refresh() -> void:
	var st: StageDef = GameData.stage(selected)
	for n in _nodes.get_children():
		var sn := n as StageNode
		sn.state = "cleared" if Session.cleared.has(sn.stage_id) else ("open" if Session.is_unlocked(sn.stage_id) else "locked")
		sn.selected = sn.stage_id == selected
		sn.queue_redraw()
	var name_txt := tr("campaign.stage") % [1, st.index]
	if st.is_boss:
		name_txt += " · " + tr("campaign.boss")
	_info.text = name_txt + "  —  " + (tr("campaign.recommended") % st.recommended_level)
