class_name GachaService
extends RefCounted
## Invocations appliquées à l'état : coût (parchemins de la bannière d'abord, sinon
## gemmes, débit atomique), tirages, nouveaux héros / doublons → fragments, pity par
## groupe, historique borné. RNG seedé par (joueur, groupe de pity, n° de tirage) :
## recharger la partie ne permet pas de retirer un résultat.

enum Err { OK, UNKNOWN_BANNER, NOT_ENOUGH, LIMIT }

var data: DataLoader
var prog: HeroProgression


func _init(data_loader: DataLoader) -> void:
	data = data_loader
	prog = HeroProgression.new(data)


static func gacha_state(state: GameState) -> Dictionary:
	var g: Dictionary = state.data.get_or_add("gacha", {})
	g.get_or_add("pity", {})
	g.get_or_add("history", [])
	g.get_or_add("total_pulls", 0)
	g.get_or_add("banner_pulls", {})
	return g


func banner_pulls(state: GameState, banner_id: String) -> int:
	return int(gacha_state(state)["banner_pulls"].get(banner_id, 0))


## Tirages encore possibles sur une bannière limitée (-1 = illimité).
func pulls_left(state: GameState, banner_id: String) -> int:
	var b: Dictionary = data.banners[banner_id]
	if not b.has("max_pulls"):
		return -1
	return maxi(0, int(b["max_pulls"]) - banner_pulls(state, banner_id))


## Bannières visibles : les bannières limitées disparaissent une fois épuisées.
func available_banners(state: GameState) -> Array[String]:
	var out: Array[String] = []
	for id in data.banners:
		if pulls_left(state, id) != 0:
			out.append(id)
	out.sort_custom(func(a: String, b: String) -> bool:
		return _banner_order(a) < _banner_order(b) or (_banner_order(a) == _banner_order(b) and a < b))
	return out


func _banner_order(id: String) -> int:
	return {"beginner": 0, "featured": 1, "standard": 2}.get(data.banners[id]["kind"], 3)


func allowed_counts(banner_id: String) -> Array[int]:
	if data.banners[banner_id].get("multi_only", false):
		return [10]
	return [1, 10]


func pity(state: GameState, banner_id: String) -> Dictionary:
	var b: Dictionary = data.banners[banner_id]
	return gacha_state(state)["pity"].get_or_add(b["pity_group"], GachaEngine.new_pity())


func pulls_to_hard_pity(state: GameState, banner_id: String) -> int:
	var b: Dictionary = data.banners[banner_id]
	return int(b["hard_pity"]) - int(pity(state, banner_id)["since_legendary"])


## Coût d'une invocation de `count` tirages : parchemins si assez, sinon gemmes.
func cost(state: GameState, banner_id: String, count: int) -> Dictionary:
	var b: Dictionary = data.banners[banner_id]
	if state.balance(b["scroll"]) >= count:
		return {b["scroll"]: count}
	if count == 10:
		return b["cost_multi"].duplicate()
	var single: Dictionary = b["cost_single"]
	var out := {}
	for k in single:
		out[k] = int(single[k]) * count
	return out


func summon(state: GameState, banner_id: String, count: int, now_unix: int = 0) -> Dictionary:
	if not data.banners.has(banner_id):
		return {"error": Err.UNKNOWN_BANNER, "results": []}
	var b: Dictionary = data.banners[banner_id]
	if not (count in allowed_counts(banner_id)):
		return {"error": Err.LIMIT, "results": []}
	var left := pulls_left(state, banner_id)
	if left >= 0 and count > left:
		return {"error": Err.LIMIT, "results": []}
	if not Wallet.new(state).spend(cost(state, banner_id, count), "summon:" + banner_id):
		return {"error": Err.NOT_ENOUGH, "results": []}
	var g := gacha_state(state)
	var p := pity(state, banner_id)
	var results: Array[Dictionary] = []
	for i in count:
		var rng := RandomNumberGenerator.new()
		rng.seed = ("%s|%s|%d" % [state.player_id(), b["pity_group"], int(g["total_pulls"])]).hash()
		# héros versé à chaque tirage : le filtre « légendaire non possédé » en tient compte
		results.append(_apply_one(state, banner_id, GachaEngine.pull(p, _effective_banner(state, b), rng), now_unix))
	_finish(state, banner_id, count)
	return {"error": Err.OK, "results": results}


