class_name MainMenu
extends Control
## Menu d'accueil : titre, dragon choisi, Jouer (Entrée → repaire), Grimoire, Quitter (hors web).

const BACKGROUND: Color = Color(0.96, 0.88, 0.72)
const TITLE_COLOR: Color = Color(0.91, 0.27, 0.24)
const TITLE_OUTLINE: Color = Color(0.48, 0.12, 0.17)
const LAIR_SCENE: String = "res://scenes/lair/lair.tscn"

var play_button: Button
var quit_button: Button
var grimoire_button: Button
var grimoire: GrimoirePanel
var species: SpeciesData

var _dragon: TextureRect
var _time: float = 0.0


func _ready() -> void:
	get_tree().paused = false
	set_anchors_preset(Control.PRESET_FULL_RECT)
	species = Meta.selected_species()
	_build()
	play_button.grab_focus()


func play() -> void:
	get_tree().change_scene_to_file(LAIR_SCENE)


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
	if key.physical_keycode == KEY_ENTER or key.physical_keycode == KEY_KP_ENTER:
		get_viewport().set_input_as_handled()
		play()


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
	holder.custom_minimum_size = Vector2(400, 380)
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
