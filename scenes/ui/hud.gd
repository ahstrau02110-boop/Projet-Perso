class_name Hud
extends Control
## HUD de run : PV, XP/niveau, or, vague + chrono, barre de boss, compteurs.

var _hp_bar: ProgressBar
var _hp_label: Label
var _xp_bar: ProgressBar
var _level_label: Label
var _gold_label: Label
var _sets_label: Label
var _wave_label: Label
var _timer_label: Label
var _boss_box: VBoxContainer
var _boss_name: Label
var _boss_bar: ProgressBar
var _info_label: Label
var _info_refresh: float = 0.0
var _boss_wave: bool = false
var _toast: Label
var _toast_time: float = 0.0

const TOAST_DURATION: float = 2.2


func _ready() -> void:
	set_anchors_preset(Control.PRESET_FULL_RECT)
	mouse_filter = Control.MOUSE_FILTER_IGNORE
	_build()
	Events.player_hp_changed.connect(_on_hp_changed)
	Events.xp_changed.connect(_on_xp_changed)
	Events.gold_changed.connect(_on_gold_changed)
	Events.wave_started.connect(_on_wave_started)
	Events.wave_ended.connect(func(_plan: WavePlan) -> void: _boss_box.visible = false)
	Events.boss_spawned.connect(_on_boss_spawned)
	Events.boss_hp_changed.connect(_on_boss_hp_changed)
	Events.boss_died.connect(func(_data: EnemyData) -> void: _boss_box.visible = false)
	Events.dragon_evolved.connect(_on_dragon_evolved)
	Events.inventory_changed.connect(_refresh_sets)
	Events.weapon_fused.connect(func(resource: Resource, first: bool) -> void:
		var fusion: FusionData = resource as FusionData
		show_toast("Fusion : %s !%s" % [fusion.result.display_name, " (+%d gemmes)" % fusion.gem_reward if first else ""]))
	Events.reaction_discovered.connect(func(reaction: ReactionData, _at: Vector2) -> void:
		show_toast("Découverte : %s ! (+%d gemmes)" % [reaction.display_name, reaction.gem_reward]))


func _process(delta: float) -> void:
	if _toast_time > 0.0:
		_toast_time -= delta
		_toast.modulate.a = clampf(_toast_time / 0.5, 0.0, 1.0)
		_toast.visible = _toast_time > 0.0
	_timer_label.text = "BOSS" if _boss_wave else UiStyle.format_time(ceilf(GameState.wave_time_left))
	_info_refresh -= delta
	if _info_refresh > 0.0:
		return
	_info_refresh = 0.25
	var pool: NodePool = PoolRegistry.get_pool(PoolRegistry.ENEMIES)
	var alive: int = pool.active.size() if pool != null else 0
	_info_label.text = "Ennemis : %d\nVaincus : %d\nFPS : %d" % [alive, GameState.kills, Engine.get_frames_per_second()]


static func format_time(seconds: float) -> String:
	return UiStyle.format_time(seconds)


func _on_hp_changed(current: float, maximum: float) -> void:
	_hp_bar.max_value = maximum
	_hp_bar.value = current
	_hp_label.text = "%d / %d" % [ceili(current), roundi(maximum)]


func _on_xp_changed(current: float, required: float, level: int) -> void:
	_xp_bar.max_value = required
	_xp_bar.value = current
	_level_label.text = "Niv. %d" % level


func _on_gold_changed(amount: int) -> void:
	_gold_label.text = "Or : %d" % amount


## Sets actifs : « Feu 4 · Glace 2 » (points, seulement si au moins un palier est atteint).
func _refresh_sets() -> void:
	var parts: PackedStringArray = []
	for element_set: ElementSetData in GameState.synergies.sets:
		if GameState.synergies.tier_count(element_set.element) > 0:
			parts.append("%s %d" % [element_set.display_name, GameState.synergies.points_of(element_set.element)])
	_sets_label.text = "  ·  ".join(parts)


func _on_wave_started(plan: WavePlan) -> void:
	_boss_wave = plan.has_boss()
	if plan.tier > 0:
		_wave_label.text = "Vague %d  ·  Infini %d" % [plan.number, plan.tier]
	else:
		_wave_label.text = "Vague %d / %d" % [plan.number, GameState.config.waves_per_tier()]


func _on_dragon_evolved(stage: DragonStageData) -> void:
	show_toast("Évolution : " + stage.display_name)


func show_toast(text: String) -> void:
	_toast.text = text
	_toast_time = TOAST_DURATION
	_toast.visible = true


