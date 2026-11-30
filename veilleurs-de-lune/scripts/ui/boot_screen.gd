extends Control
## Démarrage : vérifie les données, charge la sauvegarde, applique les paramètres,
## puis ouvre l'écran principal en fondu.

const MAIN_SCENE := "res://scenes/main/main.tscn"

@onready var _logo: TextureRect = $Center/VBox/Logo
@onready var _status: Label = $Center/VBox/Status


func _ready() -> void:
	_logo.texture = Assets.texture("LOGO-01")
	_logo.pivot_offset = _logo.custom_minimum_size / 2
	var pulse := create_tween().set_loops()
	pulse.tween_property(_logo, "modulate", Color(1.15, 1.1, 1.25), 1.2).set_trans(Tween.TRANS_SINE)
	pulse.tween_property(_logo, "modulate", Color.WHITE, 1.2).set_trans(Tween.TRANS_SINE)
	await get_tree().process_frame
	if not GameData.is_valid:
		_status.text = "boot.data_error"
		_status.add_theme_color_override("font_color", Palette.PINK)
		return
	var prog := HeroProgression.new(GameData.loader)
	var starters := {}
	for e in GameData.loader.starting_team.get("heroes", []):
		starters[e["hero"]] = prog.start_stars(e["hero"])
	SaveService.boot(GameData.rules()["new_player"], starters, GameData.loader.starting_team.get("heroes", []))
	var locale: String = SaveService.get_setting("locale")
	if locale != "":
		Loc.set_locale(locale)
	EventBus.settings_changed.emit(SaveService.state()["settings"])
	EventBus.currencies_changed.emit(SaveService.state()["currencies"])
	await get_tree().create_timer(0.6).timeout
	var tw := create_tween()
	tw.tween_property(self, "modulate:a", 0.0, 0.35)
	await tw.finished
	get_tree().change_scene_to_file(MAIN_SCENE)
