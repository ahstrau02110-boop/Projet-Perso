class_name AfkCalculator
extends RefCounted
## Gains hors-ligne — calcul pur et déterministe.
##  - minutes écoulées = (maintenant − dernière récolte) / 60, bornées à [0, plafond] ;
##    une horloge qui recule ne rapporte rien.
##  - ressources = taux/min × minutes ;
##  - butin : espérance (‰ par heure) × durée → partie entière + tirage de la fraction,
##    RNG seedé par (joueur, dernière récolte, maintenant) : même entrée = même butin.
##  - récolte rapide : N minutes de gains immédiats, nombre limité par jour, coût en gemmes croissant.

enum Err { OK, NOTHING, NO_STAGE, LIMIT, NOT_ENOUGH }

var data: DataLoader
var cfg: Dictionary


func _init(data_loader: DataLoader) -> void:
	data = data_loader
	cfg = data.progression["afk"]


func elapsed_minutes(last_unix: int, now_unix: int) -> int:
	if last_unix <= 0 or now_unix <= last_unix:
		return 0
	return mini(int(cfg["cap_minutes"]), (now_unix - last_unix) / 60)


func is_full(last_unix: int, now_unix: int) -> bool:
	return elapsed_minutes(last_unix, now_unix) >= int(cfg["cap_minutes"])


## Butin de `minutes` minutes au taux de l'étape `stage_id`.
func compute(stage_id: String, minutes: int, seed_value: int) -> Dictionary:
	var out := {"gold": 0, "hero_xp": 0, "items": {}, "equipment": [], "minutes": minutes}
	if stage_id == "" or minutes <= 0:
		return out
	var afk: Dictionary = data.raw["stage"][stage_id]["afk"]
	out["gold"] = int(afk["gold_per_min"]) * minutes
	out["hero_xp"] = int(afk["hero_xp_per_min"]) * minutes
	var rng := RandomNumberGenerator.new()
	rng.seed = seed_value
	for d in afk.get("drops", []):
		var n := _count(int(d["per_hour"]), minutes, rng)
		if n > 0:
			out["items"][d["item"]] = n
	var eq: Dictionary = afk.get("equipment", {})
	if not eq.is_empty():
		var n2 := _count(int(eq["per_hour"]), minutes, rng)
		for i in n2:
			out["equipment"].append(_roll_equipment(eq["rarity_weights"], rng))
	return out


## Espérance en ‰/heure → quantité entière (tirage de la partie fractionnaire).
static func _count(per_hour_permille: int, minutes: int, rng: RandomNumberGenerator) -> int:
	var expected_milli := per_hour_permille * minutes / 60   # en millièmes d'unité
	var n := expected_milli / 1000
	if rng.randi_range(0, 999) < expected_milli % 1000:
		n += 1
	return n


func _roll_equipment(weights: Dictionary, rng: RandomNumberGenerator) -> String:
	var order := ["common", "rare", "epic", "legendary"]
	var total := 0
	for r in order:
		total += int(weights.get(r, 0))
	var roll := rng.randi_range(0, maxi(0, total - 1))
	var rarity := "common"
	for r in order:
		roll -= int(weights.get(r, 0))
		if roll < 0:
			rarity = r
			break
	var pool: Array = []
	for id in data.equipment:
		if data.equipment[id]["rarity"] == rarity:
			pool.append(id)
	pool.sort()
	return pool[rng.randi_range(0, pool.size() - 1)] if not pool.is_empty() else ""


static func seed_for(player_id: String, a: int, b: int) -> int:
	return ("%s|%d|%d" % [player_id, a, b]).hash()


# ---------------------------------------------------------------- opérations sur l'état

func pending(state: GameState, now_unix: int) -> Dictionary:
	var stage := CampaignProgress.new(data).afk_stage(state)
	var last := int(state.afk()["last_claim"])
	var minutes := elapsed_minutes(last, now_unix)
	return compute(stage, minutes, seed_for(state.player_id(), last, now_unix))


## Récolte du coffre. Le compteur repart de maintenant (le temps au-delà du plafond est perdu).
func claim(state: GameState, now_unix: int) -> Dictionary:
	var stage := CampaignProgress.new(data).afk_stage(state)
	var last := int(state.afk()["last_claim"])
	if stage == "":
		state.afk()["last_claim"] = now_unix
		return {"error": Err.NO_STAGE}
	var minutes := elapsed_minutes(last, now_unix)
	if minutes < int(cfg["min_claim_minutes"]):
		return {"error": Err.NOTHING}
	var loot := compute(stage, minutes, seed_for(state.player_id(), last, now_unix))
	state.afk()["last_claim"] = now_unix
	var granted := Rewards.grant(data, state, _as_rewards(loot), "afk_claim")
	QuestTracker.record(state, "afk_claim")
	return {"error": Err.OK, "loot": loot, "granted": granted}


func quick_claims_left(state: GameState, day_key: String) -> int:
	var used := int(state.afk()["quick_used"]) if state.afk()["quick_day"] == day_key else 0
	return maxi(0, int(cfg["quick_claims_per_day"]) - used)


func quick_claim_cost(state: GameState, day_key: String) -> int:
	var used := int(state.afk()["quick_used"]) if state.afk()["quick_day"] == day_key else 0
	var costs: Array = cfg["quick_claim_gem_costs"]
	return int(costs[mini(used, costs.size() - 1)]) if not costs.is_empty() else 0


func quick_claim(state: GameState, now_unix: int, day_key: String) -> Dictionary:
	var stage := CampaignProgress.new(data).afk_stage(state)
	if stage == "":
		return {"error": Err.NO_STAGE}
	if quick_claims_left(state, day_key) <= 0:
		return {"error": Err.LIMIT}
	var cost := quick_claim_cost(state, day_key)
	if cost > 0 and not Wallet.new(state).spend({"gems": cost}, "afk_quick"):
		return {"error": Err.NOT_ENOUGH}
	var afk := state.afk()
	if afk["quick_day"] != day_key:
		afk["quick_day"] = day_key
		afk["quick_used"] = 0
	var n := int(afk["quick_used"])
	afk["quick_used"] = n + 1
	var loot := compute(stage, int(cfg["quick_claim_minutes"]), seed_for(state.player_id(), now_unix, 1000 + n))
	var granted := Rewards.grant(data, state, _as_rewards(loot), "afk_quick")
	QuestTracker.record(state, "afk_quick")
	return {"error": Err.OK, "loot": loot, "granted": granted, "cost": cost}


static func _as_rewards(loot: Dictionary) -> Dictionary:
	return {"gold": loot["gold"], "hero_xp": loot["hero_xp"], "items": loot["items"], "equipment": loot["equipment"]}


## Jour calendaire UTC (clé de réinitialisation quotidienne).
static func day_key(now_unix: int) -> String:
	var d := Time.get_date_dict_from_unix_time(now_unix)
	return "%04d-%02d-%02d" % [d["year"], d["month"], d["day"]]
