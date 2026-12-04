extends Node2D
## Tests unitaires Phase 2 : config des vagues, plans (infini), inventaire, boutique, récompenses.

var _checks: int = 0
var _failures: PackedStringArray = []


func _ready() -> void:
	var config: RunConfig = load("res://data/waves/run_config.tres")
	_test_config(config)
	_test_plans(config)
	_test_inventory()
	_test_shop(config)
	_test_rewards(config)
	if _failures.is_empty():
		print("[test_phase_2_systems] %d vérifications OK" % _checks)
	else:
		for failure: String in _failures:
			printerr("ÉCHEC : ", failure)
		print("[test_phase_2_systems] %d échec(s)" % _failures.size())
	get_tree().quit()


func _check(condition: bool, message: String) -> void:
	_checks += 1
	if not condition:
		_failures.append(message)


func _test_config(config: RunConfig) -> void:
	_check(config.waves.size() == 20, "20 vagues")
	var total: float = 0.0
	var previous: float = 0.0
	for wave: WaveData in config.waves:
		_check(wave.duration >= previous, "durées croissantes")
		_check(not wave.spawns.is_empty(), "vague avec ennemis")
		previous = wave.duration
		total += wave.duration
	_check(total >= 780.0 and total <= 900.0, "durée totale ~15 min hors boutique (%d s)" % total)
	_check(config.waves[9].boss != null and config.waves[9].boss.is_boss, "mini-boss vague 10")
	_check(config.tier_bosses.size() >= 2, "boss de palier")


func _test_plans(config: RunConfig) -> void:
	var first: WavePlan = config.make_plan(1)
	_check(first.tier == 0 and first.index_in_tier == 1 and not first.is_final and not first.has_boss(), "plan vague 1")
	var ten: WavePlan = config.make_plan(10)
	_check(ten.has_boss() and ten.boss.id == &"boss_captain", "plan vague 10 : capitaine")
	var twenty: WavePlan = config.make_plan(20)
	_check(twenty.is_final and twenty.boss.id == &"boss_gorgon", "plan vague 20 : Gorgone")
	var twenty_one: WavePlan = config.make_plan(21)
	_check(twenty_one.tier == 1 and twenty_one.index_in_tier == 1, "vague 21 = palier 1")
	_check(is_equal_approx(twenty_one.hp_multiplier, first.hp_multiplier * config.endless_hp_multiplier), "PV ×palier")
	_check(is_equal_approx(twenty_one.damage_multiplier, first.damage_multiplier * config.endless_damage_multiplier), "dégâts ×palier")
	_check(is_equal_approx(twenty_one.spawn_rate(0.0), first.spawn_rate(0.0) * config.endless_rate_multiplier), "débit ×palier")
	var forty: WavePlan = config.make_plan(40)
	_check(forty.is_final and forty.boss.id == &"boss_hydra", "vague 40 : boss différent")
	_check(is_equal_approx(forty.boss_hp_multiplier, config.endless_hp_multiplier), "PV du boss ×palier seulement")
	_check(config.make_plan(60).boss.id == &"boss_chimera" and config.make_plan(120).boss.id == &"boss_gorgon", "boss en boucle")


func _test_inventory() -> void:
	var stats: Stats = Stats.new()
	var inventory: RunInventory = RunInventory.new(stats, 2)
	var a: WeaponData = load("res://data/weapons/ember_spit.tres")
	var b: WeaponData = load("res://data/weapons/stalactites.tres")
	var c: WeaponData = load("res://data/weapons/venom_thorns.tres")
	_check(inventory.add_weapon(a) and inventory.add_weapon(b), "deux armes")
	_check(not inventory.can_add_weapon(c) and not inventory.add_weapon(c), "slots pleins")
	_check(inventory.add_weapon(a) and inventory.weapons[0].level == 2, "doublon = niveau +1")
	inventory.add_weapon(a)
	inventory.add_weapon(a)
	_check(inventory.weapons[0].level == WeaponData.MAX_LEVEL and not inventory.can_add_weapon(a), "niveau max + slots pleins")
	_check(a.get_damage(4) > a.get_damage(1) and a.get_cooldown(4) < a.get_cooldown(1), "niveaux d'arme")
	_check(a.get_projectile_count(3) == a.projectile_count + 1, "projectile bonus niv. 3")
	var item: ItemData = load("res://data/items/shop/rage_collar.tres")
	inventory.add_item(item)
	inventory.add_item(item)
	_check(inventory.count_item(item) == 2, "items cumulés")
	_check(is_equal_approx(stats.get_value(Stat.DAMAGE), 1.4) and is_equal_approx(stats.get_value(Stat.MAX_HP), 14.0), "items → stats")
	inventory.add_gold(50)
	_check(inventory.spend(30) and not inventory.spend(30) and inventory.gold == 20 and inventory.gold_collected == 50, "or")


func _test_shop(config: RunConfig) -> void:
	var stats: Stats = Stats.new()
	var inventory: RunInventory = RunInventory.new(stats, config.weapon_slots)
	var shop: Shop = Shop.create(config)
	shop.prepare(2)
	_check(shop.offers.size() == config.shop_offer_count, "nombre d'offres")
	var all_set: bool = true
	for offer: Resource in shop.offers:
		all_set = all_set and (offer is WeaponData or offer is ItemData)
	_check(all_set, "offres valides")
	_check(not shop.can_buy(0, inventory), "pas d'or, pas d'achat")
	inventory.add_gold(1000)
	var locked_offer: Resource = shop.offers[0]
	shop.toggle_lock(0)
	var cost: int = shop.reroll_cost()
	var gold_before: int = inventory.gold
	_check(shop.reroll(inventory) and inventory.gold == gold_before - cost, "relance payée")
	_check(shop.reroll_cost() == cost + config.reroll_step, "relance plus chère")
	_check(shop.offers[0] == locked_offer and shop.locked[0], "verrou survit à la relance")
	shop.prepare(3)
	_check(shop.offers[0] == locked_offer and shop.reroll_count == 0, "verrou survit à la boutique suivante")
	var price: int = shop.price(shop.offers[1])
	gold_before = inventory.gold
	_check(shop.buy(1, inventory) and inventory.gold == gold_before - price, "achat")
	_check(shop.offers[1] == null and not shop.can_buy(1, inventory), "offre vendue")
	var item: ItemData = load("res://data/items/shop/sharp_fang.tres")
	shop.prepare(1)
	var early: int = shop.price(item)
	shop.prepare(11)
	_check(shop.price(item) > early, "prix croissants avec les vagues")


func _test_rewards(config: RunConfig) -> void:
	GameState.start_run(null, config)
	GameState.inventory.add_gold(120)
	GameState.bank_tier_bonus(0)
	var win: RunRewards = GameState.compute_rewards(true)
	_check(win.victory and win.bonus_gold == config.victory_gold_bonus and win.total_gold() == 120 + config.victory_gold_bonus, "victoire palier 1")
	var death: RunRewards = GameState.compute_rewards(false)
	_check(death.bonus_gold == config.victory_gold_bonus and death.tiers_completed == 1, "mort en infini : bonus du palier terminé gardé")
	GameState.bank_tier_bonus(1)
	_check(GameState.bonus_gold == config.victory_gold_bonus * 3, "bonus croissant par palier")
	GameState.is_running = false
