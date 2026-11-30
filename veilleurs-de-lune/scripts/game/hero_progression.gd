class_name HeroProgression
extends RefCounted
## Progression des héros : niveau (essence + or), étoiles (fragments), éveil,
## statistiques finales (niveau × étoiles × éveil + équipement + sets) et puissance.

enum Err { OK, NOT_OWNED, AT_CAP, NOT_ENOUGH, MAXED, REQUIREMENT }

var data: DataLoader
var cfg: Dictionary


func _init(data_loader: DataLoader) -> void:
	data = data_loader
	cfg = data.progression


func start_stars(hero_id: String) -> int:
	var h: HeroDef = data.heroes[hero_id]
	return int(cfg["stars"]["start_by_rarity"][h.rarity])


# ---------------------------------------------------------------- niveau

func level_cap(h: Dictionary) -> int:
	var caps: Array = cfg["level"]["cap_by_stars"]
	return int(caps[clampi(int(h["stars"]) - 1, 0, caps.size() - 1)]) + int(h["awaken"]) * int(cfg["awaken"]["level_cap_bonus"])


## Coût pour passer du niveau `level` à `level + 1`.
func level_cost(level: int) -> Dictionary:
	return {"hero_xp": Curves.eval(cfg["level"]["cost_hero_xp"], level), "gold": Curves.eval(cfg["level"]["cost_gold"], level)}


func level_up(state: GameState, hero_id: String) -> Err:
	if not state.has_hero(hero_id):
		return Err.NOT_OWNED
	var h := state.hero(hero_id)
	if int(h["level"]) >= level_cap(h):
		return Err.AT_CAP
	if not Wallet.new(state).spend(level_cost(int(h["level"])), "level_up:" + hero_id):
		return Err.NOT_ENOUGH
	h["level"] = int(h["level"]) + 1
	QuestTracker.record(state, "hero_level")
	return Err.OK


## Monte autant de niveaux que possible (jusqu'au plafond ou aux ressources). Retourne le nombre gagné.
func level_up_max(state: GameState, hero_id: String, limit: int = 1000) -> int:
	var n := 0
	while n < limit and level_up(state, hero_id) == Err.OK:
		n += 1
	return n


# ---------------------------------------------------------------- étoiles

func shard_id(hero_id: String) -> String:
	return "shard_" + hero_id


func star_cost(stars: int) -> int:
	var table: Array = cfg["stars"]["shards_to_next"]
	return int(table[clampi(stars - 1, 0, table.size() - 1)])


func star_up(state: GameState, hero_id: String) -> Err:
	if not state.has_hero(hero_id):
		return Err.NOT_OWNED
	var h := state.hero(hero_id)
	if int(h["stars"]) >= int(cfg["stars"]["max"]):
		return Err.MAXED
	if not Wallet.new(state).spend({shard_id(hero_id): star_cost(int(h["stars"]))}, "star_up:" + hero_id):
		return Err.NOT_ENOUGH
	h["stars"] = int(h["stars"]) + 1
	QuestTracker.record(state, "hero_star")
	return Err.OK


# ---------------------------------------------------------------- éveil

func awaken_cost(h: Dictionary) -> Dictionary:
	var costs: Array = cfg["awaken"]["costs"]
	var i := int(h["awaken"])
	return costs[i] if i < costs.size() else {}


func awaken(state: GameState, hero_id: String) -> Err:
	if not state.has_hero(hero_id):
		return Err.NOT_OWNED
	var h := state.hero(hero_id)
	if int(h["awaken"]) >= int(cfg["awaken"]["max"]):
		return Err.MAXED
	if int(h["stars"]) < int(cfg["awaken"]["requires_stars"]):
		return Err.REQUIREMENT
	if not Wallet.new(state).spend(awaken_cost(h), "awaken:" + hero_id):
		return Err.NOT_ENOUGH
	h["awaken"] = int(h["awaken"]) + 1
	return Err.OK


# ---------------------------------------------------------------- statistiques

## Stats finales prêtes pour le combat (clés de StatsDef + bonus éventuels).
func final_stats(state: GameState, hero_id: String) -> Dictionary:
	var hd: HeroDef = data.heroes[hero_id]
	var h := state.hero(hero_id)
	var stats := hd.base_stats.to_dict()
	var l := int(h["level"]) - 1
	stats["hp"] = hd.base_stats.hp + int(hd.growth["hp"]) * l
	stats["atk"] = hd.base_stats.atk + int(hd.growth["atk"]) * l
	stats["def"] = hd.base_stats.def + int(hd.growth["def"]) * l
	# étoiles au-delà des étoiles de départ + éveil : multiplicateur ‰ sur PV/ATK/DEF
	var mult := 1000 + int(cfg["stars"]["stat_bonus_per_star"]) * (int(h["stars"]) - start_stars(hero_id)) \
		+ int(cfg["awaken"]["stat_bonus"]) * int(h["awaken"])
	for k in ["hp", "atk", "def"]:
		stats[k] = int(stats[k]) * mult / 1000
	# équipement : ajouts à plat, puis bonus de sets
	var eq := EquipmentSystem.new(data)
	var mul_mods := {}
	for inst in eq.hero_items(state, hero_id):
		var s := eq.item_stats(inst)
		for k in s:
			stats[k] = int(stats.get(k, 0)) + int(s[k])
	for m in eq.set_mods(state, hero_id):
		if m["op"] == "add":
			stats[m["stat"]] = int(stats.get(m["stat"], 0)) + int(m["value"])
		else:
			mul_mods[m["stat"]] = int(mul_mods.get(m["stat"], 0)) + int(m["value"])
	for k in mul_mods:
		stats[k] = int(stats.get(k, 0)) * (1000 + int(mul_mods[k])) / 1000
	return stats


## Puissance affichée : indicateur synthétique (pas utilisé par le combat).
static func power(stats: Dictionary) -> int:
	var atk := int(stats.get("atk", 0))
	var crit := int(stats.get("crit_rate", 0)) * (int(stats.get("crit_dmg", 1500)) - 1000) / 1000
	return int(stats.get("hp", 0)) / 6 + atk * 4 + atk * crit / 1000 * 4 + int(stats.get("def", 0)) * 3 + int(stats.get("spd", 0)) * 2


func team_power(state: GameState) -> int:
	var p := 0
	for f in state.formation():
		if state.has_hero(f["hero"]):
			p += power(final_stats(state, f["hero"]))
	return p
