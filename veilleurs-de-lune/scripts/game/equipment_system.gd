class_name EquipmentSystem
extends RefCounted
## Équipement : instances (uid, item, level), port par un héros (1 pièce par emplacement),
## amélioration (or + poussière runique, niveau max selon rareté), bonus de sets 2/4 pièces.

const SLOTS := ["weapon", "armor", "helm", "accessory"]

enum Err { OK, NOT_FOUND, WRONG_HERO, MAXED, NOT_ENOUGH }

var data: DataLoader
var cfg: Dictionary


func _init(data_loader: DataLoader) -> void:
	data = data_loader
	cfg = data.progression.get("equipment", {})


func def_of(inst: Dictionary) -> Dictionary:
	return data.equipment[inst["item"]]


func create(state: GameState, item_id: String, level: int = 0) -> int:
	var uid := state.next_uid()
	state.equipment_list().append({"uid": uid, "item": item_id, "level": level})
	return uid


func max_level(inst: Dictionary) -> int:
	return int(cfg["max_level"][def_of(inst)["rarity"]])


func upgrade_cost(inst: Dictionary) -> Dictionary:
	var n := int(inst["level"]) + 1
	return {"gold": Curves.eval(cfg["cost_gold"], n), "rune_dust": Curves.eval(cfg["cost_rune_dust"], n)}


func upgrade(state: GameState, uid: int) -> Err:
	var inst := state.equipment_instance(uid)
	if inst.is_empty():
		return Err.NOT_FOUND
	if int(inst["level"]) >= max_level(inst):
		return Err.MAXED
	if not Wallet.new(state).spend(upgrade_cost(inst), "equip_upgrade"):
		return Err.NOT_ENOUGH
	inst["level"] = int(inst["level"]) + 1
	QuestTracker.record(state, "equip_upgrade")
	return Err.OK


## Stats apportées par une pièce : principale (valeur + niveau × croissance) + secondaires.
func item_stats(inst: Dictionary) -> Dictionary:
	var d := def_of(inst)
	var out := {}
	var main: Dictionary = d["main"]
	out[main["stat"]] = int(main["value"]) + int(main["per_level"]) * int(inst["level"])
	for s in d["subs"]:
		out[s["stat"]] = int(out.get(s["stat"], 0)) + int(s["value"])
	return out


func wearer(state: GameState, uid: int) -> String:
	for hid in state.heroes():
		var eq: Dictionary = state.hero(hid)["equipment"]
		for slot in eq:
			if int(eq[slot]) == uid:
				return hid
	return ""


func equip(state: GameState, hero_id: String, uid: int) -> Err:
	var inst := state.equipment_instance(uid)
	if inst.is_empty() or not state.has_hero(hero_id):
		return Err.NOT_FOUND
	var slot: String = def_of(inst)["slot"]
	var prev := wearer(state, uid)
	if prev != "":
		state.hero(prev)["equipment"][slot] = 0
	state.hero(hero_id)["equipment"][slot] = uid
	return Err.OK


func unequip(state: GameState, hero_id: String, slot: String) -> Err:
	if not state.has_hero(hero_id):
		return Err.NOT_FOUND
	state.hero(hero_id)["equipment"][slot] = 0
	return Err.OK


func hero_items(state: GameState, hero_id: String) -> Array[Dictionary]:
	var out: Array[Dictionary] = []
	if not state.has_hero(hero_id):
		return out
	var eq: Dictionary = state.hero(hero_id)["equipment"]
	for slot in SLOTS:
		var uid := int(eq.get(slot, 0))
		if uid > 0:
			var inst := state.equipment_instance(uid)
			if not inst.is_empty():
				out.append(inst)
	return out


## Modificateurs actifs des sets portés (2 et 4 pièces cumulables).
func set_mods(state: GameState, hero_id: String) -> Array[Dictionary]:
	var counts := {}
	for inst in hero_items(state, hero_id):
		var s: String = def_of(inst)["set"]
		counts[s] = int(counts.get(s, 0)) + 1
	var out: Array[Dictionary] = []
	for s in counts:
		for b in data.sets[s]["bonuses"]:
			if int(counts[s]) >= int(b["pieces"]):
				for m in b["mods"]:
					out.append(m)
	return out


## Pièces libres (ou portées par un autre héros) pour un emplacement, meilleures d'abord.
func candidates(state: GameState, slot: String) -> Array[Dictionary]:
	var order := {"legendary": 0, "epic": 1, "rare": 2, "common": 3}
	var out: Array[Dictionary] = []
	for inst in state.equipment_list():
		if def_of(inst)["slot"] == slot:
			out.append(inst)
	out.sort_custom(func(a: Dictionary, b: Dictionary) -> bool:
		var ra: int = order[def_of(a)["rarity"]]
		var rb: int = order[def_of(b)["rarity"]]
		if ra != rb:
			return ra < rb
		if int(a["level"]) != int(b["level"]):
			return int(a["level"]) > int(b["level"])
		return int(a["uid"]) < int(b["uid"]))
	return out
