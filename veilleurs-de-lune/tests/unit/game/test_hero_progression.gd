extends GutTest
## Progression des héros : coûts, plafonds, étoiles, éveil, statistiques.

var d: DataLoader
var p: HeroProgression


func before_all() -> void:
	d = StateFixture.data()
	p = HeroProgression.new(d)


func test_courbe_de_cout() -> void:
	# hero_xp = round(30 × L^1,5), or = round(25 × L^1,4)
	assert_eq(p.level_cost(1), {"hero_xp": 30, "gold": 25})
	assert_eq(p.level_cost(4), {"hero_xp": 240, "gold": 174})
	assert_gt(p.level_cost(20)["hero_xp"], p.level_cost(19)["hero_xp"], "croissante")


func test_montee_de_niveau_debite() -> void:
	var s := StateFixture.fresh(1000, 1000)
	assert_eq(p.level_up(s, "orme"), HeroProgression.Err.OK)
	assert_eq(s.hero("orme")["level"], 2)
	assert_eq(s.balance("hero_xp"), 970)
	assert_eq(s.balance("gold"), 975)


func test_ressources_insuffisantes() -> void:
	var s := StateFixture.fresh(0, 0)
	assert_eq(p.level_up(s, "orme"), HeroProgression.Err.NOT_ENOUGH)
	assert_eq(s.hero("orme")["level"], 1)


func test_plafond_par_etoiles() -> void:
	var s := StateFixture.fresh(10_000_000, 10_000_000)
	# Orme est épique : 3 étoiles → plafond 40
	assert_eq(p.level_cap(s.hero("orme")), 40)
	var gained := p.level_up_max(s, "orme")
	assert_eq(gained, 39)
	assert_eq(p.level_up(s, "orme"), HeroProgression.Err.AT_CAP)
	assert_eq(p.level_cap(s.hero("selene")), 60, "légendaire : 4 étoiles")


func test_etoile_avec_fragments() -> void:
	var s := StateFixture.fresh()
	assert_eq(p.star_up(s, "orme"), HeroProgression.Err.NOT_ENOUGH)
	Wallet.new(s).add({"shard_orme": 45})
	assert_eq(p.star_up(s, "orme"), HeroProgression.Err.OK)
	assert_eq(s.hero("orme")["stars"], 4)
	assert_eq(s.balance("shard_orme"), 5, "3→4 coûte 40 fragments")
	assert_eq(p.level_cap(s.hero("orme")), 60)


func test_etoiles_max() -> void:
	var s := StateFixture.fresh()
	s.hero("selene")["stars"] = 6
	Wallet.new(s).add({"shard_selene": 999})
	assert_eq(p.star_up(s, "selene"), HeroProgression.Err.MAXED)


func test_eveil_requiert_5_etoiles() -> void:
	var s := StateFixture.fresh(100000)
	Wallet.new(s).add({"star_tear": 100})
	assert_eq(p.awaken(s, "orme"), HeroProgression.Err.REQUIREMENT)
	s.hero("orme")["stars"] = 5
	assert_eq(p.awaken(s, "orme"), HeroProgression.Err.OK)
	assert_eq(s.hero("orme")["awaken"], 1)
	assert_eq(s.balance("star_tear"), 90)
	assert_eq(p.level_cap(s.hero("orme")), 80 + 10)


func test_stats_niveau_1_egales_aux_donnees() -> void:
	var s := StateFixture.fresh()
	var st := p.final_stats(s, "orme")
	var h: HeroDef = d.heroes["orme"]
	assert_eq(st["hp"], h.base_stats.hp)
	assert_eq(st["atk"], h.base_stats.atk)


func test_stats_niveau_et_etoiles() -> void:
	var s := StateFixture.fresh()
	var h: HeroDef = d.heroes["orme"]
	s.hero("orme")["level"] = 11
	s.hero("orme")["stars"] = 4
	var st := p.final_stats(s, "orme")
	var hp10: int = h.base_stats.hp + int(h.growth["hp"]) * 10
	assert_eq(st["hp"], hp10 * 1120 / 1000, "+12 % par étoile au-delà du départ")


func test_coherent_avec_le_combat_p1() -> void:
	# Sans équipement ni étoile, les stats sont celles de TeamBuilder (équilibrage P1 préservé)
	var s := StateFixture.fresh()
	for hid in s.heroes():
		s.hero(hid)["level"] = 7
	var team := TeamBuilder.team_from_state(d, s)
	var ref := TeamBuilder.starting_team(d, 7)
	for i in team.size():
		assert_eq(team[i]["stats"]["hp"], ref[i]["stats"]["hp"])
		assert_eq(team[i]["stats"]["atk"], ref[i]["stats"]["atk"])
		assert_eq(team[i]["slot"], ref[i]["slot"])


func test_puissance_croissante() -> void:
	var s := StateFixture.fresh()
	var p1 := p.team_power(s)
	s.hero("cendre")["level"] = 10
	assert_gt(p.team_power(s), p1)
