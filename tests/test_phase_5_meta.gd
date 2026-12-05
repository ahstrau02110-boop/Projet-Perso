extends Node
## Phase 5 : sauvegarde v2 et migration, améliorations (coûts, rendements décroissants, plafonds),
## production hors-ligne plafonnée, œufs et espèces, bonus appliqués en run, récompenses créditées.

const PATH: String = "user://test_meta.json"

var _failures: PackedStringArray = []
var _checks: int = 0


func _ready() -> void:
	_test_migration()
	_test_upgrade_data()
	_test_buy()
	_test_offline()
	_test_eggs()
	_test_species()
	_test_run_bonuses()
	_test_bank_run()
	_test_roundtrip()
	DirAccess.remove_absolute(ProjectSettings.globalize_path(PATH))
	TestConfig.report("test_phase_5_meta", _checks, _failures)
	get_tree().quit(0 if _failures.is_empty() else 1)


func _fresh() -> void:
	SaveManager.use_path(PATH, true)
	Meta.reload()


func _upgrade(id: StringName) -> LairUpgradeData:
	for upgrade: LairUpgradeData in Meta.upgrades:
		if upgrade.id == id:
			return upgrade
	return null


func _species(id: StringName) -> SpeciesData:
	for species: SpeciesData in Meta.species:
		if species.id == id:
			return species
	return null


func _test_migration() -> void:
	var v1: Dictionary = {"version": 1, "codex": ["steam", "fusion_inferno"]}
	var migrated: Dictionary = SaveManager.migrate(v1)
	var codex: Array = migrated["codex"]
	_check(str(migrated["version"]) == str(SaveManager.SAVE_VERSION) and codex.size() == 2, "migration v1 → v2 : grimoire conservé")
	_check(str(migrated["gold"]) == "0" and str(migrated["species"]) == str(["fire"]), "migration v1 → v2 : méta vierge, Feu débloqué")
	var broken: Dictionary = SaveManager.migrate({"version": 2, "gold": "beaucoup", "gems": 12.0})
	_check(str(broken["gold"]) == "0" and roundi(float(str(broken["gems"]))) == 12, "champ invalide ignoré, champ valide gardé")


func _test_upgrade_data() -> void:
	_check(Meta.upgrades.size() >= 8, "au moins 8 améliorations (%d)" % Meta.upgrades.size())
	var scales: LairUpgradeData = _upgrade(&"scales")
	_check(is_equal_approx(scales.total(1), 3.0) and scales.total(2) - scales.total(1) < scales.total(1), "rendements décroissants")
	_check(scales.cost(1) > scales.cost(0) and scales.cost(scales.max_level) == -1, "coût croissant puis plafond")
	var rack: LairUpgradeData = _upgrade(&"rack")
	_check(rack.currency == LairUpgradeData.Currency.GEMS and rack.max_level == 2, "Râtelier : 2 emplacements max, en gemmes")
	for upgrade: LairUpgradeData in Meta.upgrades:
		_check(upgrade.describe(1) != "" and upgrade.cost(0) > 0, "%s : décrite et payante" % upgrade.id)


func _test_buy() -> void:
	_fresh()
	var claws: LairUpgradeData = _upgrade(&"claws")
	_check(not Meta.buy(claws) and Meta.level_of(claws) == 0, "achat refusé sans or")
	Meta.add_gold(1000)
	var price: int = Meta.cost_of(claws)
	_check(Meta.buy(claws) and Meta.level_of(claws) == 1 and Meta.gold() == 1000 - price, "achat : niveau +1, or débité")
	var rack: LairUpgradeData = _upgrade(&"rack")
	_check(not Meta.buy(rack), "amélioration en gemmes refusée avec de l'or seul")
	Meta.add_gems(1000)
	Meta.buy(rack)
	Meta.buy(rack)
	_check(Meta.level_of(rack) == 2 and not Meta.buy(rack), "plafond respecté")


func _test_offline() -> void:
	_fresh()
	var now: float = Time.get_unix_time_from_system()
	SaveManager.set_value("last_seen", now - 3600.0)
	var hour: Dictionary = Meta.collect(now)
	var earned: int = hour["gold"]
	_check(earned == roundi(Meta.BASE_GOLD_RATE) and is_equal_approx(Meta.egg_progress(), Meta.BASE_EGG_RATE), "1 h d'absence : production de base")
	SaveManager.set_value("last_seen", now - 20.0 * 3600.0)
	var gold_before: int = Meta.gold()
	Meta.collect(now)
	_check(Meta.gold() - gold_before == roundi(Meta.BASE_GOLD_RATE * Meta.OFFLINE_CAP_HOURS), "absence plafonnée à 8 h")
	SaveManager.set_value("last_seen", now + 500.0)
	gold_before = Meta.gold()
	Meta.collect(now)
	_check(Meta.gold() == gold_before, "horloge reculée : aucune production négative")
	Meta.add_gold(10000)
	Meta.buy(_upgrade(&"treasury"))
	_check(Meta.gold_rate() > Meta.BASE_GOLD_RATE, "le trésor augmente la production")
	var rate: float = Meta.gold_rate()
	SaveManager.discover(&"steam")
	_check(is_equal_approx(Meta.gold_rate(), rate * (1.0 + Meta.CODEX_BONUS)), "le grimoire augmente la production")
	# Relance du jeu : la production hors-ligne est calculée au chargement.
	SaveManager.set_value("last_seen", now - 7200.0)
	SaveManager.save()
	SaveManager.load_save()
	Meta.reload()
	_check(Meta.offline_gold > 0 and Meta.offline_hours > 1.9, "production hors-ligne au chargement")


