class_name Lair
extends Control
## Repaire entre les runs : monnaies et production, améliorations permanentes, couvoir (œufs → espèces),
## choix du dragon et de l'arène, départ en run (Entrée), retour au menu (Échap).

const GAME_SCENE: String = "res://scenes/arena/arena.tscn"
const MENU_SCENE: String = "res://scenes/ui/main_menu.tscn"
const BACKGROUND: Color = Color(0.96, 0.88, 0.72)
const OUTLINE: Color = Color(0.48, 0.12, 0.17)
const EGG_COLOR: Color = Color(1.0, 0.91, 0.79)
## Production en direct créditée toutes les N secondes (et sauvegardée).
const TICK_SECONDS: float = 5.0
const TOAST_DURATION: float = 3.0

var start_button: Button
var hatch_button: Button
var menu_button: Button
var upgrade_buttons: Dictionary = {}
var species_buttons: Dictionary = {}

var _gold_label: Label
var _gems_label: Label
var _rate_label: Label
var _species_label: Label
var _arena_label: Label
var _arena_description: Label
var _egg_bar: ProgressBar
var _egg_label: Label
var _egg_view: Control
var _toast: Label
var _toast_time: float = 0.0
var _tick: float = 0.0
var _time: float = 0.0
var _upgrade_info: Dictionary = {}


func _ready() -> void:
	get_tree().paused = false
	set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
	_build()
	refresh()
	Events.lair_changed.connect(refresh)
	if Meta.offline_gold > 0 or Meta.offline_egg >= 1.0:
		show_toast("Absence (%s) : +%d or, +%d incubation" % [
			_format_hours(Meta.offline_hours), Meta.offline_gold, roundi(Meta.offline_egg)])
		Meta.offline_gold = 0
		Meta.offline_egg = 0.0
	start_button.grab_focus()


func _process(delta: float) -> void:
	_time += delta
	_egg_view.queue_redraw()
	if _toast_time > 0.0:
		_toast_time -= delta
		_toast.modulate.a = clampf(_toast_time / 0.5, 0.0, 1.0)
	_tick += delta
	if _tick >= TICK_SECONDS:
		_tick = 0.0
		Meta.collect(Time.get_unix_time_from_system())
		refresh()


func start_run() -> void:
	Meta.collect(Time.get_unix_time_from_system())
	GameState.selected_species = Meta.selected_species()
	GameState.selected_arena = Meta.selected_arena()
	GameState.run_bonuses = Meta.run_bonuses()
	get_tree().change_scene_to_file(GAME_SCENE)


func back_to_menu() -> void:
	Meta.collect(Time.get_unix_time_from_system())
	get_tree().change_scene_to_file(MENU_SCENE)


func buy(upgrade: LairUpgradeData) -> bool:
	var bought: bool = Meta.buy(upgrade)
	if bought:
		show_toast("%s : niveau %d" % [upgrade.display_name, Meta.level_of(upgrade)])
	return bought


func hatch() -> SpeciesData:
	if not Meta.egg_ready():
		return null
	var born: SpeciesData = Meta.hatch()
	if born != null:
		Meta.select_species(born)
		show_toast("Éclosion : %s !" % born.display_name)
	else:
		show_toast("+%d gemmes (toutes les espèces sont déjà là)" % Meta.DUPLICATE_EGG_GEMS)
	refresh()
	return born


func select_species(species: SpeciesData) -> void:
	Meta.select_species(species)
	refresh()


func cycle_arena(step: int) -> void:
	var index: int = Meta.arenas.find(Meta.selected_arena())
	Meta.select_arena(Meta.arenas[posmod(index + step, Meta.arenas.size())])
	refresh()


func show_toast(text: String) -> void:
	_toast.text = text
	_toast_time = TOAST_DURATION
	_toast.modulate.a = 1.0


func toast_text() -> String:
	return _toast.text if _toast_time > 0.0 else ""


