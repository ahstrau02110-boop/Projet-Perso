class_name MainMenu
extends Control
## Menu d'accueil : titre, dragon, choix de l'arène (← →), Jouer (Entrée), Grimoire, Quitter (hors web).

const BACKGROUND: Color = Color(0.96, 0.88, 0.72)
const TITLE_COLOR: Color = Color(0.91, 0.27, 0.24)
const TITLE_OUTLINE: Color = Color(0.48, 0.12, 0.17)
const ARENAS_DIR: String = "res://data/arenas"

@export var game_scene: PackedScene
@export var species: SpeciesData

var play_button: Button
var quit_button: Button
var grimoire_button: Button
var grimoire: GrimoirePanel
var arenas: Array[ArenaData] = []
var arena_index: int = 0

var _arena_name: Label
var _arena_description: Label

var _dragon: TextureRect
var _time: float = 0.0


func _ready() -> void:
	get_tree().paused = false
	set_anchors_preset(Control.PRESET_FULL_RECT)
	for res: Resource in DataLoader.load_all(ARENAS_DIR):
		arenas.append(res as ArenaData)
	_build()
	var previous: int = arenas.find(GameState.selected_arena)
	select_arena(maxi(previous, 0))
	play_button.grab_focus()


func play() -> void:
	GameState.selected_arena = selected_arena()
	get_tree().change_scene_to_packed(game_scene)


func selected_arena() -> ArenaData:
	return arenas[arena_index] if not arenas.is_empty() else null


func select_arena(index: int) -> void:
	if arenas.is_empty():
		return
	arena_index = posmod(index, arenas.size())
	var data: ArenaData = arenas[arena_index]
	_arena_name.text = "Arène : %s" % data.display_name
	_arena_description.text = data.description


func _process(delta: float) -> void:
	_time += delta
	_dragon.position.y = sin(_time * 2.2) * 10.0
	_dragon.rotation = sin(_time * 1.1) * 0.04


func _unhandled_input(event: InputEvent) -> void:
	if grimoire.visible:
		return
	var key: InputEventKey = event as InputEventKey
	if key == null or not key.pressed:
		return
	match key.physical_keycode:
		KEY_ENTER, KEY_KP_ENTER:
			play()
		KEY_LEFT, KEY_A, KEY_Q:
			select_arena(arena_index - 1)
		KEY_RIGHT, KEY_D:
			select_arena(arena_index + 1)


func _build() -> void:
	var background: ColorRect = ColorRect.new()
	background.color = BACKGROUND
	background.set_anchors_preset(Control.PRESET_FULL_RECT)
	add_child(background)
	var center: CenterContainer = CenterContainer.new()
	center.set_anchors_preset(Control.PRESET_FULL_RECT)
	add_child(center)
	var column: VBoxContainer = VBoxContainer.new()
	column.add_theme_constant_override(&"separation", 18)
	center.add_child(column)

	var title: Label = UiStyle.label(140, "Dragonnet", false)
	title.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	title.add_theme_color_override(&"font_color", TITLE_COLOR)
	title.add_theme_color_override(&"font_outline_color", TITLE_OUTLINE)
	title.add_theme_constant_override(&"outline_size", 28)
	column.add_child(title)

	# Le dragon flotte dans un conteneur fixe pour ne pas décaler les boutons.
	var holder: Control = Control.new()
	holder.custom_minimum_size = Vector2(340, 290)
	holder.size_flags_horizontal = Control.SIZE_SHRINK_CENTER
	holder.mouse_filter = Control.MOUSE_FILTER_IGNORE
	column.add_child(holder)
	_dragon = TextureRect.new()
	_dragon.texture = species.texture if species != null else null
	_dragon.texture_filter = CanvasItem.TEXTURE_FILTER_LINEAR_WITH_MIPMAPS
	_dragon.expand_mode = TextureRect.EXPAND_IGNORE_SIZE
	_dragon.stretch_mode = TextureRect.STRETCH_KEEP_ASPECT_CENTERED
	_dragon.size = holder.custom_minimum_size
	_dragon.pivot_offset = _dragon.size * 0.5
	_dragon.mouse_filter = Control.MOUSE_FILTER_IGNORE
	holder.add_child(_dragon)

	var arena_row: HBoxContainer = HBoxContainer.new()
	arena_row.alignment = BoxContainer.ALIGNMENT_CENTER
	arena_row.add_theme_constant_override(&"separation", 18)
	column.add_child(arena_row)
	var previous_button: Button = UiStyle.button("<", 36, Vector2(80, 72))
	previous_button.focus_mode = Control.FOCUS_NONE
	previous_button.pressed.connect(func() -> void: select_arena(arena_index - 1))
	arena_row.add_child(previous_button)
	_arena_name = UiStyle.label(40)
	_arena_name.custom_minimum_size = Vector2(520, 0)
	_arena_name.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	arena_row.add_child(_arena_name)
	var next_button: Button = UiStyle.button(">", 36, Vector2(80, 72))
	next_button.focus_mode = Control.FOCUS_NONE
	next_button.pressed.connect(func() -> void: select_arena(arena_index + 1))
	arena_row.add_child(next_button)
	_arena_description = UiStyle.label(24)
	_arena_description.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	column.add_child(_arena_description)

	play_button = UiStyle.button("Jouer  [Entrée]", 44, Vector2(440, 100))
	play_button.size_flags_horizontal = Control.SIZE_SHRINK_CENTER
	play_button.pressed.connect(play)
	column.add_child(play_button)
	grimoire_button = UiStyle.button("Grimoire", 36, Vector2(440, 84))
	grimoire_button.size_flags_horizontal = Control.SIZE_SHRINK_CENTER
	column.add_child(grimoire_button)
	quit_button = UiStyle.button("Quitter", 36, Vector2(440, 84))
	quit_button.size_flags_horizontal = Control.SIZE_SHRINK_CENTER
	quit_button.pressed.connect(func() -> void: get_tree().quit())
	# Dans un navigateur, quitter n'a pas de sens.
	quit_button.visible = not OS.has_feature("web")
	column.add_child(quit_button)

	grimoire = GrimoirePanel.new()
	add_child(grimoire)
	grimoire_button.pressed.connect(grimoire.open)
	grimoire.closed.connect(grimoire_button.grab_focus)
