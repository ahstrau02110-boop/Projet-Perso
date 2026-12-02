class_name LevelUpPanel
extends Control
## Choix d'amélioration à chaque niveau : met le jeu en pause, 3 cartes (souris, touches 1-3, manette).

const CHOICE_COUNT: int = 3
const UPGRADES_DIR: String = "res://data/items/level_upgrades"
const STYLE_STATES: Array[StringName] = [&"normal", &"hover", &"pressed", &"focus"]

var choices: Array[LevelUpgradeData] = []

var _upgrades: Array[LevelUpgradeData] = []
var _pending: int = 0
var _title: Label
var _buttons: Array[Button] = []


func _ready() -> void:
	process_mode = Node.PROCESS_MODE_ALWAYS
	set_anchors_preset(Control.PRESET_FULL_RECT)
	visible = false
	for res: Resource in DataLoader.load_all(UPGRADES_DIR):
		var upgrade: LevelUpgradeData = res as LevelUpgradeData
		if upgrade != null:
			_upgrades.append(upgrade)
	_build()
	Events.level_gained.connect(_on_level_gained)
	Events.player_died.connect(_on_player_died)


func is_open() -> bool:
	return visible


func choose(index: int) -> void:
	if not visible or index < 0 or index >= choices.size():
		return
	Events.upgrade_chosen.emit(choices[index])
	_pending -= 1
	if _pending > 0:
		_roll()
	else:
		visible = false
		get_tree().paused = false


func _unhandled_input(event: InputEvent) -> void:
	if not visible:
		return
	var key: InputEventKey = event as InputEventKey
	if key == null or not key.pressed or key.echo:
		return
	match key.physical_keycode:
		KEY_1, KEY_KP_1:
			choose(0)
		KEY_2, KEY_KP_2:
			choose(1)
		KEY_3, KEY_KP_3:
			choose(2)
		_:
			return
	get_viewport().set_input_as_handled()


func _on_level_gained(_level: int) -> void:
	_pending += 1
	if not visible:
		visible = true
		get_tree().paused = true
		_roll()


func _on_player_died() -> void:
	_pending = 0
	visible = false


func _roll() -> void:
	_title.text = "Niveau %d !" % (GameState.level - _pending + 1)
	choices = _pick_choices()
	for i: int in _buttons.size():
		var button: Button = _buttons[i]
		button.visible = i < choices.size()
		if not button.visible:
			continue
		var upgrade: LevelUpgradeData = choices[i]
		button.text = "[%d]  %s\n\n%s" % [i + 1, upgrade.title, upgrade.describe()]
		for state: StringName in STYLE_STATES:
			var style: StyleBoxFlat = button.get_theme_stylebox(state) as StyleBoxFlat
			style.border_color = upgrade.color.lightened(0.5) if state == &"focus" else upgrade.color
	_buttons[0].grab_focus()


## Tirage pondéré sans remise.
func _pick_choices() -> Array[LevelUpgradeData]:
	var pool: Array[LevelUpgradeData] = _upgrades.duplicate()
	var result: Array[LevelUpgradeData] = []
	while result.size() < CHOICE_COUNT and not pool.is_empty():
		var total: float = 0.0
		for upgrade: LevelUpgradeData in pool:
			total += upgrade.weight
		var roll: float = randf() * total
		var picked: int = pool.size() - 1
		for i: int in pool.size():
			roll -= pool[i].weight
			if roll <= 0.0:
				picked = i
				break
		result.append(pool[picked])
		pool.remove_at(picked)
	return result


func _build() -> void:
	var dim: ColorRect = ColorRect.new()
	dim.color = Color(0.08, 0.05, 0.12, 0.7)
	dim.set_anchors_preset(Control.PRESET_FULL_RECT)
	add_child(dim)

	var center: CenterContainer = CenterContainer.new()
	center.set_anchors_preset(Control.PRESET_FULL_RECT)
	add_child(center)
	var column: VBoxContainer = VBoxContainer.new()
	column.add_theme_constant_override(&"separation", 40)
	center.add_child(column)

	_title = Label.new()
	_title.add_theme_font_size_override(&"font_size", 64)
	_title.add_theme_color_override(&"font_outline_color", Color(0.1, 0.07, 0.13))
	_title.add_theme_constant_override(&"outline_size", 12)
	_title.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	column.add_child(_title)

	var row: HBoxContainer = HBoxContainer.new()
	row.add_theme_constant_override(&"separation", 32)
	column.add_child(row)
	for i: int in CHOICE_COUNT:
		var button: Button = Button.new()
		button.custom_minimum_size = Vector2(380, 240)
		button.add_theme_font_size_override(&"font_size", 30)
		for state: StringName in STYLE_STATES:
			var style: StyleBoxFlat = StyleBoxFlat.new()
			style.bg_color = Color(0.2, 0.14, 0.28) if state == &"normal" else Color(0.32, 0.22, 0.44)
			style.set_corner_radius_all(18)
			style.set_border_width_all(6)
			style.border_color = Color.WHITE
			button.add_theme_stylebox_override(state, style)
		button.pressed.connect(choose.bind(i))
		row.add_child(button)
		_buttons.append(button)
