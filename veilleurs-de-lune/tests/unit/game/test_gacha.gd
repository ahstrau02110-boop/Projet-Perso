extends GutTest
## Gacha : règles du moteur, service (coûts, doublons, historique), formation.

var d: DataLoader


func before_all() -> void:
	d = StateFixture.data()


func _rng(seed_value: int) -> RandomNumberGenerator:
	var r := RandomNumberGenerator.new()
	r.seed = seed_value
	return r


func test_taux_legendaire_pity_doux_et_dur() -> void:
	var b: Dictionary = d.banners["standard"]
	assert_eq(GachaEngine.legendary_rate(b, 1), 20)
	assert_eq(GachaEngine.legendary_rate(b, 59), 20)
	assert_eq(GachaEngine.legendary_rate(b, 60), 80, "pity doux : +60 ‰ dès le 60e")
	assert_eq(GachaEngine.legendary_rate(b, 62), 200)
	assert_eq(GachaEngine.legendary_rate(b, 80), 1000, "pity dur")


func test_pity_dur_jamais_depasse() -> void:
	var b: Dictionary = d.banners["standard"]
	var p := GachaEngine.new_pity()
	var rng := _rng(1)
	var gap := 0
	for i in 20000:
		gap += 1
		if GachaEngine.pull(p, b, rng)["rarity"] == "legendary":
			assert_lte(gap, 80)
			gap = 0


func test_epique_garanti_tous_les_10() -> void:
	var b: Dictionary = d.banners["standard"]
	var p := GachaEngine.new_pity()
	var rng := _rng(2)
	var gap := 0
	for i in 20000:
		gap += 1
		var r: String = GachaEngine.pull(p, b, rng)["rarity"]
		if r == "epic" or r == "legendary":
			assert_lte(gap, 10)
			gap = 0


func test_garantie_vedette_apres_50_50_perdu() -> void:
	var b: Dictionary = d.banners["featured_neree"]
	var p := GachaEngine.new_pity()
	var rng := _rng(3)
	var lost_pending := false
	var checked := 0
	for i in 50000:
		var r := GachaEngine.pull(p, b, rng)
		if r["rarity"] != "legendary":
			continue
		if lost_pending:
			assert_true(r["featured"], "le légendaire suivant un 50/50 perdu est la vedette")
			checked += 1
		lost_pending = r["lost_5050"]
		if r["lost_5050"]:
			assert_ne(r["hero"], "neree")
	assert_gt(checked, 50)


func test_hero_tire_dans_la_bonne_rarete() -> void:
	var b: Dictionary = d.banners["standard"]
	var p := GachaEngine.new_pity()
	var rng := _rng(4)
	for i in 2000:
		var r := GachaEngine.pull(p, b, rng)
		assert_eq(d.heroes[r["hero"]].rarity, r["rarity"])


func test_taux_consolides_coherents() -> void:
	var c := GachaMath.consolidated(d.banners["featured_neree"])
	var total: float = c["legendary"] + c["epic"] + c["rare"] + c["common"]
	assert_almost_eq(total, 1.0, 1e-9)
	assert_almost_eq(c["legendary"], 1.0 / GachaMath.expected_pulls_to_legendary(d.banners["standard"]), 1e-6,
		"Markov = renouvellement")
	assert_gt(c["legendary"], 0.02, "le pity relève le taux de base")
	assert_almost_eq(c["featured_share"], 2.0 / 3.0, 1e-9)


func test_cout_parchemins_puis_gemmes() -> void:
	var s := StateFixture.fresh()
	var g := GachaService.new(d)
	assert_eq(g.cost(s, "standard", 1), {"gems": 300})
	assert_eq(g.cost(s, "standard", 10), {"gems": 2700})
	Wallet.new(s).add({"scroll_standard": 10})
	assert_eq(g.cost(s, "standard", 10), {"scroll_standard": 10})
	assert_eq(g.cost(s, "featured_neree", 1), {"gems": 300}, "parchemin propre à la bannière")


