extends Control
## Écran principal : décor d'accueil en parallaxe, barre de monnaies, barre de
## navigation 5 onglets et transitions animées entre écrans.

const TABS: Array[Dictionary] = [
	{"id": &"heroes", "label_key": "nav.heroes", "icon": "UI-04", "title": "screen.heroes.title", "empty": "screen.heroes.empty"},
	{"id": &"campaign", "label_key": "nav.campaign", "icon": "UI-05", "title": "screen.campaign.title", "empty": "screen.campaign.empty"},
	{"id": &"summon", "label_key": "nav.summon", "icon": "UI-06", "title": "screen.summon.title", "empty": "screen.summon.empty"},
	{"id": &"guild", "label_key": "nav.guild", "icon": "UI-07", "title": "screen.guild.title", "empty": "screen.guild.empty"},
	{"id": &"shop", "label_key": "nav.shop", "icon": "UI-08", "title": "screen.shop.title", "empty": "screen.shop.empty"},
]
## L'onglet Campagne est l'accueil : décor plein écran, pas de voile.
const HOME_TAB := 1
const TRANSITION_S := 0.3
const SLIDE_PX := 140.0

var decor: ParallaxDecor
var nav: NavBar
var _screen_layer: Control
var _current: BaseScreen
var _current_index := -1
var _logo: TextureRect


func _ready() -> void:
	set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
	mouse_filter = Control.MOUSE_FILTER_IGNORE
	decor = ParallaxDecor.new()
	add_child(decor)
	_screen_layer = Control.new()
	_screen_layer.set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
	_screen_layer.mouse_filter = Control.MOUSE_FILTER_IGNORE
	add_child(_screen_layer)
	_build_logo()
	_build_top_bar()
	_build_nav()
	EventBus.screen_change_requested.connect(func(id: StringName) -> void:
		for i in TABS.size():
			if TABS[i]["id"] == id:
				nav.select(i))
	Analytics.log_event("home_shown")


func _build_logo() -> void:
	_logo = TextureRect.new()
	_logo.texture = Assets.texture("LOGO-01")
	_logo.expand_mode = TextureRect.EXPAND_IGNORE_SIZE
	_logo.stretch_mode = TextureRect.STRETCH_KEEP_ASPECT_CENTERED
	_logo.mouse_filter = Control.MOUSE_FILTER_IGNORE
	_logo.anchor_left = 0.5
	_logo.anchor_right = 0.5
	_logo.offset_left = -300
	_logo.offset_right = 300
	_logo.offset_top = 170
	_logo.offset_bottom = 510
	add_child(_logo)


func _build_top_bar() -> void:
	var safe := SafeArea.new()
	safe.apply_bottom = false
	safe.set_anchors_and_offsets_preset(Control.PRESET_TOP_WIDE)
	add_child(safe)
	var m := MarginContainer.new()
	m.mouse_filter = Control.MOUSE_FILTER_IGNORE
	for side in ["left", "right", "top"]:
		m.add_theme_constant_override("margin_" + side, 24)
	safe.add_child(m)
	var row := HBoxContainer.new()
	row.mouse_filter = Control.MOUSE_FILTER_IGNORE
	row.add_theme_constant_override("separation", 14)
	m.add_child(row)
	for cur in ["gold", "gems", "hero_xp"]:
		var pill := CurrencyPill.new()
		pill.currency_id = cur
		row.add_child(pill)
	var spacer := Control.new()
	spacer.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	spacer.mouse_filter = Control.MOUSE_FILTER_IGNORE
	row.add_child(spacer)
	var gear := GameButton.new()
	gear.theme_type_variation = &"FlatButton"
	gear.icon = Assets.texture("UI-15")
	gear.expand_icon = true
	gear.custom_minimum_size = Vector2(96, 96)
	gear.tooltip_text = "popup.settings.title"
	gear.pressed.connect(func() -> void: SettingsPopup.open(self))
	row.add_child(gear)


func _build_nav() -> void:
	var safe := SafeArea.new()
	safe.apply_top = false
	safe.set_anchors_and_offsets_preset(Control.PRESET_BOTTOM_WIDE)
	safe.grow_vertical = Control.GROW_DIRECTION_BEGIN
	add_child(safe)
	nav = NavBar.new()
	nav.tab_selected.connect(_on_tab)
	safe.add_child(nav)
	nav.setup(TABS, Session.return_tab)


func _on_tab(id: StringName, index: int) -> void:
	if index == _current_index:
		return
	var dir := signf(index - _current_index) if _current_index >= 0 else 0.0
	var tab: Dictionary = TABS[index]
	# Accueil : rien par-dessus le décor (l'indication est sur la plateforme)
	var next: BaseScreen
	if id == &"heroes":
		next = HeroesScreen.make()
	elif id == &"summon":
		next = SummonScreen.make()
	else:
		next = BaseScreen.create(id, tab["title"], "" if index == HOME_TAB else tab["empty"], index != HOME_TAB)
	_screen_layer.add_child(next)
	if index == HOME_TAB:
		next.column.add_child(AfkChest.new())
		next.column.add_child(CampaignPanel.new())
	next.modulate.a = 0.0
	next.position.x = dir * SLIDE_PX
	var tw := create_tween().set_parallel().set_trans(Tween.TRANS_CUBIC).set_ease(Tween.EASE_OUT)
	tw.tween_property(next, "modulate:a", 1.0, TRANSITION_S)
	tw.tween_property(next, "position:x", 0.0, TRANSITION_S)
	tw.tween_property(_logo, "modulate:a", 1.0 if index == HOME_TAB else 0.0, TRANSITION_S)
	if _current:
		var old := _current
		tw.tween_property(old, "modulate:a", 0.0, TRANSITION_S * 0.8)
		tw.tween_property(old, "position:x", -dir * SLIDE_PX, TRANSITION_S)
		tw.chain().tween_callback(old.queue_free)
	_current = next
	_current_index = index
	EventBus.screen_changed.emit(id)
	Analytics.log_event("screen_view", {"screen": String(id)})
