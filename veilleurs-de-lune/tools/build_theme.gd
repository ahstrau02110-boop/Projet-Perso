extends SceneTree
## Régénère assets/ui/theme/game_theme.tres depuis le registre d'assets.
##   godot --headless --path . -s tools/build_theme.gd


func _init() -> void:
	var loader := DataLoader.new("res://data")
	if not loader.load_all():
		printerr("Données invalides, thème non généré")
		quit(1)
		return
	var theme := ThemeBuilder.new(loader.asset_registry).build()
	DirAccess.make_dir_recursive_absolute(ThemeBuilder.OUTPUT.get_base_dir())
	var err := ResourceSaver.save(theme, ThemeBuilder.OUTPUT)
	print("Thème : ", ThemeBuilder.OUTPUT, " -> ", error_string(err))
	quit(0 if err == OK else 1)
