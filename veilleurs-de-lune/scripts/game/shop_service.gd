class_name ShopService
extends RefCounted
## Boutique.
##  - Marché : `slots` offres tirées chaque jour (RNG seedé par joueur + jour + n° de
##    rafraîchissement, tirage pondéré sans remise), une seule fois achetables ;
##    rafraîchissements payants limités par jour.
##  - Packs (achat intégré) : n'est versé qu'après un reçu validé par PurchaseService ;
##    bonus de premier achat une seule fois par pack ; limites et offres à durée.
##  - Publicités récompensées : optionnelles, plafonnées par jour.

enum Err { OK, UNKNOWN, SOLD_OUT, NOT_ENOUGH, LIMIT, UNAVAILABLE }

var data: DataLoader
var cfg: Dictionary


func _init(data_loader: DataLoader) -> void:
	data = data_loader
	cfg = data.shop


static func sstate(state: GameState) -> Dictionary:
	var s: Dictionary = state.data.get_or_add("shop", {})
	s.get_or_add("day", "")
	s.get_or_add("refreshes", 0)
	s.get_or_add("bought", [])       # index des offres du marché achetées aujourd'hui
	s.get_or_add("packs", {})        # pack id -> nombre d'achats
	s.get_or_add("pack_since", {})   # pack id -> date de déblocage (offres à durée)
	s.get_or_add("ads", 0)
	s.get_or_add("receipts", [])     # identifiants de commande déjà honorés (anti double octroi)
	return s


func _roll_day(state: GameState, now_unix: int) -> void:
	var s := sstate(state)
	var key := AfkCalculator.day_key(now_unix)
	if s["day"] != key:
		s["day"] = key
		s["refreshes"] = 0
		s["bought"] = []
		s["ads"] = 0


# ---------------------------------------------------------------- marché

## Offres du jour (définitions), dans l'ordre d'affichage.
func market(state: GameState, now_unix: int) -> Array[Dictionary]:
	_roll_day(state, now_unix)
	var s := sstate(state)
	var rng := RandomNumberGenerator.new()
	rng.seed = ("market|%s|%s|%d" % [state.player_id(), s["day"], int(s["refreshes"])]).hash()
	var pool: Array = (cfg["market"]["offers"] as Array).duplicate()
	var out: Array[Dictionary] = []
	for i in mini(int(cfg["market"]["slots"]), pool.size()):
		var total := 0
		for o in pool:
			total += int(o["weight"])
		var r := rng.randi_range(0, total - 1)
		for j in pool.size():
			r -= int(pool[j]["weight"])
			if r < 0:
				out.append(pool[j])
				pool.remove_at(j)
				break
	return out


func is_bought(state: GameState, index: int, now_unix: int) -> bool:
	_roll_day(state, now_unix)
	return index in sstate(state)["bought"]


func buy_market(state: GameState, index: int, now_unix: int) -> Dictionary:
	var offers := market(state, now_unix)
	if index < 0 or index >= offers.size():
		return {"error": Err.UNKNOWN}
	if is_bought(state, index, now_unix):
		return {"error": Err.SOLD_OUT}
	var o: Dictionary = offers[index]
	if not Wallet.new(state).spend(o["price"], "market:" + o["id"]):
		return {"error": Err.NOT_ENOUGH}
	sstate(state)["bought"].append(index)
	QuestTracker.record(state, "shop_buy")
	return {"error": Err.OK, "granted": Rewards.grant(data, state, o["grant"], "market:" + o["id"])}


func refreshes_left(state: GameState, now_unix: int) -> int:
	_roll_day(state, now_unix)
	return maxi(0, int(cfg["market"]["refreshes_per_day"]) - int(sstate(state)["refreshes"]))


func refresh_cost(state: GameState, now_unix: int) -> int:
	_roll_day(state, now_unix)
	var costs: Array = cfg["market"]["refresh_costs"]
	if costs.is_empty():
		return 0
	return int(costs[mini(int(sstate(state)["refreshes"]), costs.size() - 1)])