func _test_eggs() -> void:
	_fresh()
	_check(Meta.is_unlocked(_species(&"fire")) and not Meta.is_unlocked(_species(&"ice")), "seul le Feu est débloqué au départ")
	_check(Meta.hatch() == null, "œuf pas prêt : pas d'éclosion")
	var unlocked: Array[StringName] = [&"fire"]
	for i: int in Meta.species.size() - 1:
		var cost: float = Meta.egg_cost()
		Meta.add_egg_progress(cost * 2.0)
		_check(is_equal_approx(Meta.egg_progress(), cost), "progression plafonnée au coût de l'œuf")
		var born: SpeciesData = Meta.hatch()
		_check(born != null and not unlocked.has(born.id), "éclosion : nouvelle espèce")
		if born != null:
			unlocked.append(born.id)
		_check(Meta.egg_cost() > cost, "chaque œuf coûte plus cher")
	var gems: int = Meta.gems()
	Meta.add_egg_progress(Meta.egg_cost())
	_check(Meta.hatch() == null and Meta.gems() == gems + Meta.DUPLICATE_EGG_GEMS, "toutes les espèces : l'œuf donne des gemmes")


func _test_species() -> void:
	_check(Meta.species.size() == 6, "6 espèces")
	for species: SpeciesData in Meta.species:
		_check(species.texture != null and species.starting_weapon != null and not species.passive_modifiers.is_empty()
			and species.description != "", "%s : sprite, arme de départ, passif" % species.id)
	_fresh()
	Meta.select_species(_species(&"ice"))
	_check(Meta.selected_species().id == &"fire", "espèce verrouillée non sélectionnable")
	SaveManager.get_list("species").append("ice")
	Meta.select_species(_species(&"ice"))
	_check(Meta.selected_species().id == &"ice", "espèce débloquée sélectionnée")


func _test_run_bonuses() -> void:
	_fresh()
	Meta.add_gold(100000)
	Meta.add_gems(1000)
	for id: StringName in [&"scales", &"claws", &"purse", &"rack"]:
		Meta.buy(_upgrade(id))
	var bonuses: RunBonuses = Meta.run_bonuses()
	_check(bonuses.modifiers.size() == 2 and bonuses.starting_gold == 10 and bonuses.extra_slots == 1, "bonus de run collectés")
	GameState.start_run(_species(&"rock"), RunConfig.new(), bonuses)
	var stats: Stats = GameState.stats
	_check(is_equal_approx(stats.get_value(Stat.MAX_HP), Stat.DEFAULTS[Stat.MAX_HP] + 3.0 + 5.0), "PV max : base + repaire + espèce")
	_check(is_equal_approx(stats.get_value(Stat.DAMAGE), 1.05), "dégâts du repaire (multiplicateur)")
	_check(is_equal_approx(stats.get_value(&"damage_roche"), 1.15) and stats.get_value(Stat.MOVE_SPEED) < Stat.DEFAULTS[Stat.MOVE_SPEED], "passif de la Roche")
	_check(GameState.inventory.weapons[0].data.id == &"rockfall", "arme de départ de l'espèce")
	_check(GameState.inventory.max_weapon_slots == 7, "emplacement d'arme en plus")
	_check(GameState.inventory.gold == 10 and GameState.inventory.gold_collected == 0, "or de départ non compté comme ramassé")
	GameState.is_running = false


func _test_bank_run() -> void:
	_fresh()
	var rewards: RunRewards = RunRewards.new()
	rewards.victory = true
	rewards.waves_cleared = 20
	rewards.gold_collected = 900
	rewards.gems_collected = 12
	rewards.bonus_gold = 150
	rewards.bonus_gems = 10
	Events.run_ended.emit(rewards)
	_check(Meta.gold() == 1050 and Meta.gems() == 22, "récompenses de run créditées")
	_check(is_equal_approx(Meta.egg_progress(), Meta.EGG_PER_WAVE * 20.0), "les vagues chauffent l'œuf")
	_check(SaveManager.get_int("runs") == 1 and SaveManager.get_int("victories") == 1 and SaveManager.get_int("best_wave") == 20, "statistiques de runs")


func _test_roundtrip() -> void:
	SaveManager.load_save()
	_check(Meta.gold() == 1050 and Meta.gems() == 22 and SaveManager.get_int("runs") == 1, "sauvegarde relue à l'identique")
	var text: String = FileAccess.get_file_as_string(PATH)
	_check(text.contains("\"version\": 2"), "fichier JSON versionné")


func _check(condition: bool, message: String) -> void:
	_checks += 1
	if not condition:
		_failures.append(message)
