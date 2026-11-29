extends GutTest
## Formule de dégâts : ATK × mult × 100/(100+DEF) × faction × crit, plancher.

const CYCLE := ["lune", "sylve", "abysse", "braise", "aube"]
const BONUS := {"dmg_dealt": 250, "dmg_taken": 250}


func _dmg(atk: int, mult: int, def: int, faction: int = 1000, crit: int = 1000, bonus: int = 0, variance: int = 1000) -> int:
	return BattleFormulas.damage(atk, mult, def, 100, faction, crit, bonus, variance, 1)


func test_sans_defense() -> void:
	assert_eq(_dmg(100, 1000, 0), 100)
	assert_eq(_dmg(100, 1500, 0), 150)


func test_defense_reduit() -> void:
	assert_eq(_dmg(200, 1000, 100), 100, "100/(100+100) = moitié")
	assert_eq(_dmg(300, 1000, 50), 200, "300 × 100/150")
	assert_eq(_dmg(1000, 1000, 300), 250)


func test_plancher() -> void:
	assert_eq(_dmg(1, 100, 10000), 1)
	assert_eq(BattleFormulas.damage(0, 1000, 0, 100, 1000, 1000, 0, 1000, 1), 1)


func test_critique() -> void:
	assert_eq(_dmg(100, 1000, 0, 1000, 1500), 150)
	assert_eq(_dmg(100, 1000, 0, 1000, 2000), 200)


func test_avantage_de_faction() -> void:
	assert_eq(BattleFormulas.faction_relation(CYCLE, "lune", "sylve"), 1)
	assert_eq(BattleFormulas.faction_relation(CYCLE, "sylve", "abysse"), 1)
	assert_eq(BattleFormulas.faction_relation(CYCLE, "aube", "lune"), 1, "le cycle boucle")
	assert_eq(BattleFormulas.faction_relation(CYCLE, "sylve", "lune"), -1)
	assert_eq(BattleFormulas.faction_relation(CYCLE, "lune", "abysse"), 0, "non adjacent = neutre")
	assert_eq(BattleFormulas.faction_relation(CYCLE, "lune", "lune"), 0)
	assert_eq(BattleFormulas.faction_mult(1, BONUS), 1250)
	assert_eq(BattleFormulas.faction_mult(-1, BONUS), 750)
	assert_eq(BattleFormulas.faction_mult(0, BONUS), 1000)
	assert_eq(_dmg(100, 1000, 0, 1250), 125)
	assert_eq(_dmg(100, 1000, 0, 750), 75)


func test_cycle_complet_cinq_avantages() -> void:
	var wins := 0
	for a in CYCLE:
		for b in CYCLE:
			if BattleFormulas.faction_relation(CYCLE, a, b) == 1:
				wins += 1
	assert_eq(wins, 5)


func test_bonus_et_reduction() -> void:
	assert_eq(_dmg(100, 1000, 0, 1000, 1000, 200), 120)
	assert_eq(_dmg(100, 1000, 0, 1000, 1000, -300), 70)
	assert_eq(_dmg(100, 1000, 0, 1000, 1000, -2000), 1, "réduction > 100 % → plancher")


func test_penetration_defense() -> void:
	assert_eq(BattleFormulas.effective_defense(100, 300), 70)
	assert_eq(BattleFormulas.effective_defense(100, 1000), 0)


func test_chance_de_toucher_bornee() -> void:
	assert_eq(BattleFormulas.hit_chance(1000, 0, 500), 1000)
	assert_eq(BattleFormulas.hit_chance(1000, 300, 500), 700)
	assert_eq(BattleFormulas.hit_chance(1000, 900, 500), 500)


func test_composition_complete() -> void:
	# 200 ATK, 1500 ‰, DEF 100 (→ ×0,5), avantage (×1,25), crit 1,5, bonus +10 %
	# 200×1,5 = 300 → 150 → 187,5 → 281,25 → 309,4 (arrondi inférieur en fin de chaîne)
	assert_eq(_dmg(200, 1500, 100, 1250, 1500, 100), 309)
