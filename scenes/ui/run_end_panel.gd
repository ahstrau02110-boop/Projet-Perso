class_name RunEndPanel
extends Control
## Écran de fin de run (victoire ou mort) : bilan et récompenses (créditées au repaire par Meta),
## Repaire (Entrée) ou Rejouer (R).

const LAIR_SCENE: String = "res://scenes/lair/lair.tscn"

var lair_button: Button
var _title: Label
var _summary: Label
var _button: Button


func _ready() -> void:
	process_mode = Node.PROCESS_MODE_ALWAYS
	set_anchors_preset(Control.PRESET_FULL_RECT)
	visible = false
	_build()
	Events.run_ended.connect(_on_run_ended)


func restart() -> void:
	get_tree().paused = false
	GameState.run_bonuses = Meta.run_bonuses()
	get_tree().reload_current_scene()


func go_to_lair() -> void:
	get_tree().paused = false
	get_tree().change_scene_to_file(LAIR_SCENE)


func _unhandled_input(event: InputEvent) -> void:
	if not visible:
		return
	var key: InputEventKey = event as InputEventKey
	if key != null and key.pressed and key.physical_keycode == KEY_R:
		restart()
	elif key != null and key.pressed and (key.physical_keycode == KEY_ENTER or key.physical_keycode == KEY_KP_ENTER):
		get_viewport().set_input_as_handled()
		go_to_lair()


func _on_run_ended(rewards: RunRewards) -> void:
	_title.text = "Victoire !" if rewards.victory else "Le dragonnet est tombé…"
	var lines: PackedStringArray = [
		"Vagues terminées : %d" % rewards.waves_cleared,
		"Temps : %s   ·   Niveau %d   ·   %d ennemis vaincus" % [UiStyle.format_time(GameState.run_time), GameState.level, GameState.kills],
		"",
		"Or ramassé : %d   ·   Gemmes : %d" % [rewards.gold_collected, rewards.gems_collected],
	]
	if rewards.tiers_completed > 0:
		lines.append("Bonus de victoire (%d palier%s) : +%d or, +%d gemmes" % [
			rewards.tiers_completed, "s" if rewards.tiers_completed > 1 else "", rewards.bonus_gold, rewards.bonus_gems])
	lines.append("Total : %d or   ·   %d gemmes" % [rewards.total_gold(), rewards.total_gems()])
	_summary.text = "\n".join(lines)
	visible = true
	lair_button.grab_focus()


func _build() -> void:
	add_child(UiStyle.dim(0.82))
	var center: CenterContainer = CenterContainer.new()
	center.set_anchors_preset(Control.PRESET_FULL_RECT)
	add_child(center)
	var column: VBoxContainer = VBoxContainer.new()
	column.add_theme_constant_override(&"separation", 36)
	center.add_child(column)
	_title = UiStyle.label(72)
	_title.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	column.add_child(_title)
	_summary = UiStyle.label(34)
	_summary.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	column.add_child(_summary)
	var buttons: HBoxContainer = HBoxContainer.new()
	buttons.alignment = BoxContainer.ALIGNMENT_CENTER
	buttons.add_theme_constant_override(&"separation", 30)
	column.add_child(buttons)
	lair_button = UiStyle.button("Repaire  [Entrée]", 40, Vector2(420, 90))
	lair_button.pressed.connect(go_to_lair)
	buttons.add_child(lair_button)
	_button = UiStyle.button("Rejouer  [R]", 40, Vector2(360, 90))
	_button.pressed.connect(restart)
	buttons.add_child(_button)
