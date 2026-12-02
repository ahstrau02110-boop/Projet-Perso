class_name GameOverPanel
extends Control
## Écran de mort : résumé de la run et bouton Rejouer (Entrée / R).

var _summary: Label
var _button: Button


func _ready() -> void:
	process_mode = Node.PROCESS_MODE_ALWAYS
	set_anchors_preset(Control.PRESET_FULL_RECT)
	visible = false
	_build()
	Events.player_died.connect(_on_player_died)


func restart() -> void:
	get_tree().paused = false
	get_tree().reload_current_scene()


func _unhandled_input(event: InputEvent) -> void:
	if not visible:
		return
	var key: InputEventKey = event as InputEventKey
	if key != null and key.pressed and key.physical_keycode == KEY_R:
		restart()


func _on_player_died() -> void:
	_summary.text = "Temps survécu : %s\nNiveau atteint : %d\nEnnemis vaincus : %d" % [
		Hud.format_time(GameState.run_time), GameState.level, GameState.kills]
	visible = true
	get_tree().paused = true
	_button.grab_focus()


func _build() -> void:
	var dim: ColorRect = ColorRect.new()
	dim.color = Color(0.08, 0.05, 0.12, 0.8)
	dim.set_anchors_preset(Control.PRESET_FULL_RECT)
	add_child(dim)
	var center: CenterContainer = CenterContainer.new()
	center.set_anchors_preset(Control.PRESET_FULL_RECT)
	add_child(center)
	var column: VBoxContainer = VBoxContainer.new()
	column.add_theme_constant_override(&"separation", 36)
	center.add_child(column)

	var title: Label = Label.new()
	title.text = "Le dragonnet est tombé…"
	title.add_theme_font_size_override(&"font_size", 72)
	title.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	column.add_child(title)

	_summary = Label.new()
	_summary.add_theme_font_size_override(&"font_size", 36)
	_summary.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	column.add_child(_summary)

	_button = Button.new()
	_button.text = "Rejouer  [R]"
	_button.add_theme_font_size_override(&"font_size", 40)
	_button.custom_minimum_size = Vector2(360, 90)
	_button.size_flags_horizontal = Control.SIZE_SHRINK_CENTER
	_button.pressed.connect(restart)
	column.add_child(_button)
