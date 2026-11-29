extends GutTest
## Registre d'assets : variantes, repli placeholder, statut.

var reg: AssetRegistry


func before_each() -> void:
	reg = AssetRegistry.new()
	reg.load_from_dict({"assets": {
		"A-01": {"path": "res://assets/fonts/cinzel_decorative_bold.ttf", "phase": "P0"},
		"A-02": {"path": "res://tests/fixtures/assets/x_{variant}.png", "phase": "P0", "variants": ["on", "off"]},
		"A-03": {"path": "res://assets/nulle_part/rien.png", "phase": "P0"},
	}})


func test_chemins_de_variantes() -> void:
	assert_eq(reg.target_paths("A-02"), PackedStringArray([
		"res://tests/fixtures/assets/x_on.png", "res://tests/fixtures/assets/x_off.png"]))


func test_placeholder_meme_dossier() -> void:
	assert_eq(AssetRegistry.placeholder_of("res://a/b/c.png"), "res://a/b/PLACEHOLDER_c.png")


func test_statuts() -> void:
	assert_eq(reg.status("A-01"), "final")
	assert_eq(reg.status("A-03"), "missing")
	assert_eq(reg.resolve("A-03"), "")


func test_resolution_placeholder() -> void:
	DirAccess.make_dir_recursive_absolute("user://reg_test")
	var real := "user://reg_test/img.png"
	var ph := "user://reg_test/PLACEHOLDER_img.png"
	var f := FileAccess.open(ph, FileAccess.WRITE)
	f.store_string("x")
	f.close()
	reg.entries["A-04"] = {"path": real, "phase": "P0"}
	assert_eq(reg.status("A-04"), "placeholder")
	assert_eq(reg.resolve("A-04"), ph)
	DirAccess.remove_absolute(ph)
