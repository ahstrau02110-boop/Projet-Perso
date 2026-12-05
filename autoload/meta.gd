extends Node
## Progression entre les runs : monnaies, améliorations du repaire, production (y compris hors-ligne),
## œufs et espèces. Données dans SaveManager ; contenu dans data/lair et data/species.

const UPGRADES_DIR: String = "res://data/lair/upgrades"
const SPECIES_DIR: String = "res://data/species"
const ARENAS_DIR: String = "res://data/arenas"
const SOURCE: StringName = &"lair"
const SPECIES_SOURCE: StringName = &"species"

## Production de base du repaire, sans amélioration.
const BASE_GOLD_RATE: float = 20.0
## Points d'incubation par heure ; un œuf coûte EGG_COST × (1 + EGG_COST_GROWTH × œufs déjà éclos).
const BASE_EGG_RATE: float = 25.0
const EGG_COST: float = 100.0
const EGG_COST_GROWTH: float = 0.5
## Points d'incubation par vague terminée en run.
const EGG_PER_WAVE: float = 3.0
## Production hors-ligne plafonnée.
const OFFLINE_CAP_HOURS: float = 8.0
## Chaque entrée du grimoire augmente la production du repaire.
const CODEX_BONUS: float = 0.05
## Gemmes données par un œuf quand toutes les espèces sont déjà là.
const DUPLICATE_EGG_GEMS: int = 25

var upgrades: Array[LairUpgradeData] = []
var species: Array[SpeciesData] = []
var arenas: Array[ArenaData] = []
## Gains de la dernière absence (affichés une fois au repaire) : or, points d'œuf, heures.
var offline_gold: int = 0
var offline_egg: float = 0.0
var offline_hours: float = 0.0

## Or fractionnaire produit en direct, crédité dès qu'il atteint 1.
var _gold_remainder: float = 0.0


func _ready() -> void:
	for res: Resource in DataLoader.load_all(UPGRADES_DIR):
		upgrades.append(res as LairUpgradeData)
	for res: Resource in DataLoader.load_all(SPECIES_DIR):
		species.append(res as SpeciesData)
	for res: Resource in DataLoader.load_all(ARENAS_DIR):
		arenas.append(res as ArenaData)
	Events.run_ended.connect(bank_run)
	reload()


## Relit la sauvegarde courante et calcule la production pendant l'absence.
func reload() -> void:
	_gold_remainder = 0.0
	var last: float = SaveManager.get_float("last_seen")
	var now: float = Time.get_unix_time_from_system()
	offline_gold = 0
	offline_egg = 0.0
	offline_hours = 0.0
	if last > 0.0:
		var produced: Dictionary = collect(now)
		offline_gold = produced["gold"]
		offline_egg = produced["egg"]
		offline_hours = produced["hours"]
	else:
		SaveManager.set_value("last_seen", now)


## Produit depuis `last_seen` jusqu'à `now` (secondes Unix), plafonné à 8 h. Retourne or, œuf, heures.
func collect(now: float) -> Dictionary:
	var last: float = SaveManager.get_float("last_seen")
	var hours: float = clampf((now - last) / 3600.0, 0.0, OFFLINE_CAP_HOURS)
	SaveManager.set_value("last_seen", now)
	_gold_remainder += gold_rate() * hours
	var earned: int = floori(_gold_remainder)
	_gold_remainder -= earned
	var egg: float = egg_rate() * hours
	add_gold(earned)
	add_egg_progress(egg)
	SaveManager.save()
	return {"gold": earned, "egg": egg, "hours": hours}


func gold() -> int:
	return SaveManager.get_int("gold")


func gems() -> int:
	return SaveManager.get_int("gems")


func add_gold(amount: int) -> void:
	SaveManager.set_value("gold", gold() + amount)


func add_gems(amount: int) -> void:
	SaveManager.set_value("gems", gems() + amount)


func production_multiplier() -> float:
	return 1.0 + CODEX_BONUS * SaveManager.codex_size()


func gold_rate() -> float:
	return (BASE_GOLD_RATE + effect_total(LairUpgradeData.Effect.GOLD_RATE)) * production_multiplier()


func egg_rate() -> float:
	return BASE_EGG_RATE * (1.0 + effect_total(LairUpgradeData.Effect.EGG_RATE)) * production_multiplier()


# --- Améliorations ---

func level_of(upgrade: LairUpgradeData) -> int:
	return roundi(float(str(SaveManager.get_dict("upgrades").get(String(upgrade.id), 0))))


func cost_of(upgrade: LairUpgradeData) -> int:
	return upgrade.cost(level_of(upgrade))