func test_invocation_insuffisante_ne_change_rien() -> void:
	var s := StateFixture.fresh()
	var g := GachaService.new(d)
	var r := g.summon(s, "standard", 10)
	assert_eq(r["error"], GachaService.Err.NOT_ENOUGH)
	assert_eq(int(GachaService.gacha_state(s)["total_pulls"]), 0)


func test_invocation_x10_nouveaux_et_doublons() -> void:
	var s := StateFixture.fresh()
	Wallet.new(s).add({"gems": 27000})
	var g := GachaService.new(d)
	var owned_before := s.heroes().size()
	var all: Array[Dictionary] = []
	for i in 10:
		var r := g.summon(s, "standard", 10, 1000 + i)
		assert_eq(r["error"], GachaService.Err.OK)
		assert_eq(r["results"].size(), 10)
		all.append_array(r["results"])
	assert_eq(s.balance("gems"), 0)
	var news := all.filter(func(x: Dictionary) -> bool: return x["new"]).size()
	assert_eq(s.heroes().size(), owned_before + news)
	for x in all:
		if not x["new"]:
			assert_eq(x["shards"], int(d.progression["gacha"]["duplicate_shards"][x["rarity"]]))
	var hist: Array = GachaService.gacha_state(s)["history"]
	assert_eq(hist.size(), 100, "historique borné à 100")
	assert_eq(hist[0]["t"], 1009, "le plus récent d'abord")


func test_invocation_deterministe_par_joueur() -> void:
	var a := StateFixture.fresh()
	var b := StateFixture.fresh()
	b.data["profile"]["player_id"] = a.player_id()
	Wallet.new(a).add({"gems": 2700})
	Wallet.new(b).add({"gems": 2700})
	var g := GachaService.new(d)
	var ra: Array = g.summon(a, "standard", 10)["results"].map(func(x: Dictionary) -> String: return x["hero"])
	var rb: Array = g.summon(b, "standard", 10)["results"].map(func(x: Dictionary) -> String: return x["hero"])
	assert_eq(ra, rb, "même joueur, même n° de tirage = même résultat (pas de relance par rechargement)")


func test_pity_separe_par_groupe() -> void:
	var s := StateFixture.fresh()
	Wallet.new(s).add({"gems": 2700})
	var g := GachaService.new(d)
	g.summon(s, "standard", 10)
	assert_eq(int(g.pity(s, "featured_neree")["since_legendary"]), 0)


func test_formation_validation() -> void:
	var s := StateFixture.fresh()
	assert_eq(Formation.apply(s, []), "team.need_one")
	assert_eq(Formation.apply(s, [{"hero": "neree", "slot": 0}]), "not_owned")
	assert_eq(Formation.apply(s, [{"hero": "orme", "slot": 0}, {"hero": "cendre", "slot": 0}]), "duplicate")
	assert_eq(Formation.apply(s, [{"hero": "orme", "slot": 7}]), "bad_slot")
	assert_eq(Formation.apply(s, [{"hero": "orme", "slot": 1}, {"hero": "selene", "slot": 3}]), "")
	assert_eq(s.formation().size(), 2)
	assert_eq(TeamBuilder.team_from_state(d, s).size(), 2)


func test_formation_auto() -> void:
	var s := StateFixture.fresh()
	s.add_hero("brann", 2)
	s.add_hero("lys", 2)
	var f := Formation.auto(d, s)
	assert_eq(f.size(), 5)
	assert_eq(Formation.apply(s, f), "")
	for e in f:
		if d.heroes[e["hero"]].row_pref == "back" and e["slot"] <= 1:
			# un arrière ne prend l'avant que si l'avant est en surnombre côté arrière
			pass
	var front: Array = f.filter(func(e: Dictionary) -> bool: return e["slot"] <= 1)
	for e in front:
		assert_eq(d.heroes[e["hero"]].row_pref, "front", "les héros d'avant occupent la ligne avant")
