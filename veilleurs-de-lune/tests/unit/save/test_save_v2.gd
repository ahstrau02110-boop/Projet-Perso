extends GutTest
## Sauvegarde v2 : aller-retour de l'état de jeu complet, migration v1 → v2.

const DIR := "user://test_save_v2"
const PATH := DIR + "/profile.vdls"


func before_each() -> void:
	var dd := DirAccess.open(DIR)
	if dd:
		for f in dd.get_files():
			dd.remove(f)


func test_aller_retour_etat_complet() -> void:
	var d := StateFixture.data()
	var m := SaveManager.new(PATH, "k", SaveSchema.VERSION, SaveSchema.registry())
	m.load_or_create(func() -> Dictionary: return StateFixture.fresh(500, 500).data)
	var s := GameState.new(m.data)
	HeroProgression.new(d).level_up(s, "orme")
	var uid := EquipmentSystem.new(d).create(s, "eq_veille_weapon_epic", 3)
	EquipmentSystem.new(d).equip(s, "cendre", uid)
	CampaignProgress.new(d).complete(s, "ch1_s01", true)
	assert_eq(m.save(), OK)
	var m2 := SaveManager.new(PATH, "k", SaveSchema.VERSION, SaveSchema.registry())
	m2.load_or_create(func() -> Dictionary: return {})
	var s2 := GameState.new(m2.data)
	assert_eq(s2.hero("orme")["level"], 2)
	assert_eq(int(s2.hero("cendre")["equipment"]["weapon"]), uid)
	assert_eq(int(s2.equipment_instance(uid)["level"]), 3)
	assert_true("ch1_s01" in s2.cleared())
	assert_eq(HeroProgression.new(d).final_stats(s2, "cendre"), HeroProgression.new(d).final_stats(s, "cendre"))


func test_migration_v1_vers_v2() -> void:
	# une vraie sauvegarde v1 (format P0/P1) écrite avec le code v1
	var v1 := SaveManager.new(PATH, "k", 1, {})
	v1.load_or_create(func() -> Dictionary:
		return {"profile": {"player_id": "abc", "created_at": 1, "display_name": ""},
			"currencies": {"gold": 4321, "gems": 300, "energy": 60},
			"settings": {"locale": "fr", "music_volume": 500, "sfx_volume": 1000, "gyro": false, "haptics": true},
			"meta": {"last_seen": 1_700_000_123, "sessions": 9}})
	assert_eq(v1.save(), OK)
	var d := StateFixture.data()
	var m2 := SaveManager.new(PATH, "k", SaveSchema.VERSION, SaveSchema.registry())
	var outcome := m2.load_or_create(func() -> Dictionary: return StateFixture.fresh().data)
	assert_eq(outcome, SaveManager.LoadOutcome.LOADED)
	var s := GameState.new(m2.data)
	assert_eq(s.balance("gold"), 4321, "monnaies conservées")
	assert_eq(s.balance("hero_xp"), 0)
	assert_eq(m2.data["settings"]["gyro"], false, "paramètres conservés")
	assert_eq(int(s.afk()["last_claim"]), 1_700_000_123, "le coffre part de la dernière connexion")
	assert_eq(s.heroes().size(), 4, "équipe de départ ajoutée")
	assert_eq(s.formation().size(), 4)
	assert_true(TeamBuilder.team_from_state(d, s).size() == 4)
