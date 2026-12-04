extends Node
## Phase 4 hors run : sets d'éléments, statuts améliorés, réactions, fusions, grimoire, données.

var _failures: PackedStringArray = []
var _checks: int = 0


func _ready() -> void:
	_test_sets()
	_test_status_families()
	_test_fusions()
	TestConfig.report("test_phase_4_systems", _checks, _failures)
	get_tree().quit(0 if _failures.is_empty() else 1)


func _weapon(id: String) -> WeaponData:
	return load("res://data/weapons/%s.tres" % id) as WeaponData


func _test_sets() -> void:
	var stats: Stats = Stats.new()
	var synergies: SynergyState = SynergyState.create(stats)
	_check(synergies.sets.size() == 6, "6 sets d'éléments (%d)" % synergies.sets.size())
	var weapons: Array[WeaponSlot] = [WeaponSlot.new(_weapon("fire_breath"), 1)]
	synergies.refresh(weapons)
	_check(synergies.points_of(Element.FIRE) == 1 and synergies.tier_count(Element.FIRE) == 0, "feu 1 point : aucun palier")
	_check(is_equal_approx(stats.get_value(&"damage_feu"), 1.0), "dégâts de feu de base")
	weapons[0].level = 2
	synergies.refresh(weapons)
	_check(synergies.tier_count(Element.FIRE) == 1 and is_equal_approx(stats.get_value(&"damage_feu"), 1.15), "feu 2 : +15 %")
	var burn: StatusData = load("res://data/statuses/burn.tres")
	_check(synergies.upgrade(burn) == burn, "feu 2 : brûlure normale")
	weapons.append(WeaponSlot.new(_weapon("fireball"), 2))
	synergies.refresh(weapons)
	_check(synergies.points_of(Element.FIRE) == 4 and synergies.upgrade(burn).id == &"burn_spreading", "feu 4 : brûlure propagée")
	weapons.append(WeaponSlot.new(_weapon("ember_rain"), 2))
	synergies.refresh(weapons)
	_check(synergies.tier_count(Element.FIRE) == 3 and is_equal_approx(stats.get_value(&"damage_feu"), 1.35), "feu 6 : +35 % au total")
	synergies.refresh([] as Array[WeaponSlot])
	_check(is_equal_approx(stats.get_value(&"damage_feu"), 1.0) and synergies.upgrade(burn) == burn, "sets retirés sans arme")
	var neutral: Array[WeaponSlot] = [WeaponSlot.new(_weapon("claws"), 4)]
	synergies.refresh(neutral)
	_check(synergies.points.is_empty(), "arme neutre : aucun point")
	var lightning: Array[WeaponSlot] = [WeaponSlot.new(_weapon("chain_lightning"), 4)]
	synergies.refresh(lightning)
	_check(is_equal_approx(stats.get_value(Stat.CHAIN_BONUS), 1.0), "foudre 4 : +1 cible de chaîne")
	var rock: Array[WeaponSlot] = [WeaponSlot.new(_weapon("rockfall"), 4), WeaponSlot.new(_weapon("tail_swipe"), 2)]
	synergies.refresh(rock)
	_check(is_equal_approx(stats.get_value(Stat.ARMOR), 5.0), "roche 6 : +5 armure")
	var stats_mult: Stats = Stats.new()
	stats_mult.add_modifiers(&"x", [StatModifier.create(&"damage_feu", 0.5)] as Array[StatModifier])
	_check(is_equal_approx(Weapon.damage_multiplier(_weapon("fireball"), stats_mult), 1.5), "dégâts d'élément appliqués aux armes de l'élément")
	_check(is_equal_approx(Weapon.damage_multiplier(_weapon("frost_breath"), stats_mult), 1.0), "dégâts d'élément sans effet sur les autres")


func _test_status_families() -> void:
	var burn: StatusData = load("res://data/statuses/burn.tres")
	var spreading: StatusData = load("res://data/statuses/burn_spreading.tres")
	var burning: StatusSet = StatusSet.new()
	burning.apply(burn, 1.0, false)
	burning.apply(spreading, 2.0, false)
	_check(burning.size() == 1 and burning.has(&"burn") and burning.has(&"burn_spreading"), "version améliorée remplace l'originale")
	_check(burning.status_at(0) == spreading, "statut amélioré actif")
	var venom: StatusData = load("res://data/statuses/venom.tres")
	var poisoned: StatusSet = StatusSet.new()
	for i: int in 25:
		poisoned.apply(venom, 1.0, false)
	_check(poisoned.stacks_of(&"poison") == 20, "venin : 20 cumuls")


func _test_fusions() -> void:
	var fusions: Array[Resource] = DataLoader.load_all(SynergyState.FUSIONS_DIR)
	_check(fusions.size() == 6, "6 fusions (%d)" % fusions.size())
	var results: Dictionary = {}
	for res: Resource in fusions:
		var fusion: FusionData = res as FusionData
		_check(fusion.weapon_a != null and fusion.weapon_b != null and fusion.result != null, "fusion %s complète" % fusion.id)
		_check(fusion.weapon_a.in_shop and fusion.weapon_b.in_shop and not fusion.result.in_shop, "fusion %s : ingrédients en boutique, résultat secret" % fusion.id)
		results[fusion.result.id] = true
	_check(results.size() == 6, "6 armes fusionnées distinctes")
	var stats: Stats = Stats.new()
	var inventory: RunInventory = RunInventory.new(stats)
	var inferno: FusionData = load("res://data/synergies/fusions/1_inferno.tres")
	inventory.fusions = [inferno]
	var fused: Array[FusionData] = []
	inventory.fused.connect(func(fusion: FusionData) -> void: fused.append(fusion))
	inventory.add_weapon(_weapon("claws"))
	for i: int in 4:
		inventory.add_weapon(_weapon("fire_breath"))
	for i: int in 3:
		inventory.add_weapon(_weapon("fireball"))
	_check(fused.is_empty() and inventory.weapons.size() == 3, "pas de fusion avant le niveau max des deux")
	inventory.add_weapon(_weapon("fireball"))
	_check(fused.size() == 1 and inventory.weapons.size() == 2, "fusion au niveau max : 2 slots → 1")
	_check(inventory.weapons[1].data.id == &"inferno" and inventory.weapons[1].level == WeaponData.MAX_LEVEL, "arme fusionnée au niveau max, à la place de la première")
	_check(inventory.weapons[0].data.id == &"claws", "autres armes intactes")


func _check(condition: bool, message: String) -> void:
	_checks += 1
	if not condition:
		_failures.append(message)