func toast_text() -> String:
	return _toast.text if _toast.visible else ""


func _on_boss_spawned(data: EnemyData) -> void:
	_boss_name.text = data.display_name
	_boss_box.visible = true


func _on_boss_hp_changed(current: float, maximum: float) -> void:
	_boss_bar.max_value = maximum
	_boss_bar.value = current


func _build() -> void:
	var top_left: VBoxContainer = VBoxContainer.new()
	top_left.position = Vector2(32, 28)
	top_left.add_theme_constant_override(&"separation", 10)
	add_child(top_left)

	_hp_bar = _make_bar(Vector2(420, 40), Color(0.92, 0.28, 0.35))
	top_left.add_child(_hp_bar)
	_hp_label = UiStyle.label(26)
	_hp_label.set_anchors_preset(Control.PRESET_FULL_RECT)
	_hp_label.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	_hp_label.vertical_alignment = VERTICAL_ALIGNMENT_CENTER
	_hp_bar.add_child(_hp_label)

	var xp_row: HBoxContainer = HBoxContainer.new()
	xp_row.add_theme_constant_override(&"separation", 12)
	top_left.add_child(xp_row)
	_level_label = UiStyle.label(26)
	_level_label.custom_minimum_size = Vector2(90, 0)
	xp_row.add_child(_level_label)
	_xp_bar = _make_bar(Vector2(318, 22), Color(0.35, 0.9, 0.55))
	_xp_bar.size_flags_vertical = Control.SIZE_SHRINK_CENTER
	xp_row.add_child(_xp_bar)

	_gold_label = UiStyle.label(30, "Or : 0")
	_gold_label.add_theme_color_override(&"font_color", UiStyle.GOLD)
	top_left.add_child(_gold_label)
	_sets_label = UiStyle.label(24)
	top_left.add_child(_sets_label)

	var top_center: VBoxContainer = VBoxContainer.new()
	top_center.set_anchors_preset(Control.PRESET_CENTER_TOP)
	top_center.position = Vector2(-350, 16)
	top_center.custom_minimum_size = Vector2(700, 0)
	top_center.alignment = BoxContainer.ALIGNMENT_BEGIN
	top_center.mouse_filter = Control.MOUSE_FILTER_IGNORE
	add_child(top_center)
	_wave_label = UiStyle.label(30)
	_wave_label.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	top_center.add_child(_wave_label)
	_timer_label = UiStyle.label(52)
	_timer_label.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	top_center.add_child(_timer_label)

	_boss_box = VBoxContainer.new()
	_boss_box.visible = false
	_boss_box.mouse_filter = Control.MOUSE_FILTER_IGNORE
	top_center.add_child(_boss_box)
	_boss_name = UiStyle.label(28)
	_boss_name.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	_boss_box.add_child(_boss_name)
	_boss_bar = _make_bar(Vector2(700, 30), Color(0.75, 0.3, 0.95))
	_boss_box.add_child(_boss_bar)

	_info_label = UiStyle.label(24)
	_info_label.set_anchors_preset(Control.PRESET_TOP_RIGHT)
	_info_label.position = Vector2(-292, 28)
	_info_label.custom_minimum_size = Vector2(260, 0)
	_info_label.horizontal_alignment = HORIZONTAL_ALIGNMENT_RIGHT
	add_child(_info_label)

	_toast = UiStyle.label(44)
	_toast.add_theme_color_override(&"font_color", UiStyle.GOLD)
	_toast.set_anchors_preset(Control.PRESET_CENTER)
	_toast.position = Vector2(-450, -260)
	_toast.custom_minimum_size = Vector2(900, 0)
	_toast.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	_toast.visible = false
	add_child(_toast)


func _make_bar(bar_size: Vector2, fill_color: Color) -> ProgressBar:
	var bar: ProgressBar = ProgressBar.new()
	bar.custom_minimum_size = bar_size
	bar.show_percentage = false
	bar.mouse_filter = Control.MOUSE_FILTER_IGNORE
	bar.add_theme_stylebox_override(&"background", UiStyle.box(Color(0.1, 0.07, 0.13, 0.85), 10, 3, Color(1, 1, 1, 0.9)))
	var fill: StyleBoxFlat = UiStyle.box(fill_color, 8)
	fill.content_margin_left = 0
	fill.content_margin_right = 0
	fill.content_margin_top = 0
	fill.content_margin_bottom = 0
	bar.add_theme_stylebox_override(&"fill", fill)
	return bar
