class_name GachaService
extends RefCounted
## Invocations appliquées à l'état : coût (parchemins de la bannière d'abord, sinon
## gemmes, débit atomique), tirages, nouveaux héros / doublons → fragments, pity par
## groupe, historique borné. RNG seedé par (joueur, groupe de pity, n° de tirage) :
## recharger la partie ne permet pas de retirer un résultat.

enum Err { OK, UNKNOWN_BANNER, NOT_ENOUGH }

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
	return g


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
	if not Wallet.new(state).spend(cost(state, banner_id, count), "summon:" + banner_id):
		return {"error": Err.NOT_ENOUGH, "results": []}
	var g := gacha_state(state)
	var p := pity(state, banner_id)
	var results: Array[Dictionary] = []
	for i in count:
		var rng := RandomNumberGenerator.new()
		rng.seed = ("%s|%s|%d" % [state.player_id(), b["pity_group"], int(g["total_pulls"])]).hash()
		g["total_pulls"] = int(g["total_pulls"]) + 1
		var r := GachaEngine.pull(p, b, rng)
		r.merge(_grant_hero(state, r["hero"], r["rarity"]))
		results.append(r)
		_history(g, {"t": now_unix, "banner": banner_id, "hero": r["hero"], "rarity": r["rarity"], "pity": r["pity"]})
	return {"error": Err.OK, "results": results}


func _grant_hero(state: GameState, hero_id: String, rarity: String) -> Dictionary:
	if not state.has_hero(hero_id):
		state.add_hero(hero_id, prog.start_stars(hero_id))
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
