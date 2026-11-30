extends GutTest
## Tour infinie : génération déterministe, croissance, boss, récompenses une seule fois.

var d: DataLoader
var tw: TowerService


func before_all() -> void:
	d = StateFixture.data()
	tw = TowerService.new(d)


func test_etage_deterministe_et_independant_du_joueur() -> void:
	for f in [1, 7, 33, 150]:
		assert_eq(tw.enemy_team(f), tw.enemy_team(f))
		assert_eq(TowerService.new(d).composition(f), tw.composition(f))


func test_niveau_croissant() -> void:
	var last := 0
	for f in range(1, 200):
		if tw.is_boss(f):
			continue
		assert_gte(tw.enemy_level(f), last)
		last = tw.enemy_level(f)
	assert_gt(tw.enemy_level(100), tw.enemy_level(10))


func test_boss_tous_les_10() -> void:
	assert_true(tw.is_boss(10))
	assert_false(tw.is_boss(11))
	var team := tw.enemy_team(20)
	assert_true(team[0]["is_boss"], "un boss mène l'étage 20")
	assert_gt(tw.enemy_level(10), tw.enemy_level(9))


func test_recompenses_et_paliers() -> void:
	var r1 := tw.rewards(1)
	assert_eq(r1["gold"], 300)
	assert_false(r1.has("gems"))
	assert_eq(tw.rewards(5)["gems"], 30)
	var r10 := tw.rewards(10)
	assert_eq(r10["gems"], 100, "paliers 5 et 10 cumulés")
	assert_eq(tw.next_milestone(6), 10)
	assert_eq(tw.next_milestone(10), 10)


func test_progression_et_recompense_unique() -> void:
	var gs := StateFixture.fresh()
	assert_eq(tw.current_floor(gs), 1)
	var lost := tw.complete(gs, 1, false)
	assert_false(lost["first_clear"])
	assert_eq(tw.current_floor(gs), 1)
	var won := tw.complete(gs, 1, true)
	assert_true(won["first_clear"])
	assert_eq(gs.balance("gold"), 300)
	assert_eq(tw.current_floor(gs), 2)
	var again := tw.complete(gs, 1, true)
	assert_eq(again["error"], TowerService.Err.NOT_CURRENT, "un étage vaincu ne se rejoue pas")
	assert_eq(gs.balance("gold"), 300)
	assert_eq(QuestTracker.stat(gs, "tower_win"), 1)


func test_setup_de_combat() -> void:
	var gs := StateFixture.fresh()
	var s := tw.setup(gs, 3, 42)
	assert_eq(s.mode, "tower")
	assert_eq(s.context_id, "3")
	assert_eq(s.team_a.size(), 4)
	var back := BattleSetup.from_dict(s.to_dict())
	assert_eq(back.mode, "tower", "le mode survit à la sérialisation (replay)")
