class_name HeroesScreen
extends BaseScreen
## Écran Héros : collection en grille de cartes, puissance d'équipe, ouverture de la fiche.

var _grid: GridContainer
var _power: Label


static func make() -> HeroesScreen:
	var s := HeroesScreen.new()
	s.screen_id = &"heroes"
	s.title_key = "screen.heroes.title"
	s.empty_key = ""
	s.full_backdrop = true
	return s


func _ready() -> void:
	super._ready()
	_power = UiKit.label("", &"CurrencyLabel", false)
	_power.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	column.add_child(_power)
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
	var ids: Array = gs.heroes().keys()
	# tri : rareté puis puissance
	var order := {"legendary": 0, "epic": 1, "rare": 2, "common": 3}
	ids.sort_custom(func(a: String, b: String) -> bool:
		var ra: int = order[GameData.hero(a).rarity]
		var rb: int = order[GameData.hero(b).rarity]
		if ra != rb:
			return ra < rb
		return HeroProgression.power(prog.final_stats(gs, a)) > HeroProgression.power(prog.final_stats(gs, b)))
	for id in ids:
		var card := HeroCard.new()
		card.hero_id = id
		card.pressed.connect(_open.bind(id))
		_grid.add_child(card)
	_power.text = tr("heroes.power") % NumberFormat.compact(prog.team_power(gs))


func _open(hero_id: String) -> void:
	var d := HeroDetail.new()
	d.hero_id = hero_id
	add_child(d)
