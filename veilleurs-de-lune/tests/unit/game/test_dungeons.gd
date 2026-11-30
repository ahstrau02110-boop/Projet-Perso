extends GutTest
## Donjons quotidiens : jours d'ouverture, entrées, paliers, balayage.

const WED := 1_700_006_400   # mercredi 15/11/2023 00:00 UTC
const THU := WED + 86400
var d: DataLoader
var dg: DungeonService
var gs: GameState


func before_all() -> void:
	d = StateFixture.data()
	dg = DungeonService.new(d)


func before_each() -> void:
	gs = StateFixture.fresh()


func test_jours_d_ouverture() -> void:
	assert_eq(DungeonService.weekday(WED), 3)
	assert_true(dg.is_open("dungeon_gold", WED))
	assert_false(dg.is_open("dungeon_gold", THU))
	assert_true(dg.is_open("dungeon_lore", THU))
	assert_true(dg.is_open("dungeon_forge", WED) and dg.is_open("dungeon_forge", THU))
	assert_eq(dg.can_enter(gs, "dungeon_gold", 1, THU), DungeonService.Err.CLOSED)


func test_paliers_debloques_un_par_un() -> void:
	assert_eq(dg.can_enter(gs, "dungeon_gold", 2, WED), DungeonService.Err.LOCKED_TIER)
	dg.complete(gs, "dungeon_gold", 1, true, WED)
	assert_eq(dg.best_tier(gs, "dungeon_gold"), 1)
	assert_eq(dg.can_enter(gs, "dungeon_gold", 2, WED), DungeonService.Err.OK)


func test_defaite_gratuite_victoire_payee() -> void:
	dg.complete(gs, "dungeon_gold", 1, false, WED)
	assert_eq(dg.runs_left(gs, "dungeon_gold", WED), 2)
	var r := dg.complete(gs, "dungeon_gold", 1, true, WED)
	assert_eq(r["granted"]["gold"], 6000)
	assert_eq(dg.runs_left(gs, "dungeon_gold", WED), 1)
	dg.complete(gs, "dungeon_gold", 1, true, WED)
	assert_eq(dg.complete(gs, "dungeon_gold", 1, true, WED)["error"], DungeonService.Err.NO_RUNS)
	assert_eq(gs.balance("gold"), 12000)
	assert_eq(QuestTracker.stat(gs, "dungeon_run"), 2)


func test_entrees_remises_a_zero_chaque_jour() -> void:
	dg.complete(gs, "dungeon_forge", 1, true, WED)
	dg.complete(gs, "dungeon_forge", 1, true, WED)
	assert_eq(dg.runs_left(gs, "dungeon_forge", WED), 0)
	assert_eq(dg.runs_left(gs, "dungeon_forge", THU), 2)


func test_balayage() -> void:
	assert_eq(dg.sweep(gs, "dungeon_forge", 1, WED)["error"], DungeonService.Err.NOT_CLEARED)
	dg.complete(gs, "dungeon_forge", 1, true, WED)
	var r := dg.sweep(gs, "dungeon_forge", 1, WED)
	assert_eq(r["error"], DungeonService.Err.OK)
	assert_eq(gs.balance("rune_dust"), 120)
	assert_eq(dg.sweep(gs, "dungeon_forge", 1, WED)["error"], DungeonService.Err.NO_RUNS)
	assert_eq(dg.sweep(gs, "dungeon_gold", 1, THU)["error"], DungeonService.Err.NOT_CLEARED)


func test_setup() -> void:
	var s := dg.setup(gs, "dungeon_lore", 3, 5)
	assert_eq(s.mode, "dungeon")
	assert_eq(s.context_id, "dungeon_lore:3")
	assert_eq(s.team_b.size(), d.dungeons["dungeon_lore"]["tiers"][2]["formation"].size())
