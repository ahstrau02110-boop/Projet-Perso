extends Node
## Menu d'accueil : contenu, focus clavier, grimoire, Jouer → repaire, scène principale du projet.

const MENU_SCENE: PackedScene = preload("res://scenes/ui/main_menu.tscn")

var _failures: PackedStringArray = []
var _checks: int = 0


func _ready() -> void:
	_check(str(ProjectSettings.get_setting("application/run/main_scene")) == "res://scenes/ui/main_menu.tscn", "le menu est la scène principale")
	var menu: MainMenu = MENU_SCENE.instantiate() as MainMenu
	get_tree().root.add_child.call_deferred(menu)
	await menu.ready
	get_tree().current_scene = menu
	_check(menu.play_button != null and menu.play_button.has_focus(), "Jouer a le focus")
	_check(menu.quit_button.visible == not OS.has_feature("web"), "Quitter masqué seulement sur le web")
	var texture: Texture2D = menu.species.texture
	_check(texture != null and texture.get_width() == 200 and texture.get_height() == 188, "sprite chibi importé en 200×188")
	SaveManager.discover(&"steam")
	menu.grimoire_button.pressed.emit()
	_check(menu.grimoire.visible and menu.grimoire.close_button.has_focus(), "grimoire ouvert")
	_check(menu.grimoire.refresh() == 1, "grimoire : seule la découverte sauvegardée est révélée")
	menu.grimoire.close()
	_check(not menu.grimoire.visible and menu.grimoire_button.has_focus(), "grimoire refermé")
	menu.play_button.pressed.emit()
	for i: int in 3:
		await get_tree().process_frame
	_check(not is_instance_valid(menu), "menu libéré")
	_check(get_tree().current_scene is Lair, "Jouer ouvre le repaire")
	get_tree().current_scene.queue_free()
	await get_tree().process_frame
	TestConfig.report("test_main_menu", _checks, _failures)
	get_tree().quit(0 if _failures.is_empty() else 1)


func _check(condition: bool, message: String) -> void:
	_checks += 1
	if not condition:
		_failures.append(message)
