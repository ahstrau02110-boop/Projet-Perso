class_name HeroesScreen
extends BaseScreen
## Écran Héros : collection en grille de cartes, puissance d'équipe, ouverture de la fiche.

var _grid: GridContainer
var _power: Label
var _faction := ""


static func make() -> HeroesScreen:
	var s := HeroesScreen.new()
	s.screen_id = &"heroes"
	s.title_key = "screen.heroes.title"
	s.empty_key = ""
	s.full_backdrop = true
	return s


func _ready() -> void:
	super._ready()
	var top := HBoxContainer.new()
	top.add_theme_constant_override("separation", 12)
	_power = UiKit.label("", &"CurrencyLabel", false)
	_power.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	top.add_child(_power)
	top.add_child(TutorialAnchor.mark(UiKit.button("heroes.team", func() -> void: FormationEditor.open(self), true, Vector2(220, 96)), "heroes:team"))
	column.add_child(top)
	var filters := HBoxContainer.new()
	filters.alignment = BoxContainer.ALIGNMENT_CENTER
	filters.add_theme_constant_override("separation", 8)
	for f in ["", "lune", "sylve", "abysse", "braise", "aube"]:
		var fb := UiKit.button("heroes.all" if f == "" else "faction." + f, func() -> void:
			_faction = f
			_refresh(), f == _faction, Vector2(0, 80))
		fb.add_theme_font_size_override("font_size", 26)
		fb.set_meta("faction", f)
		filters.add_child(fb)
	column.add_child(filters)
	var scroll := ScrollContainer.new()
	scroll.size_flags_vertical = Control.SIZE_EXPAND_FILL
	scroll.horizontal_scroll_mode = ScrollContainer.SCROLL_MODE_DISABLED
	column.add_child(scroll)
	var center := CenterContainer.new()
	center.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	scroll.add_child(center)
	_grid = GridContainer.new()
	_grid.columns = 3
	_grid.add_theme_constant_override("h_separation", 20)
	_grid.add_theme_constant_override("v_separation", 20)
	center.add_child(_grid)
	EventBus.game_state_changed.connect(_refresh)
	_refresh()


func _refresh() -> void:
	if not is_inside_tree():
		return
	for c in _grid.get_children():
		c.queue_free()
	var gs := SaveService.game()
	var prog := HeroProgression.new(GameData.loader)
	for fb in column.get_child(column.get_child_count() - 2).get_children():
		(fb as GameButton).theme_type_variation = &"Button" if fb.get_meta("faction") == _faction else &"SecondaryButton"
	var ids: Array = GameData.loader.heroes.keys().filter(func(h: String) -> bool:
		return _faction == "" or GameData.hero(h).faction == _faction)
	# tri : rareté puis puissance
	var order := {"legendary": 0, "epic": 1, "rare": 2, "common": 3}
	ids.sort_custom(func(a: String, b: String) -> bool:
		if gs.has_hero(a) != gs.has_hero(b):
			return gs.has_hero(a)
		if not gs.has_hero(a):
			return order[GameData.hero(a).rarity] < order[GameData.hero(b).rarity]
		var ra: int = order[GameData.hero(a).rarity]
		var rb: int = order[GameData.hero(b).rarity]
		if ra != rb:
			return ra < rb
		return HeroProgression.power(prog.final_stats(gs, a)) > HeroProgression.power(prog.final_stats(gs, b)))
	for id in ids:
		var card := HeroCard.new()
		card.hero_id = id
		if gs.has_hero(id):
			card.pressed.connect(_open.bind(id))
		if _grid.get_child_count() == 0:
			TutorialAnchor.mark(card, "heroes:first_card")
		_grid.add_child(card)
	_power.text = tr("heroes.power") % NumberFormat.compact(prog.team_power(gs))


func _open(hero_id: String) -> void:
	var d := HeroDetail.new()
	d.hero_id = hero_id
	add_child(d)
	EventBus.tutorial_event.emit("hero_opened")
