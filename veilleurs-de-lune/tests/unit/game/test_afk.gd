extends GutTest
## Gains hors-ligne : proportionnalité, plafond 12 h, horloge qui recule, déterminisme, récolte rapide.

var d: DataLoader
var afk: AfkCalculator
const T0 := 1_700_000_000


func before_all() -> void:
	d = StateFixture.data()
	afk = AfkCalculator.new(d)


func _cleared(n: int) -> GameState:
	var s := StateFixture.fresh()
	s.afk()["last_claim"] = T0
	for i in n:
		s.cleared().append("ch1_s%02d" % (i + 1))
	return s


func test_minutes_ecoulees_et_plafond() -> void:
	assert_eq(afk.elapsed_minutes(T0, T0 + 3600), 60)
	assert_eq(afk.elapsed_minutes(T0, T0 + 59), 0)
	assert_eq(afk.elapsed_minutes(T0, T0 + 48 * 3600), 720, "plafond 12 h")
	assert_true(afk.is_full(T0, T0 + 13 * 3600))


func test_horloge_qui_recule() -> void:
	assert_eq(afk.elapsed_minutes(T0, T0 - 3600), 0)
	assert_eq(afk.elapsed_minutes(0, T0), 0, "jamais réclamé = 0")


func test_gains_proportionnels() -> void:
	var a := afk.compute("ch1_s05", 60, 1)
	var b := afk.compute("ch1_s05", 120, 1)
	var rate: int = d.raw["stage"]["ch1_s05"]["afk"]["gold_per_min"]
	assert_eq(a["gold"], rate * 60)
	assert_eq(b["gold"], a["gold"] * 2)
	assert_eq(b["hero_xp"], a["hero_xp"] * 2)


func test_deterministe() -> void:
	assert_eq(afk.compute("ch1_s09", 600, 42), afk.compute("ch1_s09", 600, 42))


func test_butin_esperance_statistique() -> void:
	# poussière runique : (2000 + 150 × 5) ‰/h à l'étape 5 → 2,75 par heure
	var total := 0
	var n := 2000
	for i in n:
		total += int(afk.compute("ch1_s05", 60, i)["items"].get("rune_dust", 0))
	assert_almost_eq(float(total) / n, 2.75, 0.05)


func test_equipement_tire_dans_le_pool() -> void:
	var seen := 0
	for i in 200:
		for id in afk.compute("ch1_s10", 720, i)["equipment"]:
			assert_true(d.equipment.has(id))
			seen += 1
	assert_gt(seen, 0)


func test_reclamer_verse_et_remet_a_zero() -> void:
	var s := _cleared(3)
	var r := afk.claim(s, T0 + 7200)
	assert_eq(r["error"], AfkCalculator.Err.OK)
	assert_eq(s.balance("gold"), int(r["loot"]["gold"]))
	assert_gt(s.balance("gold"), 0)
	assert_eq(int(s.afk()["last_claim"]), T0 + 7200)
	assert_eq(afk.claim(s, T0 + 7200 + 10)["error"], AfkCalculator.Err.NOTHING)


func test_taux_de_la_derniere_etape_terminee() -> void:
	var s3 := _cleared(3)
	var s9 := _cleared(9)
	assert_gt(afk.pending(s9, T0 + 3600)["gold"], afk.pending(s3, T0 + 3600)["gold"])


func test_sans_etape_terminee_rien() -> void:
	var s := _cleared(0)
	assert_eq(afk.claim(s, T0 + 3600)["error"], AfkCalculator.Err.NO_STAGE)
	assert_eq(s.balance("gold"), 0)


func test_reclamation_rapide_limitee_et_payante() -> void:
	var s := _cleared(5)
	Wallet.new(s).add({"gems": 120})
	var day := AfkCalculator.day_key(T0)
	assert_eq(afk.quick_claims_left(s, day), 3)
	assert_eq(afk.quick_claim_cost(s, day), 0, "la première est gratuite")
	var r := afk.quick_claim(s, T0, day)
	assert_eq(r["error"], AfkCalculator.Err.OK)
	assert_eq(int(r["loot"]["minutes"]), 120)
	assert_eq(afk.quick_claim(s, T0, day)["cost"], 50)
	assert_eq(s.balance("gems"), 70)
	assert_eq(afk.quick_claim(s, T0, day)["error"], AfkCalculator.Err.NOT_ENOUGH, "100 gemmes requises")
	Wallet.new(s).add({"gems": 100})
	assert_eq(afk.quick_claim(s, T0, day)["error"], AfkCalculator.Err.OK)
	assert_eq(afk.quick_claim(s, T0, day)["error"], AfkCalculator.Err.LIMIT)
	var next_day := AfkCalculator.day_key(T0 + 86400)
	assert_eq(afk.quick_claims_left(s, next_day), 3, "remise à zéro quotidienne")


func test_reclamation_rapide_n_avance_pas_le_coffre() -> void:
	var s := _cleared(2)
	afk.quick_claim(s, T0 + 600, AfkCalculator.day_key(T0))
	assert_eq(int(s.afk()["last_claim"]), T0)
