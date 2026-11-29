extends GutTest
## Localisation : CSV complet FR/EN, et aucun texte en dur dans les scènes.


func test_csv_complet() -> void:
	var errs: PackedStringArray = Loc.load_csv("res://data/localization/strings.csv")
	assert_eq(errs, PackedStringArray(), "toutes les clés ont FR et EN, sans doublon")


func test_bascule_de_langue() -> void:
	Loc.set_locale("en")
	assert_eq(tr("nav.heroes"), "Heroes")
	Loc.set_locale("fr")
	assert_eq(tr("nav.heroes"), "Héros")


func test_aucun_texte_en_dur_dans_les_scenes() -> void:
	var offenders := TextLint.scan("res://scenes")
	assert_eq(offenders, PackedStringArray(), "les textes visibles doivent être des clés de loc")


func test_cles_des_scenes_existent() -> void:
	var missing := TextLint.unknown_keys("res://scenes", Loc.keys)
	assert_eq(missing, PackedStringArray())