func refresh() -> void:
	_gold_label.text = "Or : %d" % Meta.gold()
	_gems_label.text = "Gemmes : %d" % Meta.gems()
	var codex_bonus: int = roundi((Meta.production_multiplier() - 1.0) * 100.0)
	_rate_label.text = "Trésor : %d or/h   ·   Couvoir : %d/h%s" % [
		roundi(Meta.gold_rate()), roundi(Meta.egg_rate()), "   ·   Grimoire +%d %%" % codex_bonus if codex_bonus > 0 else ""]
	for upgrade: LairUpgradeData in Meta.upgrades:
		var level: int = Meta.level_of(upgrade)
		var button: Button = upgrade_buttons[upgrade.id]
		var info: Label = _upgrade_info[upgrade.id]
		var price: int = Meta.cost_of(upgrade)
		var unit: String = "or" if upgrade.currency == LairUpgradeData.Currency.GOLD else "gemmes"
		button.text = "Max" if price < 0 else "%d %s" % [price, unit]
		button.disabled = not Meta.can_buy(upgrade)
		var now: String = upgrade.describe(level) if level > 0 else "aucun effet"
		var next: String = "" if price < 0 else "   »   " + upgrade.describe(level + 1)
		info.text = "Niv. %d/%d   ·   %s%s" % [level, upgrade.max_level, now, next]
	var selected: SpeciesData = Meta.selected_species()
	for species: SpeciesData in Meta.species:
		var card: Button = species_buttons[species.id]
		var unlocked: bool = Meta.is_unlocked(species)
		card.disabled = not unlocked
		card.text = species.display_name.trim_prefix("Dragon de ").capitalize() if unlocked else "???"
		card.add_theme_stylebox_override(&"normal", UiStyle.box(UiStyle.PANEL, 14, 4,
			UiStyle.GOLD if species == selected else Color(1, 1, 1, 0.5)))
	_species_label.text = "%s\n%s" % [selected.display_name, selected.description] if selected != null else ""
	var arena: ArenaData = Meta.selected_arena()
	if arena != null:
		_arena_label.text = "Arène : %s" % arena.display_name
		_arena_description.text = arena.description
	_egg_bar.max_value = Meta.egg_cost()
	_egg_bar.value = Meta.egg_progress()
	_egg_label.text = "Œuf : %d / %d" % [floori(Meta.egg_progress()), roundi(Meta.egg_cost())]
	hatch_button.disabled = not Meta.egg_ready()


func _unhandled_input(event: InputEvent) -> void:
	var key: InputEventKey = event as InputEventKey
	if key == null or not key.pressed:
		return
	match key.physical_keycode:
		KEY_ENTER, KEY_KP_ENTER:
			get_viewport().set_input_as_handled()
			start_run()
		KEY_ESCAPE:
			get_viewport().set_input_as_handled()
			back_to_menu()
		KEY_LEFT:
			cycle_arena(-1)
		KEY_RIGHT:
			cycle_arena(1)


static func _format_hours(hours: float) -> String:
	var minutes: int = roundi(hours * 60.0)
	@warning_ignore("integer_division")
	return "%d h %02d" % [minutes / 60, minutes % 60] if minutes >= 60 else "%d min" % minutes


func _draw_egg() -> void:
	var center: Vector2 = _egg_view.size * 0.5
	# L'œuf prêt tremble ; sinon il « respire » doucement.
	var wobble: float = sin(_time * 18.0) * 0.08 if Meta.egg_ready() else 0.0
	var breathe: float = 1.0 + sin(_time * 2.0) * 0.02
	_egg_view.draw_set_transform(center, wobble, Vector2(breathe, breathe))
	var points: PackedVector2Array = []
	for i: int in 40:
		var a: float = TAU * i / 40.0
		var y: float = sin(a)
		# Œuf : plus large en bas qu'en haut.
		points.append(Vector2(cos(a) * 62.0 * (1.0 + 0.12 * y), y * 80.0))
	_egg_view.draw_colored_polygon(points, EGG_COLOR)
	points.append(points[0])
	_egg_view.draw_polyline(points, OUTLINE, 6.0)
	for spot: Vector3 in [Vector3(-22, -30, 11), Vector3(20, -6, 14), Vector3(-12, 30, 9), Vector3(28, 36, 7)]:
		_egg_view.draw_circle(Vector2(spot.x, spot.y), spot.z, Color(0.91, 0.27, 0.24, 0.8))
	var fill: float = clampf(Meta.egg_progress() / Meta.egg_cost(), 0.0, 1.0)
	if fill > 0.5:
		var crack: PackedVector2Array = [Vector2(-40, -10), Vector2(-24, 4), Vector2(-10, -12), Vector2(6, 6), Vector2(22, -10), Vector2(40, 4)]
		var count: int = clampi(ceili((fill - 0.5) / 0.5 * crack.size()), 2, crack.size())
		_egg_view.draw_polyline(crack.slice(0, count), OUTLINE, 4.0)
	_egg_view.draw_set_transform(Vector2.ZERO)


