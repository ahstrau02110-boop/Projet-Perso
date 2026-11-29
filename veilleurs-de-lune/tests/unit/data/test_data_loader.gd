extends GutTest
## Pipeline de données : fixture valide, puis une erreur ciblée par cas.

var fx: DataFixture


func after_each() -> void:
	if fx:
		fx.cleanup()


func _load(case_name: String, mutate: Callable = Callable()) -> DataLoader:
	fx = DataFixture.new(case_name)
	if mutate.is_valid():
		mutate.call(fx)
	var l := fx.loader()
	l.load_all()
	return l


func _has_error(l: DataLoader, needle: String) -> bool:
	for e in l.errors:
		if needle in e:
			return true
	return false


func test_fixture_valide_charge_sans_erreur() -> void:
	var l := _load("valid")
	assert_eq(l.errors, PackedStringArray(), "aucune erreur attendue")
	assert_eq(l.heroes.size(), 1)
	assert_eq(l.skills.size(), 4)
	assert_eq(l.stages.size(), 2)


func test_defs_typees_construites() -> void:
	var l := _load("typed")
	var h: HeroDef = l.heroes["tst_hero"]
	assert_eq(h.faction, "lune")
	assert_eq(h.base_stats.hp, 1000)
	assert_eq(h.base_stats.crit_rate, 100)
	assert_eq(h.base_stats.crit_dmg, 1500, "valeur par défaut")
	assert_true(h.base_stats.hp is int, "les entiers JSON sont normalisés en int")
	var u: SkillDef = l.skills["tst_ult"]
	assert_eq(u.energy_cost, 100)
	assert_eq(u.effects.size(), 2)
	var st: StageDef = l.stages["tst_ch1_s2"]
	assert_eq(st.time_limit_ms, 90000)
	assert_eq(st.formation.size(), 2)


func test_champ_obligatoire_manquant() -> void:
	var l := _load("missing", func(f: DataFixture) -> void:
		f.patch("heroes/tst_hero.json", func(d: Dictionary) -> void: d.erase("faction")))
	assert_true(_has_error(l, "champ obligatoire manquant 'faction'"))


func test_enum_invalide() -> void:
	var l := _load("enum", func(f: DataFixture) -> void:
		f.patch("heroes/tst_hero.json", func(d: Dictionary) -> void: d["faction"] = "soleil"))
	assert_true(_has_error(l, "'soleil' hors des valeurs permises"))


func test_champ_inconnu_refuse() -> void:
	var l := _load("unknown", func(f: DataFixture) -> void:
		f.patch("heroes/tst_hero.json", func(d: Dictionary) -> void: d["pouvoir"] = 3))
	assert_true(_has_error(l, "champ inconnu 'pouvoir'"))


func test_type_et_entier() -> void:
	var l := _load("int", func(f: DataFixture) -> void:
		f.patch("heroes/tst_hero.json", func(d: Dictionary) -> void: d["base_stats"]["hp"] = 10.5))
	assert_true(_has_error(l, "$.base_stats.hp : type attendu integer"))


func test_minimum() -> void:
	var l := _load("min", func(f: DataFixture) -> void:
		f.patch("heroes/tst_hero.json", func(d: Dictionary) -> void: d["base_stats"]["spd"] = 0))
	assert_true(_has_error(l, "< minimum"))


func test_reference_skill_inconnue() -> void:
	var l := _load("ref", func(f: DataFixture) -> void:
		f.patch("heroes/tst_hero.json", func(d: Dictionary) -> void: d["skills"]["basic"] = "nexiste_pas"))
	assert_true(_has_error(l, "skill inconnu 'nexiste_pas'"))


func test_reference_status_dans_effet() -> void:
	var l := _load("ref_status", func(f: DataFixture) -> void:
		f.patch("skills/tst_passive.json", func(d: Dictionary) -> void: d["effects"][0]["status"] = "gel"))
	assert_true(_has_error(l, "status inconnu 'gel'"))