func refresh_market(state: GameState, now_unix: int) -> Dictionary:
	if refreshes_left(state, now_unix) <= 0:
		return {"error": Err.LIMIT}
	var cost := refresh_cost(state, now_unix)
	if cost > 0 and not Wallet.new(state).spend({"gems": cost}, "market_refresh"):
		return {"error": Err.NOT_ENOUGH}
	var s := sstate(state)
	s["refreshes"] = int(s["refreshes"]) + 1
	s["bought"] = []
	return {"error": Err.OK, "cost": cost}


# ---------------------------------------------------------------- packs

func pack(pack_id: String) -> Dictionary:
	for p in cfg["packs"]:
		if p["id"] == pack_id:
			return p
	return {}


func pack_by_sku(sku: String) -> Dictionary:
	for p in cfg["packs"]:
		if p["sku"] == sku:
			return p
	return {}


func purchases(state: GameState, pack_id: String) -> int:
	return int(sstate(state)["packs"].get(pack_id, 0))


## Fin de disponibilité d'une offre à durée (0 = sans limite de temps).
func expires_at(state: GameState, p: Dictionary) -> int:
	var dur := int(p.get("duration_h", 0))
	if dur <= 0:
		return 0
	var since := int(sstate(state)["pack_since"].get(p["id"], 0))
	return since + dur * 3600 if since > 0 else 0


## Note le début des offres à durée dès que leur condition est remplie.
func track_unlocks(state: GameState, now_unix: int) -> void:
	var since: Dictionary = sstate(state)["pack_since"]
	for p in cfg["packs"]:
		if int(p.get("duration_h", 0)) > 0 and not since.has(p["id"]) and _requirement_met(state, p):
			since[p["id"]] = now_unix


func _requirement_met(state: GameState, p: Dictionary) -> bool:
	return not p.has("requires_stage") or p["requires_stage"] in state.cleared()


func pack_available(state: GameState, p: Dictionary, now_unix: int) -> bool:
	if not _requirement_met(state, p):
		return false
	var limit := int(p.get("limit", 0))
	if limit > 0 and purchases(state, p["id"]) >= limit:
		return false
	var expiry := expires_at(state, p)
	if int(p.get("duration_h", 0)) > 0 and (expiry == 0 or now_unix >= expiry):
		return false
	return true


func visible_packs(state: GameState, now_unix: int) -> Array[Dictionary]:
	track_unlocks(state, now_unix)
	var out: Array[Dictionary] = []
	for p in cfg["packs"]:
		if pack_available(state, p, now_unix):
			out.append(p)
	return out


func first_bonus_active(state: GameState, p: Dictionary) -> bool:
	return p.has("first_bonus") and purchases(state, p["id"]) == 0


## Versement d'un pack après validation du reçu. `order_id` unique : un reçu déjà honoré
## n'est jamais reversé (rejeu, double notification du magasin).
func grant_pack(state: GameState, sku: String, order_id: String, now_unix: int) -> Dictionary:
	var p := pack_by_sku(sku)
	if p.is_empty():
		return {"error": Err.UNKNOWN}
	var s := sstate(state)
	if order_id in s["receipts"]:
		return {"error": Err.SOLD_OUT}
	if not pack_available(state, p, now_unix):
		return {"error": Err.UNAVAILABLE}
	var rewards: Dictionary = p["grant"]
	if first_bonus_active(state, p):
		rewards = Rewards.merge(rewards, p["first_bonus"])
	s["receipts"].append(order_id)
	s["packs"][p["id"]] = purchases(state, p["id"]) + 1
	QuestTracker.record(state, "shop_buy")
	return {"error": Err.OK, "granted": Rewards.grant(data, state, rewards, "pack:" + p["id"])}


# ---------------------------------------------------------------- publicités

func ads_left(state: GameState, now_unix: int) -> int:
	_roll_day(state, now_unix)
	return maxi(0, int(cfg["ads"]["daily_limit"]) - int(sstate(state)["ads"]))


## À appeler uniquement quand la régie confirme la publicité vue en entier.
func grant_ad(state: GameState, now_unix: int) -> Dictionary:
	if ads_left(state, now_unix) <= 0:
		return {"error": Err.LIMIT}
	var s := sstate(state)
	s["ads"] = int(s["ads"]) + 1
	QuestTracker.record(state, "ad_watch")
	return {"error": Err.OK, "granted": Rewards.grant(data, state, cfg["ads"]["rewards"], "ad")}
