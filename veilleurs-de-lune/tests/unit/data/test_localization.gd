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


func test_aucun_texte_en_dur_dans_les_scripts() -> void:
	var offenders := TextLint.scan_scripts("res://scripts")
	assert_eq(offenders, PackedStringArray(), "utiliser des clés de loc dans le code UI")


func test_lint_detecte_un_texte_en_dur() -> void:
	DirAccess.make_dir_recursive_absolute("user://lint")
	var f := FileAccess.open("user://lint/x.gd", FileAccess.WRITE)
	f.store_string('label.text = "Bonjour"\nb.text = "nav.heroes"\n')
	f.close()
	var r := TextLint.scan_scripts("user://lint")
	assert_eq(r.size(), 1)
	DirAccess.remove_absolute("user://lint/x.gd")


func test_cles_utilisees_dans_le_code_existent() -> void:
	var re := RegEx.create_from_string("\"((?:nav|screen|home|common|popup|settings|boot|currency|faction|rarity|role|save)\\.[a-z0-9_.]+)\"")
	var missing: PackedStringArray = []
	for path in TextLint._files("res://scripts", ".gd"):
		for m in re.search_all(FileAccess.get_file_as_string(path)):
			var k := m.get_string(1)
			if k.ends_with(".") or not k.contains("."):
				continue
			if not Loc.has_key(k) and not _is_prefix(k):
				missing.append("%s : %s" % [path, k])
	assert_eq(missing, PackedStringArray())


func _is_prefix(k: String) -> bool:
	for key in Loc.keys:
		if key.begins_with(k + "."):
			return true
	return false
