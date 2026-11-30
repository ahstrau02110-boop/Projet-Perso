extends GutTest
## Onboarding : étapes, événements, récompenses uniques, saut, rattrapage ;
## bannière novice (légendaire garanti) ; déblocage progressif.

var d: DataLoader
var flow: OnboardingFlow
var gs: GameState


func before_all() -> void:
	d = StateFixture.data()
	flow = OnboardingFlow.new(d)


func before_each() -> void:
	gs = StateFixture.fresh()


func test_demarre_sur_l_accueil() -> void:
	assert_true(flow.is_active(gs))
	assert_eq(flow.current(gs)["id"], "welcome")
	assert_false(flow.handle(gs, "stage_cleared:ch1_s01"), "un événement ne valide pas une étape « tap »")
	assert_true(flow.tap(gs))
	assert_eq(flow.current(gs)["id"], "first_fight")


func test_evenement_attendu_seulement() -> void:
	flow.tap(gs)
	assert_false(flow.tap(gs), "une étape d'action ne se valide pas d'un appui")
	assert_false(flow.handle(gs, "stage_cleared:ch1_s02"))
	assert_true(flow.handle(gs, "stage_cleared:ch1_s01"))
	assert_eq(flow.current(gs)["id"], "summon_gift")


func test_parchemins_verses_une_fois() -> void:
	flow.tap(gs)
	flow.handle(gs, "stage_cleared:ch1_s01")
	flow.tap(gs)
	assert_eq(gs.balance("scroll_beginner"), 10)
	flow.skip(gs)
	assert_eq(gs.balance("scroll_beginner"), 10, "le saut ne reverse pas")
	assert_false(flow.is_active(gs))


func test_saut_verse_les_recompenses_restantes() -> void:
	flow.skip(gs)
	assert_eq(gs.balance("scroll_beginner"), 10)
	assert_true(flow.current(gs).is_empty())


func test_parcours_complet() -> void:
	var events := {}
	var n := 0
	while flow.is_active(gs) and n < 100:
		n += 1
		var st := flow.current(gs)
		if st["advance"] == "tap":
			flow.tap(gs)
		else:
			flow.handle(gs, st["event"])
	assert_false(flow.is_active(gs))
	assert_eq(n, flow.steps().size())
	assert_eq(events.size(), 0)


func test_rattrapage_apres_fermeture() -> void:
	flow.tap(gs)
	gs.cleared().append("ch1_s01")   # victoire sauvegardée, événement perdu
	flow.catch_up(gs, GachaService.new(d))
	assert_eq(flow.current(gs)["id"], "summon_gift")


func test_banniere_novice_legendaire_garanti() -> void:
	var g := GachaService.new(d)
	for i in 2000:
		var s := StateFixture.fresh()
		s.data["profile"]["player_id"] = "p%d" % i
		Wallet.new(s).add({"scroll_beginner": 10})
		var r := g.summon(s, "beginner", 10)
		assert_eq(r["error"], GachaService.Err.OK)
		var legend: Array = r["results"].filter(func(x: Dictionary) -> bool: return x["rarity"] == "legendary")
		if legend.is_empty():
			fail_test("joueur %d : aucun légendaire en 10 tirages" % i)
			return
		assert_eq(legend[0]["hero"], "neree", "nouveau joueur : le légendaire non possédé")
		assert_true(legend[0]["new"])


func test_banniere_novice_limitee() -> void:
	var g := GachaService.new(d)
	Wallet.new(gs).add({"scroll_beginner": 20})
	assert_eq(g.summon(gs, "beginner", 1)["error"], GachaService.Err.LIMIT, "x10 uniquement")
	assert_has(g.available_banners(gs), "beginner")
	assert_eq(g.available_banners(gs)[0], "beginner", "affichée en premier")
	g.summon(gs, "beginner", 10)
	assert_eq(g.pulls_left(gs, "beginner"), 0)
	assert_does_not_have(g.available_banners(gs), "beginner", "disparaît une fois épuisée")
	assert_eq(g.summon(gs, "beginner", 10)["error"], GachaService.Err.LIMIT)
	assert_eq(gs.balance("scroll_beginner"), 10, "refus sans débit")


func test_deblocage_progressif() -> void:
	var u := Unlocks.new(d)
	for f in Unlocks.FEATURES:
		assert_false(u.is_unlocked(gs, f), f)
	gs.cleared().append("ch1_s01")
	assert_true(u.is_unlocked(gs, "summon"))
	assert_false(u.is_unlocked(gs, "tower"))
	assert_eq(u.unlocked_by("ch1_s05"), PackedStringArray(["tower"]))
