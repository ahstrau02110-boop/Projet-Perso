extends GutTest
## Migrations successives (registre injecté) + fusion des valeurs par défaut.


func _v1_to_v2(d: Dictionary) -> Dictionary:
	# v2 : "gold" passe de la racine vers currencies
	d["currencies"] = {"gold": d.get("gold", 0)}
	d.erase("gold")
	return d


func _v2_to_v3(d: Dictionary) -> Dictionary:
	# v3 : les volumes passent en ‰
	d["settings"] = {"music_volume": int(d.get("music", 1.0) * 1000)}
	d.erase("music")
	return d


func test_chaine_complete() -> void:
	var m := SaveMigrator.new(3, {1: _v1_to_v2, 2: _v2_to_v3})
	var r := m.migrate({"gold": 50, "music": 0.5}, 1)
	assert_true(r["ok"])
	assert_eq(r["data"], {"currencies": {"gold": 50}, "settings": {"music_volume": 500}})
	assert_eq(r["to"], 3)


func test_depart_intermediaire() -> void:
	var m := SaveMigrator.new(3, {1: _v1_to_v2, 2: _v2_to_v3})
	var r := m.migrate({"currencies": {"gold": 1}, "music": 1.0}, 2)
	assert_eq(r["data"]["settings"]["music_volume"], 1000)


func test_deja_a_jour() -> void:
	var m := SaveMigrator.new(1, {})
	var r := m.migrate({"a": 1}, 1)
	assert_true(r["ok"])
	assert_eq(r["data"], {"a": 1})


func test_migration_manquante() -> void:
	var m := SaveMigrator.new(3, {1: _v1_to_v2})
	var r := m.migrate({}, 1)
	assert_false(r["ok"])
	assert_string_contains(r["error"], "v2 -> v3")


func test_version_future_refusee() -> void:
	var r := SaveMigrator.new(2, {}).migrate({}, 5)
	assert_false(r["ok"])
	assert_string_contains(r["error"], "plus récente")


func test_source_non_modifiee() -> void:
	var src := {"gold": 7}
	SaveMigrator.new(2, {1: _v1_to_v2}).migrate(src, 1)
	assert_eq(src, {"gold": 7}, "la migration travaille sur une copie")


func test_fusion_defauts() -> void:
	var out := SaveManager.deep_merge_defaults(
		{"settings": {"gyro": false}, "x": 1},
		{"settings": {"gyro": true, "haptics": true}, "currencies": {"gold": 0}})
	assert_eq(out, {"settings": {"gyro": false, "haptics": true}, "x": 1, "currencies": {"gold": 0}})


func test_registre_reel_couvre_toutes_les_versions() -> void:
	var reg := SaveSchema.registry()
	assert_eq(SaveMigrator.new(SaveSchema.VERSION, reg).migrate({}, 1)["ok"], true, "chaîne v1 -> courante complète")
	for v in range(1, SaveSchema.VERSION):
		assert_true(reg.has(v), "migration v%d -> v%d manquante" % [v, v + 1])
