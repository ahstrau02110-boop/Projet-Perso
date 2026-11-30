extends GutTest
## Économie : les 3 profils terminent la campagne, sans mur de paiement.

const F := preload("res://tests/helpers/battle_fixture.gd")


func _profiles() -> Array:
	return JSON.parse_string(FileAccess.get_file_as_string("res://balance/profiles.json"))["profiles"]


func test_profils_terminent_la_campagne_sans_mur_de_paiement() -> void:
	var res := {}
	for p in _profiles():
		res[p["id"]] = ProgressionSim.new(F.data(), p, 1).run(10)
	for id in res:
		assert_eq(res[id]["frontier"], "", "%s termine les 2 chapitres en 10 jours" % id)
	var f2p: float = res["f2p"]["chapters"]["ch2"]
	var whale: float = res["whale"]["chapters"]["ch2"]
	assert_lte(f2p / whale, 2.0, "le non-payant n'est pas plus de 2× plus lent (pas de mur de paiement)")
	assert_lte(float(res["f2p"]["chapters"]["ch1"]), 36.0, "chapitre 1 en moins d'un jour et demi pour un non-payant")


func test_progression_deterministe() -> void:
	var p: Dictionary = _profiles()[0]
	var a := ProgressionSim.new(F.data(), p, 3).run(3)
	var b := ProgressionSim.new(F.data(), p, 3).run(3)
	assert_eq(a, b)
