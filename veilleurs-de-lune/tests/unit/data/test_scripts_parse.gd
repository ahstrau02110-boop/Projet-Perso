extends GutTest
## Tous les scripts du jeu se chargent sans erreur d'analyse (y compris ceux sans
## class_name, que l'import ne vérifie pas).


func test_scripts_chargent() -> void:
	var bad: PackedStringArray = []
	for path in TextLint._files("res://scripts", ".gd"):
		var s: GDScript = load(path)
		if s == null or not s.can_instantiate():
			bad.append(path)
	assert_eq(bad, PackedStringArray())


func test_scenes_chargent() -> void:
	for path in TextLint._files("res://scenes", ".tscn"):
		var p: PackedScene = load(path)
		assert_not_null(p, path)
		if p:
			assert_true(p.can_instantiate(), path)