func _build() -> void:
	var background: ColorRect = ColorRect.new()
	background.color = BACKGROUND
	background.set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
	add_child(background)
	var margin: MarginContainer = MarginContainer.new()
	margin.set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
	for side: StringName in [&"margin_left", &"margin_right", &"margin_top", &"margin_bottom"]:
		margin.add_theme_constant_override(side, 36)
	add_child(margin)
	var root: VBoxContainer = VBoxContainer.new()
	root.add_theme_constant_override(&"separation", 20)
	margin.add_child(root)

	var top: HBoxContainer = HBoxContainer.new()
	top.add_theme_constant_override(&"separation", 40)
	root.add_child(top)
	var title: Label = UiStyle.label(64, "Repaire", false)
	title.add_theme_color_override(&"font_color", Color(0.91, 0.27, 0.24))
	title.add_theme_color_override(&"font_outline_color", OUTLINE)
	title.add_theme_constant_override(&"outline_size", 16)
	top.add_child(title)
	_gold_label = UiStyle.label(40)
	_gold_label.add_theme_color_override(&"font_color", UiStyle.GOLD)
	top.add_child(_gold_label)
	_gems_label = UiStyle.label(40)
	_gems_label.add_theme_color_override(&"font_color", Color(0.55, 0.9, 1.0))
	top.add_child(_gems_label)
	_rate_label = UiStyle.label(26)
	_rate_label.size_flags_vertical = Control.SIZE_SHRINK_CENTER
	top.add_child(_rate_label)

	var columns: HBoxContainer = HBoxContainer.new()
	columns.add_theme_constant_override(&"separation", 28)
	columns.size_flags_vertical = Control.SIZE_EXPAND_FILL
	root.add_child(columns)
	columns.add_child(_build_upgrades())
	var right: VBoxContainer = VBoxContainer.new()
	right.add_theme_constant_override(&"separation", 20)
	right.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	columns.add_child(right)
	right.add_child(_build_species())
	var bottom: HBoxContainer = HBoxContainer.new()
	bottom.add_theme_constant_override(&"separation", 20)
	bottom.size_flags_vertical = Control.SIZE_EXPAND_FILL
	right.add_child(bottom)
	bottom.add_child(_build_hatchery())
	bottom.add_child(_build_departure())

	_toast = UiStyle.label(40)
	_toast.add_theme_color_override(&"font_color", UiStyle.GOLD)
	_toast.set_anchors_and_offsets_preset(Control.PRESET_CENTER_BOTTOM)
	_toast.position = Vector2(-700, -90)
	_toast.custom_minimum_size = Vector2(1400, 0)
	_toast.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	_toast.modulate.a = 0.0
	add_child(_toast)


func _panel(title_text: String) -> Array[Control]:
	var panel: PanelContainer = PanelContainer.new()
	panel.add_theme_stylebox_override(&"panel", UiStyle.box(Color(UiStyle.PANEL, 0.92), 20, 4, Color(1, 1, 1, 0.7)))
	var column: VBoxContainer = VBoxContainer.new()
	column.add_theme_constant_override(&"separation", 12)
	panel.add_child(column)
	var title: Label = UiStyle.label(34, title_text)
	title.add_theme_color_override(&"font_color", UiStyle.GOLD)
	column.add_child(title)
	return [panel, column]


func _build_upgrades() -> Control:
	var parts: Array[Control] = _panel("Améliorations")
	parts[0].custom_minimum_size = Vector2(880, 0)
	var scroll: ScrollContainer = ScrollContainer.new()
	scroll.size_flags_vertical = Control.SIZE_EXPAND_FILL
	scroll.horizontal_scroll_mode = ScrollContainer.SCROLL_MODE_DISABLED
	parts[1].add_child(scroll)
	var list: VBoxContainer = VBoxContainer.new()
	list.add_theme_constant_override(&"separation", 10)
	list.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	scroll.add_child(list)
	for upgrade: LairUpgradeData in Meta.upgrades:
		var row: HBoxContainer = HBoxContainer.new()
		row.add_theme_constant_override(&"separation", 14)
		list.add_child(row)
		var text: VBoxContainer = VBoxContainer.new()
		text.size_flags_horizontal = Control.SIZE_EXPAND_FILL
		text.add_theme_constant_override(&"separation", 0)
		row.add_child(text)
		var name_label: Label = UiStyle.label(28, upgrade.display_name)
		text.add_child(name_label)
		var info: Label = UiStyle.label(20)
		info.add_theme_color_override(&"font_color", Color(0.85, 0.82, 0.9))
		text.add_child(info)
		_upgrade_info[upgrade.id] = info
		var button: Button = UiStyle.button("", 24, Vector2(190, 60))
		button.focus_mode = Control.FOCUS_NONE
		button.tooltip_text = upgrade.description
		button.pressed.connect(buy.bind(upgrade))
		row.add_child(button)
		upgrade_buttons[upgrade.id] = button
	return parts[0]


