class_name Rewards
extends RefCounted
## Versement de récompenses dans l'état. Format :
## {gold, gems, hero_xp, energy, items: [{id, qty}] ou {id: qty}, equipment: [item_id]}
## Retourne le résumé effectivement versé (avec les uid d'équipement créés).


static func grant(data: DataLoader, state: GameState, rewards: Dictionary, reason: String = "") -> Dictionary:
	var gains := {}
	for k in GameState.CURRENCIES:
		if int(rewards.get(k, 0)) > 0:
			gains[k] = int(rewards[k])
	var items: Variant = rewards.get("items", [])
	if items is Array:
		for it in items:
			gains[it["id"]] = int(gains.get(it["id"], 0)) + int(it["qty"])
	elif items is Dictionary:
		for id in items:
			gains[id] = int(gains.get(id, 0)) + int(items[id])
	Wallet.new(state).add(gains, reason)
	var uids: Array[int] = []
	var eq := EquipmentSystem.new(data)
	for item_id in rewards.get("equipment", []):
		uids.append(eq.create(state, item_id))
	var summary := gains.duplicate()
	summary["equipment"] = rewards.get("equipment", []).duplicate()
	summary["equipment_uids"] = uids
	return summary


## Additionne deux lots de récompenses (affichage groupé).
static func merge(a: Dictionary, b: Dictionary) -> Dictionary:
	var out := a.duplicate(true)
	for k in b:
		if b[k] is int:
			out[k] = int(out.get(k, 0)) + int(b[k])
		elif b[k] is Array:
			var arr: Array = out.get(k, []).duplicate()
			arr.append_array(b[k])
			out[k] = arr
	return out


## Définition de récompenses → résumé à plat {monnaie|objet: qté, equipment: [...]}
## (même forme que le résumé de grant, pour l'aperçu à l'écran).
static func flatten(rewards: Dictionary) -> Dictionary:
	var out := {}
	for k in GameState.CURRENCIES:
		if int(rewards.get(k, 0)) > 0:
			out[k] = int(rewards[k])
	var items: Variant = rewards.get("items", [])
	if items is Array:
		for it in items:
			out[it["id"]] = int(out.get(it["id"], 0)) + int(it["qty"])
	elif items is Dictionary:
		for id in items:
			out[id] = int(out.get(id, 0)) + int(items[id])
	out["equipment"] = rewards.get("equipment", []).duplicate()
	return out
