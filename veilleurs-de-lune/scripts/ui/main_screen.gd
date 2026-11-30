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
var _overlay_layer: Control
var _mode_screen: ModeScreen
## onglet -> fonction à débloquer
const TAB_FEATURES := {2: "summon", 3: "guild", 4: "shop"}


func _ready() -> void:
	set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
	mouse_filter = Control.MOUSE_FILTER_IGNORE
	decor = ParallaxDecor.new()
	add_child(decor)
	_screen_layer = Control.new()
	_screen_layer.set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
	_screen_layer.mouse_filter = Control.MOUSE_FILTER_IGNORE
	add_child(_screen_layer)
	_overlay_layer = Control.new()
	_overlay_layer.set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
	_overlay_layer.mouse_filter = Control.MOUSE_FILTER_IGNORE
	add_child(_overlay_layer)
	_build_logo()
	_build_top_bar()
	_build_nav()
	EventBus.screen_change_requested.connect(func(id: StringName) -> void:
		for i in TABS.size():
			if TABS[i]["id"] == id:
				nav.select(i))
	nav.locked_pressed.connect(_on_locked_tab)
	EventBus.game_state_changed.connect(_apply_locks)
	_daily_refresh()
	_apply_locks()
	Analytics.log_event("home_shown")
	AudioService.play_music("music_home")
	if Session.return_overlay != "" and _current_index == HOME_TAB:
		open_mode(Session.return_overlay)
	Session.return_overlay = ""
	Onboarding.attach(self)


## Nouvelle journée : quêtes réinitialisées (connexion comptée), offres datées suivies.
func _daily_refresh() -> void:
	if not SaveService.is_ready():
		return
	var gs := SaveService.game()
	var now := int(BackendService.impl.server_time()["unix"])
	QuestService.new(GameData.loader).refresh(gs, now)
	ShopService.new(GameData.loader).track_unlocks(gs, now)
	SaveService.commit()


func _apply_locks() -> void:
	if not SaveService.is_ready() or nav == null:
		return
	var u := Unlocks.new(GameData.loader)
	for i in TAB_FEATURES:
		nav.set_locked(i, not u.is_unlocked(SaveService.game(), TAB_FEATURES[i]))


func _on_locked_tab(index: int) -> void:
	var u := Unlocks.new(GameData.loader)
	var st: StageDef = GameData.stage(u.required_stage(TAB_FEATURES[index]))
	UiKit.toast(self, "unlock.requires", [GameData.chapter(st.chapter).index, st.index])


## Tour, Donjons (écrans par-dessus l'accueil) ou Quêtes (popup).
func open_mode(id: String) -> void:
	if id == "quests":
		QuestsPopup.open(self)
		return
	if _mode_screen and is_instance_valid(_mode_screen):
		_mode_screen.queue_free()
	match id:
		"tower": _mode_screen = TowerScreen.make()
		"arena": _mode_screen = ArenaScreen.make()
		_: _mode_screen = DungeonScreen.make()
	_overlay_layer.add_child(_mode_screen)
	create_tween().tween_property(_logo, "modulate:a", 0.0, 0.2)
	# l'écran d'accueil est masqué dessous (lisibilité), le décor reste visible
	var under := _current
	if under:
		under.visible = false
	_mode_screen.closed_screen.connect(func() -> void:
		if is_instance_valid(under):
			under.visible = true
		if _current_index == HOME_TAB:
			create_tween().tween_property(_logo, "modulate:a", 1.0, 0.2))
	EventBus.tutorial_event.emit("mode:" + id)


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
	elif id == &"shop":
		next = ShopScreen.make()
	elif id == &"guild":
		next = GuildScreen.make()
	else:
		next = BaseScreen.create(id, tab["title"], "" if index == HOME_TAB else tab["empty"], index != HOME_TAB)
	_screen_layer.add_child(next)
	if _mode_screen and is_instance_valid(_mode_screen):
		_mode_screen.close_screen()
	if index == HOME_TAB:
		var modes := ModesBar.new()
		modes.mode_pressed.connect(open_mode)
		next.column.add_child(modes)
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
