extends GutTest
## Polish : chaque son appelé existe (final ou placeholder) ; FR/EN complets et cohérents.

const CODE_DIRS := ["res://scripts"]


func _audio_table() -> Dictionary:
	var errs: PackedStringArray = []
	var v := SchemaValidator.new()
	v.load_schema_dir("res://data/schemas")
	var t: Dictionary = JsonUtil.read_json("res://data/config/audio.json", errs)
	assert_eq(v.validate(t, "audio.schema.json", "audio.json"), PackedStringArray(), "table audio conforme au schéma")
	return t["sounds"]


func test_chaque_son_appele_existe() -> void:
	var table := _audio_table()
	var ids := {}
	var re := RegEx.create_from_string("play_(?:sfx|music)\\(\"([a-z_]+)\"")
	for f in TextLint._files("res://scripts", ".gd"):
		for m in re.search_all(FileAccess.get_file_as_string(f)):
			ids[m.get_string(1)] = true
	for rarity in ["common", "rare", "epic", "legendary"]:
		ids["summon_burst_" + rarity] = true
	ids["ui_tap"] = true
	var d := StateFixture.data()
	for sid in d.skills:
		var p: Dictionary = (d.skills[sid] as SkillDef).presentation
		if p.has("sfx"):
			ids[p["sfx"]] = true
	ids.erase("summon_burst_")
	for id in ids:
		assert_true(table.has(id), "son '%s' déclaré" % id)
		if table.has(id):
			assert_ne(AudioService.resolve(table[id]), "", "fichier du son '%s'" % id)


func test_fr_en_complets_et_memes_jetons() -> void:
	var f := FileAccess.open("res://data/localization/strings.csv", FileAccess.READ)
	f.get_csv_line()
	var tok := RegEx.create_from_string("%[0-9.]*[sdf%]")
	var n := 0
	while not f.eof_reached():
		var row := f.get_csv_line()
		if row.size() < 3 or row[0] == "":
			continue
		n += 1
		assert_ne(row[1].strip_edges(), "", "%s : français manquant" % row[0])
		assert_ne(row[2].strip_edges(), "", "%s : anglais manquant" % row[0])
		var a := tok.search_all(row[1]).map(func(m: RegExMatch) -> String: return m.get_string())
		var b := tok.search_all(row[2]).map(func(m: RegExMatch) -> String: return m.get_string())
		assert_eq(a, b, "%s : mêmes jetons de format en FR et EN" % row[0])
	assert_gt(n, 500)


func test_zones_tactiles_minimales() -> void:
	# boutons créés par UiKit : hauteur ≥ 80 px de canevas (≈ 7 mm sur un écran 6")
	var re := RegEx.create_from_string("UiKit\\.button\\([^\\n]*Vector2\\((\\d+), (\\d+)\\)\\)")
	for f in TextLint._files("res://scripts/ui", ".gd"):
		for m in re.search_all(FileAccess.get_file_as_string(f)):
			assert_gte(int(m.get_string(2)), 80, "%s : bouton trop petit (%s)" % [f, m.get_string()])
