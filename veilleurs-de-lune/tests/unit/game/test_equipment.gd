extends GutTest
## Équipement : port, déplacement entre héros, amélioration, sets.

var d: DataLoader
var eq: EquipmentSystem


func before_all() -> void:
	d = StateFixture.data()
	eq = EquipmentSystem.new(d)


func test_stats_de_piece() -> void:
	var s := StateFixture.fresh()
	var uid := eq.create(s, "eq_veille_weapon_epic", 4)
	var st := eq.item_stats(s.equipment_instance(uid))
	assert_eq(st["atk"], 32 + 3 * 4 + 10, "principale + niveau + secondaire atk")
	assert_eq(st["crit_rate"], 25)


func test_equiper_ajoute_les_stats() -> void:
	var s := StateFixture.fresh()
	var prog := HeroProgression.new(d)
	var before: int = prog.final_stats(s, "cendre")["atk"]
	var uid := eq.create(s, "eq_veille_weapon_common")
	assert_eq(eq.equip(s, "cendre", uid), EquipmentSystem.Err.OK)
	assert_eq(prog.final_stats(s, "cendre")["atk"], before + 12)


func test_une_piece_un_porteur() -> void:
	var s := StateFixture.fresh()
	var uid := eq.create(s, "eq_ecorce_armor_rare")
	eq.equip(s, "orme", uid)
	eq.equip(s, "selene", uid)
	assert_eq(int(s.hero("orme")["equipment"]["armor"]), 0, "retirée du premier porteur")
	assert_eq(int(s.hero("selene")["equipment"]["armor"]), uid)
	assert_eq(eq.wearer(s, uid), "selene")


func test_remplacement_dans_l_emplacement() -> void:
	var s := StateFixture.fresh()
	var a := eq.create(s, "eq_veille_helm_common")
	var b := eq.create(s, "eq_veille_helm_rare")
	eq.equip(s, "aurele", a)
	eq.equip(s, "aurele", b)
	assert_eq(int(s.hero("aurele")["equipment"]["helm"]), b)
	assert_eq(eq.wearer(s, a), "")


func test_amelioration_et_maximum() -> void:
	var s := StateFixture.fresh(1_000_000)
	Wallet.new(s).add({"rune_dust": 100000})
	var uid := eq.create(s, "eq_veille_weapon_common")
	var cost := eq.upgrade_cost(s.equipment_instance(uid))
	assert_eq(cost, {"gold": 60, "rune_dust": 3})
	for i in 10:
		assert_eq(eq.upgrade(s, uid), EquipmentSystem.Err.OK)
	assert_eq(eq.upgrade(s, uid), EquipmentSystem.Err.MAXED, "commun : niveau 10 max")


func test_amelioration_sans_ressources() -> void:
	var s := StateFixture.fresh()
	var uid := eq.create(s, "eq_veille_weapon_common")
	assert_eq(eq.upgrade(s, uid), EquipmentSystem.Err.NOT_ENOUGH)
	assert_eq(int(s.equipment_instance(uid)["level"]), 0)


func test_bonus_de_set_2_et_4_pieces() -> void:
	var s := StateFixture.fresh()
	var prog := HeroProgression.new(d)
	var base_hp: int = prog.final_stats(s, "orme")["hp"]
	for slot in ["armor", "helm"]:
		eq.equip(s, "orme", eq.create(s, "eq_ecorce_%s_common" % slot))
	assert_eq(eq.set_mods(s, "orme").size(), 1, "2 pièces")
	var flat := 120   # armure commune
	assert_eq(prog.final_stats(s, "orme")["hp"], (base_hp + flat) * 1100 / 1000)
	for slot in ["weapon", "accessory"]:
		eq.equip(s, "orme", eq.create(s, "eq_ecorce_%s_common" % slot))
	assert_eq(eq.set_mods(s, "orme").size(), 2, "2 + 4 pièces")
	assert_eq(prog.final_stats(s, "orme")["dmg_reduction"], 80)


func test_candidats_tries() -> void:
	var s := StateFixture.fresh()
	eq.create(s, "eq_veille_weapon_common")
	var best := eq.create(s, "eq_veille_weapon_legendary")
	eq.create(s, "eq_veille_armor_epic")
	var c := eq.candidates(s, "weapon")
	assert_eq(c.size(), 2)
	assert_eq(int(c[0]["uid"]), best)
