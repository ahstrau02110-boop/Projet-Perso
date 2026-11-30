extends GutTest
## Campagne : déverrouillage, première victoire unique, fin de chapitre, frontière.

var d: DataLoader
var c: CampaignProgress


func before_all() -> void:
	d = StateFixture.data()
	c = CampaignProgress.new(d)


func test_deverrouillage_sequentiel() -> void:
	var s := StateFixture.fresh()
	assert_true(c.is_unlocked(s, "ch1_s01"))
	assert_false(c.is_unlocked(s, "ch1_s02"))
	c.complete(s, "ch1_s01", true)
	assert_true(c.is_unlocked(s, "ch1_s02"))
	assert_false(c.is_unlocked(s, "ch2_s01"), "chapitre 2 verrouillé")


func test_premiere_victoire_unique() -> void:
	var s := StateFixture.fresh()
	var r1 := c.complete(s, "ch1_s01", true)
	assert_true(r1["first_clear"])
	var gold := s.balance("gold")
	assert_eq(gold, int(d.stages["ch1_s01"].first_clear_rewards["gold"]))
	var r2 := c.complete(s, "ch1_s01", true)
	assert_false(r2["first_clear"])
	assert_eq(s.balance("gold"), gold, "pas de double récompense")


func test_defaite_sans_effet() -> void:
	var s := StateFixture.fresh()
	var r := c.complete(s, "ch1_s01", false)
	assert_false(r["first_clear"])
	assert_eq(s.cleared().size(), 0)
	assert_eq(s.balance("gold"), 0)


func test_equipement_en_recompense() -> void:
	var s := StateFixture.fresh()
	for i in 3:
		c.complete(s, "ch1_s%02d" % (i + 1), true)
	assert_eq(s.equipment_list().size(), 1)
	assert_eq(s.equipment_list()[0]["item"], "eq_veille_weapon_rare")


func test_fin_de_chapitre() -> void:
	var s := StateFixture.fresh()
	var r: Dictionary
	for sid in d.chapters["ch1"].stages:
		r = c.complete(s, sid, true)
	assert_eq(r.get("chapter_cleared", ""), "ch1")
	assert_true(c.chapter_cleared(s, "ch1"))
	assert_true(c.is_unlocked(s, "ch2_s01"))
	assert_eq(s.data["campaign"]["chapter"], "ch2")
	assert_eq(c.frontier(s), "ch2_s01")
	assert_eq(c.afk_stage(s), "ch1_s10")
