class_name Hud
extends Control
## HUD de run : PV, XP/niveau, chrono, compteurs. Alimenté uniquement par Events/GameState.

var _hp_bar: ProgressBar
var _hp_label: Label
var _xp_bar: ProgressBar
var _level_label: Label
var _timer_label: Label
var _info_label: Label
var _info_refresh: float = 0.0


func _ready() -> void:
	set_anchors_preset(Control.PRESET_FULL_RECT)
	mouse_filter = Control.MOUSE_FILTER_IGNORE
	_build()
	Events.player_hp_changed.connect(_on_hp_changed)
	Events.xp_changed.connect(_on_xp_changed)


func _process(delta: float) -> void:
	_timer_label.text = format_time(GameState.run_time)
	_info_refresh -= delta
	if _info_refresh > 0.0:
		return
	_info_refresh = 0.25
	var pool: NodePool = PoolRegistry.get_pool(PoolRegistry.ENEMIES)
	var alive: int = pool.active.size() if pool != null else 0
	_info_label.text = "Ennemis : %d\nVaincus : %d\nFPS : %d" % [alive, GameState.kills, Engine.get_frames_per_second()]


static func format_time(seconds: float) -> String:
	var total: int = floori(seconds)
	@warning_ignore("integer_division")
	return "%02d:%02d" % [total / 60, total % 60]


func _on_hp_changed(current: float, maximum: float) -> void:
	_hp_bar.max_value = maximum
	_hp_bar.value = current
	_hp_label.text = "%d / %d" % [ceili(current), roundi(maximum)]


func _on_xp_changed(current: float, required: float, level: int) -> void:
	_xp_bar.max_value = required
	_xp_bar.value = current
	_level_label.text = "Niv. %d" % level


func _build() -> void:
	var top_left: VBoxContainer = VBoxContainer.new()
	top_left.position = Vector2(32, 28)
	top_left.add_theme_constant_override(&"separation", 10)
	add_child(top_left)

	_hp_bar = _make_bar(Vector2(420, 40), Color(0.92, 0.28, 0.35))
	top_left.add_child(_hp_bar)
	_hp_label = _make_label(26)
	_hp_label.set_anchors_preset(Control.PRESET_FULL_RECT)
	_hp_label.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	_hp_label.vertical_alignment = VERTICAL_ALIGNMENT_CENTER
	_hp_bar.add_child(_hp_label)

	var xp_row: HBoxContainer = HBoxContainer.new()
	xp_row.add_theme_constant_override(&"separation", 12)
	top_left.add_child(xp_row)
	_level_label = _make_label(26)
	_level_label.custom_minimum_size = Vector2(90, 0)
	xp_row.add_child(_level_label)
	_xp_bar = _make_bar(Vector2(318, 22), Color(0.35, 0.9, 0.55))
	_xp_bar.size_flags_vertical = Control.SIZE_SHRINK_CENTER
	xp_row.add_child(_xp_bar)

	_timer_label = _make_label(48)
	_timer_label.set_anchors_preset(Control.PRESET_CENTER_TOP)
	_timer_label.position = Vector2(-80, 24)
	_timer_label.custom_minimum_size = Vector2(160, 0)
	_timer_label.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	add_child(_timer_label)

	_info_label = _make_label(24)
	_info_label.set_anchors_preset(Control.PRESET_TOP_RIGHT)
	_info_label.position = Vector2(-292, 28)
	_info_label.custom_minimum_size = Vector2(260, 0)
	_info_label.horizontal_alignment = HORIZONTAL_ALIGNMENT_RIGHT
	add_child(_info_label)


func _make_bar(bar_size: Vector2, fill_color: Color) -> ProgressBar:
	var bar: ProgressBar = ProgressBar.new()
	bar.custom_minimum_size = bar_size
	bar.show_percentage = false
	bar.mouse_filter = Control.MOUSE_FILTER_IGNORE
	var background: StyleBoxFlat = StyleBoxFlat.new()
	background.bg_color = Color(0.1, 0.07, 0.13, 0.85)
	background.set_corner_radius_all(10)
	background.set_border_width_all(3)
	background.border_color = Color(1, 1, 1, 0.9)
	var fill: StyleBoxFlat = StyleBoxFlat.new()
	fill.bg_color = fill_color
	fill.set_corner_radius_all(8)
	bar.add_theme_stylebox_override(&"background", background)
	bar.add_theme_stylebox_override(&"fill", fill)
	return bar


static func _make_label(font_size: int) -> Label:
	var label: Label = Label.new()
	label.add_theme_font_size_override(&"font_size", font_size)
	label.add_theme_color_override(&"font_outline_color", Color(0.1, 0.07, 0.13))
	label.add_theme_constant_override(&"outline_size", 8)
	label.mouse_filter = Control.MOUSE_FILTER_IGNORE
	return label