func _build_species() -> Control:
	var parts: Array[Control] = _panel("Dragon")
	var grid: HBoxContainer = HBoxContainer.new()
	grid.add_theme_constant_override(&"separation", 10)
	parts[1].add_child(grid)
	for species: SpeciesData in Meta.species:
		var card: Button = UiStyle.button("", 22, Vector2(140, 150))
		card.icon = species.texture
		card.expand_icon = true
		card.icon_alignment = HORIZONTAL_ALIGNMENT_CENTER
		card.vertical_icon_alignment = VERTICAL_ALIGNMENT_TOP
		card.focus_mode = Control.FOCUS_NONE
		# Espèce verrouillée : silhouette sombre.
		card.add_theme_color_override(&"icon_disabled_color", Color(0.1, 0.07, 0.13, 0.9))
		card.pressed.connect(select_species.bind(species))
		grid.add_child(card)
		species_buttons[species.id] = card
	_species_label = UiStyle.label(24)
	parts[1].add_child(_species_label)
	return parts[0]


func _build_hatchery() -> Control:
	var parts: Array[Control] = _panel("Couvoir")
	parts[0].size_flags_horizontal = Control.SIZE_EXPAND_FILL
	_egg_view = Control.new()
	_egg_view.custom_minimum_size = Vector2(0, 200)
	_egg_view.draw.connect(_draw_egg)
	parts[1].add_child(_egg_view)
	_egg_bar = ProgressBar.new()
	_egg_bar.custom_minimum_size = Vector2(0, 26)
	_egg_bar.show_percentage = false
	_egg_bar.add_theme_stylebox_override(&"background", UiStyle.box(Color(0.1, 0.07, 0.13, 0.85), 10, 3, Color(1, 1, 1, 0.9)))
	var fill: StyleBoxFlat = UiStyle.box(Color(1.0, 0.7, 0.35), 8)
	fill.content_margin_left = 0
	fill.content_margin_right = 0
	_egg_bar.add_theme_stylebox_override(&"fill", fill)
	parts[1].add_child(_egg_bar)
	_egg_label = UiStyle.label(24)
	parts[1].add_child(_egg_label)
	var hint: Label = UiStyle.label(20, "Le couvoir chauffe avec le temps et chaque vague terminée.")
	hint.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	hint.custom_minimum_size = Vector2(380, 0)
	parts[1].add_child(hint)
	hatch_button = UiStyle.button("Faire éclore", 30, Vector2(0, 72))
	hatch_button.focus_mode = Control.FOCUS_NONE
	hatch_button.pressed.connect(func() -> void: hatch())
	parts[1].add_child(hatch_button)
	return parts[0]


func _build_departure() -> Control:
	var parts: Array[Control] = _panel("Départ")
	parts[0].size_flags_horizontal = Control.SIZE_EXPAND_FILL
	var row: HBoxContainer = HBoxContainer.new()
	row.add_theme_constant_override(&"separation", 10)
	parts[1].add_child(row)
	var previous_button: Button = UiStyle.button("<", 30, Vector2(64, 60))
	previous_button.focus_mode = Control.FOCUS_NONE
	previous_button.pressed.connect(cycle_arena.bind(-1))
	row.add_child(previous_button)
	_arena_label = UiStyle.label(30)
	_arena_label.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	_arena_label.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	row.add_child(_arena_label)
	var next_button: Button = UiStyle.button(">", 30, Vector2(64, 60))
	next_button.focus_mode = Control.FOCUS_NONE
	next_button.pressed.connect(cycle_arena.bind(1))
	row.add_child(next_button)
	_arena_description = UiStyle.label(20)
	_arena_description.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	_arena_description.custom_minimum_size = Vector2(380, 70)
	parts[1].add_child(_arena_description)
	var spacer: Control = Control.new()
	spacer.size_flags_vertical = Control.SIZE_EXPAND_FILL
	parts[1].add_child(spacer)
	start_button = UiStyle.button("Partir  [Entrée]", 38, Vector2(0, 96))
	start_button.pressed.connect(start_run)
	parts[1].add_child(start_button)
	menu_button = UiStyle.button("Menu  [Échap]", 28, Vector2(0, 64))
	menu_button.focus_mode = Control.FOCUS_NONE
	menu_button.pressed.connect(back_to_menu)
	parts[1].add_child(menu_button)
	return parts[0]