func can_buy(upgrade: LairUpgradeData) -> bool:
	var price: int = cost_of(upgrade)
	if price < 0:
		return false
	return (gold() if upgrade.currency == LairUpgradeData.Currency.GOLD else gems()) >= price


func buy(upgrade: LairUpgradeData) -> bool:
	if not can_buy(upgrade):
		return false
	var price: int = cost_of(upgrade)
	if upgrade.currency == LairUpgradeData.Currency.GOLD:
		add_gold(-price)
	else:
		add_gems(-price)
	SaveManager.get_dict("upgrades")[String(upgrade.id)] = level_of(upgrade) + 1
	SaveManager.save()
	Events.lair_changed.emit()
	return true


func effect_total(effect: LairUpgradeData.Effect) -> float:
	var result: float = 0.0
	for upgrade: LairUpgradeData in upgrades:
		if upgrade.effect == effect:
			result += upgrade.total(level_of(upgrade))
	return result


## Bonus permanents pour la prochaine run : améliorations de stats, or de départ, emplacements.
func run_bonuses() -> RunBonuses:
	var bonuses: RunBonuses = RunBonuses.new()
	for upgrade: LairUpgradeData in upgrades:
		var level: int = level_of(upgrade)
		if level > 0 and upgrade.effect == LairUpgradeData.Effect.STAT:
			bonuses.modifiers.append(upgrade.modifier(level))
	bonuses.starting_gold = roundi(effect_total(LairUpgradeData.Effect.START_GOLD))
	bonuses.extra_slots = roundi(effect_total(LairUpgradeData.Effect.WEAPON_SLOTS))
	return bonuses


# --- Œufs et espèces ---

func egg_progress() -> float:
	return SaveManager.get_float("egg_progress")


func egg_cost() -> float:
	return EGG_COST * (1.0 + EGG_COST_GROWTH * SaveManager.get_int("eggs_hatched"))


func add_egg_progress(amount: float) -> void:
	SaveManager.set_value("egg_progress", minf(egg_progress() + amount, egg_cost()))


func egg_ready() -> bool:
	return egg_progress() >= egg_cost() - 0.001


## Fait éclore l'œuf prêt : espèce verrouillée au hasard, ou des gemmes si toutes sont là.
## Retourne l'espèce obtenue (null pour des gemmes, ou si l'œuf n'est pas prêt).
func hatch() -> SpeciesData:
	if not egg_ready():
		return null
	var locked: Array[SpeciesData] = []
	for candidate: SpeciesData in species:
		if not is_unlocked(candidate):
			locked.append(candidate)
	SaveManager.set_value("egg_progress", 0.0)
	SaveManager.set_value("eggs_hatched", SaveManager.get_int("eggs_hatched") + 1)
	var result: SpeciesData = null
	if locked.is_empty():
		add_gems(DUPLICATE_EGG_GEMS)
	else:
		result = locked[randi() % locked.size()]
		SaveManager.get_list("species").append(String(result.id))
	SaveManager.save()
	Events.lair_changed.emit()
	return result


func is_unlocked(candidate: SpeciesData) -> bool:
	return SaveManager.get_list("species").has(String(candidate.id))


func selected_species() -> SpeciesData:
	var wanted: String = SaveManager.get_text("selected_species")
	for candidate: SpeciesData in species:
		if String(candidate.id) == wanted and is_unlocked(candidate):
			return candidate
	return species[0] if not species.is_empty() else null


func select_species(candidate: SpeciesData) -> void:
	if is_unlocked(candidate):
		SaveManager.set_value("selected_species", String(candidate.id))
		SaveManager.save()


func selected_arena() -> ArenaData:
	var wanted: String = SaveManager.get_text("selected_arena")
	for arena: ArenaData in arenas:
		if String(arena.id) == wanted:
			return arena
	return arenas[0] if not arenas.is_empty() else null


func select_arena(arena: ArenaData) -> void:
	SaveManager.set_value("selected_arena", String(arena.id))
	SaveManager.save()


# --- Fin de run ---

## Crédite les récompenses d'une run terminée (victoire, abandon ou mort).
func bank_run(rewards: RunRewards) -> void:
	add_gold(rewards.total_gold())
	add_gems(rewards.total_gems())
	add_egg_progress(EGG_PER_WAVE * rewards.waves_cleared)
	SaveManager.set_value("runs", SaveManager.get_int("runs") + 1)
	if rewards.victory:
		SaveManager.set_value("victories", SaveManager.get_int("victories") + 1)
	SaveManager.set_value("best_wave", maxi(SaveManager.get_int("best_wave"), rewards.waves_cleared))
	SaveManager.save()
	Events.lair_changed.emit()
