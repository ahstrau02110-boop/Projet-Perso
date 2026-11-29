extends GutTest
## Thème : présent, complet, et à jour vis-à-vis du registre d'assets.

var theme: Theme


func before_all() -> void:
	theme = load(ThemeBuilder.OUTPUT)


func test_theme_charge() -> void:
	assert_not_null(theme, "lancer tools/build_theme.gd")
	assert_eq(ProjectSettings.get_setting("gui/theme/custom"), ThemeBuilder.OUTPUT)


func test_variations_presentes() -> void:
	for v in ["TitleLabel", "HeaderLabel", "BodyLabel", "HintLabel", "CurrencyLabel", "NavLabel", "SecondaryButton", "FlatButton", "GoldPanel", "PopupFrame", "PillPanel", "NavPanel"]:
		assert_true(theme.get_type_variation_base(v) != &"", "variation %s" % v)


func test_boutons_trois_etats() -> void:
	for type in ["Button", "SecondaryButton"]:
		for st in ["normal", "pressed", "disabled"]:
			assert_true(theme.get_stylebox(st, type) is StyleBoxTexture, "%s/%s en 9-patch" % [type, st])


func test_theme_a_jour_du_registre() -> void:
	# Si un asset final a remplacé un placeholder, le thème doit être régénéré.
	var reg := GameData.loader.asset_registry
	var expected := {
		["normal", "Button"]: reg.resolve("UI-02", "normal"),
		["pressed", "SecondaryButton"]: reg.resolve("UI-03", "pressed"),
		["panel", "GoldPanel"]: reg.resolve("UI-01"),
		["panel", "PopupFrame"]: reg.resolve("UI-13"),
	}
	for k in expected:
		var sb := theme.get_stylebox(k[0], k[1]) as StyleBoxTexture
		assert_eq(sb.texture.resource_path, expected[k], "%s : relancer tools/build_theme.gd" % [k])


func test_couleurs_de_rarete_imposees() -> void:
	var rules := GameData.rules()
	for r in Palette.RARITY:
		assert_eq(Color(rules["rarities"][r]["color"]), Palette.RARITY[r], "rareté %s cohérente données/UI" % r)