## Moyen de paiement d'une invocation (pour le serveur) : « scroll » ou « gems ».
func payment(state: GameState, banner_id: String, count: int) -> String:
	return "gems" if cost(state, banner_id, count).has("gems") else "scroll"


func can_summon(state: GameState, banner_id: String, count: int) -> Err:
	if not data.banners.has(banner_id):
		return Err.UNKNOWN_BANNER
	if not (count in allowed_counts(banner_id)):
		return Err.LIMIT
	var left := pulls_left(state, banner_id)
	if left >= 0 and count > left:
		return Err.LIMIT
	if not Wallet.new(state).can_afford(cost(state, banner_id, count)):
		return Err.NOT_ENOUGH
	return Err.OK


## Invocation tirée par le serveur (autorité en ligne) : le coût est débité ici, les
## résultats et le pity viennent du serveur. `server` = réponse de /v1/gacha/summon.
func apply_server(state: GameState, banner_id: String, count: int, server: Dictionary, now_unix: int = 0) -> Dictionary:
	var err := can_summon(state, banner_id, count)
	if err != Err.OK:
		return {"error": err, "results": []}
	var b: Dictionary = data.banners[banner_id]
	Wallet.new(state).spend(cost(state, banner_id, count), "summon_online:" + banner_id)
	var results: Array[Dictionary] = []
	for r in server["results"]:
		results.append({"rarity": String(r["rarity"]), "hero": String(r["hero"]), "featured": bool(r["featured"]),
			"lost_5050": bool(r["lost_5050"]), "pity": int(r["pity"])})
	var out: Array[Dictionary] = []
	for r in results:
		out.append(_apply_one(state, banner_id, r, now_unix))
	_finish(state, banner_id, count)
	var sp: Dictionary = server["pity"]
	gacha_state(state)["pity"][b["pity_group"]] = {"since_legendary": int(sp["since_legendary"]), "since_epic": int(sp["since_epic"]), "guaranteed": bool(sp["guaranteed"])}
	gacha_state(state)["banner_pulls"][banner_id] = int(server.get("banner_pulls", banner_pulls(state, banner_id)))
	return {"error": Err.OK, "results": out}


## Partie commune : héros ou fragments, historique.
func _apply_one(state: GameState, banner_id: String, r: Dictionary, now_unix: int) -> Dictionary:
	var g := gacha_state(state)
	g["total_pulls"] = int(g["total_pulls"]) + 1
	r.merge(_grant_hero(state, r["hero"], r["rarity"]))
	_history(g, {"t": now_unix, "banner": banner_id, "hero": r["hero"], "rarity": r["rarity"], "pity": r["pity"]})
	return r


func _finish(state: GameState, banner_id: String, count: int) -> void:
	gacha_state(state)["banner_pulls"][banner_id] = banner_pulls(state, banner_id) + count
	QuestTracker.record(state, "summon", count)


## `new_legendary_first` : le pool légendaire est réduit aux héros non possédés (s'il en reste).
func _effective_banner(state: GameState, b: Dictionary) -> Dictionary:
	if not b.get("new_legendary_first", false):
		return b
	var fresh: Array = (b["pool"]["legendary"] as Array).filter(func(h: String) -> bool: return not state.has_hero(h))
	if fresh.is_empty():
		return b
	var eb := b.duplicate(true)
	eb["pool"]["legendary"] = fresh
	return eb


func _grant_hero(state: GameState, hero_id: String, rarity: String) -> Dictionary:
	if not state.has_hero(hero_id):
		state.add_hero(hero_id, prog.start_stars(hero_id))
		QuestTracker.record_best(state, "heroes", state.heroes().size())
		return {"new": true, "shards": 0}
	var n := int(data.progression["gacha"]["duplicate_shards"][rarity])
	Wallet.new(state).add({prog.shard_id(hero_id): n}, "duplicate")
	return {"new": false, "shards": n}


func _history(g: Dictionary, entry: Dictionary) -> void:
	var h: Array = g["history"]
	h.push_front(entry)
	var cap := int(data.progression["gacha"]["history_size"])
	while h.size() > cap:
		h.pop_back()
