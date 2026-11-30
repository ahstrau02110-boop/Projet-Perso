extends GutTest
## Quêtes : suivi d'activité, périodes jour/semaine, réclamations, coffres, succès en chaîne.

const T := 1_700_006_400   # mercredi 15/11/2023 00:00 UTC
var d: DataLoader
var gs: GameState
var qs: QuestService


func before_all() -> void:
	d = StateFixture.data()


func before_each() -> void:
	gs = StateFixture.fresh(100000, 100000)
	qs = QuestService.new(d)
	qs.refresh(gs, T)


func test_premiere_connexion_comptee() -> void:
	assert_eq(qs.progress(gs, "daily_login"), 1)
	assert_true(qs.is_done(gs, "daily_login"))
	assert_false(qs.refresh(gs, T + 3600), "même jour : pas de réinitialisation")
	assert_eq(QuestTracker.stat(gs, "login"), 1, "une seule connexion par jour")


func test_progression_et_plafond() -> void:
	for i in 5:
		QuestTracker.record(gs, "battle_win")
	assert_eq(qs.progress(gs, "daily_battles"), 3, "plafonné à l'objectif")
	assert_eq(qs.progress(gs, "weekly_battles"), 5)


func test_actions_reelles_alimentent_les_quetes() -> void:
	var prog := HeroProgression.new(d)
	prog.level_up(gs, "orme")
	prog.level_up(gs, "orme")
	assert_eq(qs.progress(gs, "daily_level"), 2)
	CampaignProgress.new(d).complete(gs, "ch1_s01", true)
	assert_eq(qs.progress(gs, "daily_battles"), 1)
	assert_eq(qs.progress(gs, "ach_campaign_1"), 1)


func test_reclamation_unique_et_points() -> void:
	var gold := gs.balance("gold")
	var r := qs.claim(gs, "daily_login")
	assert_eq(r["error"], QuestService.Err.OK)
	assert_eq(gs.balance("gold"), gold + 500)
	assert_eq(qs.points(gs, "daily"), 20)
	assert_eq(qs.claim(gs, "daily_login")["error"], QuestService.Err.CLAIMED)
	assert_eq(qs.claim(gs, "daily_battles")["error"], QuestService.Err.NOT_DONE)


func test_quete_de_fonction_verrouillee() -> void:
	QuestTracker.record(gs, "tower_win")
	var locked := func(_f: String) -> bool: return false
	assert_eq(qs.claim(gs, "daily_tower", locked)["error"], QuestService.Err.LOCKED)
	assert_eq(qs.claim(gs, "daily_tower")["error"], QuestService.Err.OK)


func test_reinitialisation_quotidienne() -> void:
	QuestTracker.record(gs, "battle_win", 3)
	qs.claim(gs, "daily_battles")
	assert_true(qs.refresh(gs, T + 86400))
	assert_eq(qs.progress(gs, "daily_battles"), 0, "nouveau jour : progression repartie de zéro")
	assert_false(qs.is_claimed(gs, "daily_battles"))
	assert_eq(qs.points(gs, "daily"), 0)
	assert_eq(qs.progress(gs, "weekly_battles"), 3, "la semaine continue")
	assert_eq(qs.progress(gs, "weekly_login"), 2, "deux jours de connexion")


func test_semaine_commence_lundi() -> void:
	assert_eq(QuestService.week_key(T), "2023-11-13")
	assert_eq(QuestService.week_key(T + 4 * 86400), "2023-11-13", "dimanche : même semaine")
	assert_eq(QuestService.week_key(T + 5 * 86400), "2023-11-20")
	QuestTracker.record(gs, "battle_win", 7)
	qs.refresh(gs, T + 5 * 86400)
	assert_eq(qs.progress(gs, "weekly_battles"), 0)


func test_coffres_activite() -> void:
	assert_eq(qs.claim_chest(gs, "daily", 0)["error"], QuestService.Err.NOT_DONE)
	qs.claim(gs, "daily_login")
	var r := qs.claim_chest(gs, "daily", 0)
	assert_eq(r["error"], QuestService.Err.OK)
	assert_eq(qs.claim_chest(gs, "daily", 0)["error"], QuestService.Err.CLAIMED)
	assert_eq(qs.claim_chest(gs, "daily", 1)["error"], QuestService.Err.NOT_DONE)


func test_succes_en_chaine() -> void:
	var ach := qs.list(gs, "achievement").map(func(q: Dictionary) -> String: return q["id"])
	assert_has(ach, "ach_summon_1")
	assert_does_not_have(ach, "ach_summon_2", "maillon suivant masqué")
	QuestTracker.record(gs, "summon", 60)
	assert_eq(qs.claim(gs, "ach_summon_1")["error"], QuestService.Err.OK)
	ach = qs.list(gs, "achievement").map(func(q: Dictionary) -> String: return q["id"])
	assert_has(ach, "ach_summon_2")
	assert_does_not_have(ach, "ach_summon_1")
	assert_true(qs.is_done(gs, "ach_summon_2"), "compteur de vie : 60 ≥ 50")


func test_records_derives_de_l_etat() -> void:
	assert_eq(qs.progress(gs, "ach_heroes_1"), 4, "4 héros de départ")
	TowerService.tstate(gs)["floor"] = 12
	assert_true(qs.is_done(gs, "ach_tower_1"))


func test_pastille_compte_les_recompenses() -> void:
	assert_eq(qs.claimable_count(gs), 1, "seule la connexion du jour")
	qs.claim(gs, "daily_login")
	assert_eq(qs.claimable_count(gs), 1, "le premier coffre (20 points)")