func test_effet_discriminant_inconnu() -> void:
	var l := _load("disc", func(f: DataFixture) -> void:
		f.patch("skills/tst_basic.json", func(d: Dictionary) -> void: d["effects"][0]["type"] = "teleport"))
	assert_true(_has_error(l, "type='teleport' inconnu"))


func test_effet_champ_de_branche_valide() -> void:
	var l := _load("branch", func(f: DataFixture) -> void:
		f.patch("skills/tst_basic.json", func(d: Dictionary) -> void: d["effects"][0]["duration_ms"] = 100))
	assert_true(_has_error(l, "champ inconnu 'duration_ms'"), "un damage n'a pas de durée")


func test_cle_loc_inconnue() -> void:
	var l := _load("loc", func(f: DataFixture) -> void:
		f.patch("heroes/tst_hero.json", func(d: Dictionary) -> void: d["name_key"] = "hero.inconnu"))
	assert_true(_has_error(l, "clé de localisation inconnue 'hero.inconnu'"))


func test_asset_hors_registre() -> void:
	var l := _load("asset", func(f: DataFixture) -> void:
		f.patch("heroes/tst_hero.json", func(d: Dictionary) -> void: d["assets"]["splash"] = "HERO-S99"))
	assert_true(_has_error(l, "asset 'HERO-S99' absent du registre"))


func test_id_different_du_nom_de_fichier() -> void:
	var l := _load("idname", func(f: DataFixture) -> void:
		f.patch("heroes/tst_hero.json", func(d: Dictionary) -> void: d["id"] = "autre_nom"))
	assert_true(_has_error(l, "doit correspondre au nom du fichier"))


func test_json_malforme_message_ligne() -> void:
	var l := _load("json", func(f: DataFixture) -> void:
		f.write("statuses/casse.json", "{\n  \"id\": \"casse\",\n  oops\n}"))
	assert_true(_has_error(l, "JSON invalide ligne"))


func test_type_de_competence_par_emplacement() -> void:
	var l := _load("slot", func(f: DataFixture) -> void:
		f.patch("heroes/tst_hero.json", func(d: Dictionary) -> void: d["skills"]["basic"] = "tst_ult"))
	assert_true(_has_error(l, "est de type ultimate, attendu basic"))


func test_active_sans_cooldown() -> void:
	var l := _load("cd", func(f: DataFixture) -> void:
		f.patch("skills/tst_active.json", func(d: Dictionary) -> void: d.erase("cooldown_ms")))
	assert_true(_has_error(l, "exige cooldown_ms"))


func test_etape_incoherente_avec_chapitre() -> void:
	var l := _load("stage", func(f: DataFixture) -> void:
		f.patch("stages/tst_ch1_s2.json", func(d: Dictionary) -> void: d["index"] = 5))
	assert_true(_has_error(l, "a l'index 5, attendu 2"))


func test_slot_duplique() -> void:
	var l := _load("slotdup", func(f: DataFixture) -> void:
		f.patch("stages/tst_ch1_s1.json", func(d: Dictionary) -> void: d["formation"][1]["slot"] = 0))
	assert_true(_has_error(l, "slot 0 occupé deux fois"))


func test_phases_boss_non_triees() -> void:
	var l := _load("phases", func(f: DataFixture) -> void:
		f.patch("enemies/tst_enemy.json", func(d: Dictionary) -> void:
			d["is_boss"] = true
			d["phases"] = [{"hp_below": 300}, {"hp_below": 600}]))
	assert_true(_has_error(l, "phases non triées"))


func test_regles_cycle_incomplet() -> void:
	var l := _load("rules", func(f: DataFixture) -> void:
		f.patch("config/game_rules.json", func(d: Dictionary) -> void: d["faction_cycle"] = ["lune", "sylve", "abysse", "braise", "braise"]))
	assert_true(_has_error(l, "doublon 'braise'"))


func test_vraies_donnees_du_jeu_valides() -> void:
	var l := DataLoader.new("res://data")
	assert_true(l.load_all(), "data/ doit être valide : %s" % [l.errors])
