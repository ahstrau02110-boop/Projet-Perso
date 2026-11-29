class_name GameState
extends RefCounted
## Vue typée sur l'état sauvegardé (Dictionary de SaveManager.data).
## Toute la logique P2 (portefeuille, progression, équipement, campagne, AFK)
## lit et écrit l'état à travers cette classe : la sauvegarde reste un simple JSON.

const CURRENCIES := ["gold", "gems", "energy", "hero_xp"]

var data: Dictionary


func _init(state: Dictionary) -> void:
	data = state
	# structure minimale (état neuf ou partiel dans les tests)
	data.get_or_add("currencies", {})
	data.get_or_add("heroes", {})
	var inv: Dictionary = data.get_or_add("inventory", {})
	inv.get_or_add("materials", {})
	inv.get_or_add("equipment", [])
	data.get_or_add("next_uid", 1)
	data.get_or_add("formation", [])
	var camp: Dictionary = data.get_or_add("campaign", {})
	camp.get_or_add("cleared", [])
	camp.get_or_add("chapter", "ch1")
	var afk: Dictionary = data.get_or_add("afk", {})
	afk.get_or_add("last_claim", 0)
	afk.get_or_add("quick_day", "")
	afk.get_or_add("quick_used", 0)


# ---------------------------------------------------------------- héros

func heroes() -> Dictionary:
	return data["heroes"]


func has_hero(id: String) -> bool:
	return heroes().has(id)


func hero(id: String) -> Dictionary:
	return heroes().get(id, {})


## Ajoute un héros possédé (niveau 1, étoiles de départ selon la rareté).
func add_hero(id: String, stars: int) -> Dictionary:
	if has_hero(id):
		return hero(id)
	var h := {"level": 1, "stars": stars, "awaken": 0,
		"equipment": {"weapon": 0, "armor": 0, "helm": 0, "accessory": 0}}
	heroes()[id] = h
	return h


func formation() -> Array:
	return data["formation"]


# ---------------------------------------------------------------- inventaire

func currencies() -> Dictionary:
	return data["currencies"]


func materials() -> Dictionary:
	return data["inventory"]["materials"]


func equipment_list() -> Array:
	return data["inventory"]["equipment"]


func equipment_instance(uid: int) -> Dictionary:
	for e in equipment_list():
		if int(e["uid"]) == uid:
			return e
	return {}


func next_uid() -> int:
	var u: int = int(data["next_uid"])
	data["next_uid"] = u + 1
	return u


## Solde d'une ressource : monnaie ou matériau.
func balance(id: String) -> int:
	if id in CURRENCIES:
		return int(currencies().get(id, 0))
	return int(materials().get(id, 0))


func _set_balance(id: String, value: int) -> void:
	if id in CURRENCIES:
		currencies()[id] = value
	else:
		if value <= 0:
			materials().erase(id)
		else:
			materials()[id] = value


# ---------------------------------------------------------------- campagne / AFK

func cleared() -> Array:
	return data["campaign"]["cleared"]


func afk() -> Dictionary:
	return data["afk"]


func player_id() -> String:
	return data.get("profile", {}).get("player_id", "local")
