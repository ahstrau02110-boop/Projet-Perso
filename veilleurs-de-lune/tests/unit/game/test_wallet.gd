extends GutTest
## Économie : crédit, débit atomique, refus des montants négatifs.


func _state() -> GameState:
	return GameState.new({"currencies": {"gold": 100, "gems": 5}})


func test_credit_monnaie_et_materiau() -> void:
	var s := _state()
	var w := Wallet.new(s)
	assert_true(w.add({"gold": 50, "rune_dust": 7}))
	assert_eq(s.balance("gold"), 150)
	assert_eq(s.balance("rune_dust"), 7)
	assert_eq(s.materials()["rune_dust"], 7, "les matériaux vont dans l'inventaire")


func test_debit_atomique() -> void:
	var s := _state()
	var w := Wallet.new(s)
	assert_false(w.spend({"gold": 50, "gems": 10}), "gemmes insuffisantes")
	assert_eq(s.balance("gold"), 100, "rien n'a été débité")
	assert_eq(s.balance("gems"), 5)
	assert_true(w.spend({"gold": 50, "gems": 5}))
	assert_eq(s.balance("gold"), 50)
	assert_eq(s.balance("gems"), 0)


func test_montants_negatifs_refuses() -> void:
	var s := _state()
	var w := Wallet.new(s)
	assert_false(w.add({"gold": -10}))
	assert_false(w.spend({"gold": -10}), "un débit négatif créditerait")
	assert_eq(s.balance("gold"), 100)


func test_manquants() -> void:
	var w := Wallet.new(_state())
	assert_eq(w.missing({"gold": 130, "gems": 2, "star_tear": 3}), {"gold": 30, "star_tear": 3})


func test_materiau_vide_retire() -> void:
	var s := _state()
	var w := Wallet.new(s)
	w.add({"rune_dust": 3})
	w.spend({"rune_dust": 3})
	assert_false(s.materials().has("rune_dust"))
	assert_eq(s.balance("rune_dust"), 0)


func test_journal() -> void:
	var w := Wallet.new(_state())
	w.add({"gold": 1}, "test")
	w.spend({"gold": 1}, "test2")
	assert_eq(w.journal.size(), 2)
	assert_eq(w.journal[1]["reason"], "test2")
