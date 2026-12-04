class_name GrimoirePanel
extends Control
## Grimoire : réactions et fusions découvertes (sauvegardées), « ??? » sinon.

signal closed

const UNKNOWN: String = "???"

var close_button: Button

var _list: VBoxContainer
var _count_label: Label


func _ready() -> void:
	set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
	visible = false
	_build()


func open() -> void:
	refresh()
	visible = true
	close_button.grab_focus()


func close() -> void:
	visible = false
	closed.emit()


## Reconstruit les entrées ; retourne le nombre de découvertes.
func refresh() -> int:
	for child: Node in _list.get_children():
		child.queue_free()
	var found: int = 0
	var total: int = 0
	_list.add_child(_section("Réactions"))
	for res: Resource in DataLoader.load_all(SynergyState.REACTIONS_DIR):
		var reaction: ReactionData = res as ReactionData
		var known: bool = SaveManager.is_discovered(reaction.id)
		var elements: String = "%s + %s" % [_element(reaction.element_a), _element(reaction.element_b)]
		_list.add_child(_entry(reaction.display_name if known else UNKNOWN,
			"%s : %s" % [elements, reaction.description] if known else elements, reaction.color, known))
		found += 1 if known else 0
		total += 1
	_list.add_child(_section("Fusions"))
	for res: Resource in DataLoader.load_all(SynergyState.FUSIONS_DIR):
		var fusion: FusionData = res as FusionData
		var known: bool = SaveManager.is_discovered(fusion.id)
		var recipe: String = "%s + %s (niveau max)" % [fusion.weapon_a.display_name, fusion.weapon_b.display_name]
		_list.add_child(_entry(fusion.result.display_name if known else UNKNOWN,
			recipe if known else fusion.hint, UiStyle.GOLD, known))
		found += 1 if known else 0
		total += 1
	_count_label.text = "Découvertes : %d / %d" % [found, total]
	return found


func _unhandled_input(event: InputEvent) -> void:
	if visible and event.is_action_pressed(&"ui_cancel"):
		get_viewport().set_input_as_handled()
		close()


func _element(tag: StringName) -> String:
	return "tout élément" if tag == &"*" else Element.label(tag)


func _section(title: String) -> Label:
	var result: Label = UiStyle.label(38, title)
	result.add_theme_color_override(&"font_color", UiStyle.GOLD)
	return result


func _entry(title: String, detail: String, color: Color, known: bool) -> VBoxContainer:
	var box: VBoxContainer = VBoxContainer.new()
	var name_label: Label = UiStyle.label(30, title)
	name_label.add_theme_color_override(&"font_color", color if known else Color(0.6, 0.55, 0.65))
	box.add_child(name_label)
	var detail_label: Label = UiStyle.label(22, detail)
	detail_label.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	detail_label.custom_minimum_size = Vector2(1000, 0)
	box.add_child(detail_label)
	return box


func _build() -> void:
	add_child(UiStyle.dim(0.85))
	var center: CenterContainer = CenterContainer.new()
	center.set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
	add_child(center)
	var panel: PanelContainer = PanelContainer.new()
	panel.add_theme_stylebox_override(&"panel", UiStyle.box(UiStyle.PANEL, 22, 4, Color(1, 1, 1, 0.8)))
	center.add_child(panel)
	var column: VBoxContainer = VBoxContainer.new()
	column.add_theme_constant_override(&"separation", 16)
	panel.add_child(column)
	var title: Label = UiStyle.label(56, "Grimoire")
	title.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	column.add_child(title)
	_count_label = UiStyle.label(26)
	_count_label.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	column.add_child(_count_label)
	var scroll: ScrollContainer = ScrollContainer.new()
	scroll.custom_minimum_size = Vector2(1080, 680)
	scroll.horizontal_scroll_mode = ScrollContainer.SCROLL_MODE_DISABLED
	column.add_child(scroll)
	_list = VBoxContainer.new()
	_list.add_theme_constant_override(&"separation", 12)
	scroll.add_child(_list)
	close_button = UiStyle.button("Fermer  [Échap]", 32, Vector2(360, 72))
	close_button.size_flags_horizontal = Control.SIZE_SHRINK_CENTER
	close_button.pressed.connect(close)
	column.add_child(close_button)
