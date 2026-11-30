class_name Wallet
extends RefCounted
## Portefeuille : crédits et débits de monnaies/matériaux.
## Débit atomique : si une seule ressource manque, rien n'est débité.
## Les montants sont des entiers ≥ 0 ; un montant négatif est refusé (anti-abus).

var state: GameState
var journal: Array[Dictionary] = []   # [{op, deltas, reason}] (diagnostic, non sauvegardé)


func _init(game_state: GameState) -> void:
	state = game_state


func balance(id: String) -> int:
	return state.balance(id)


func can_afford(costs: Dictionary) -> bool:
	for id in costs:
		var amount := int(costs[id])
		if amount < 0 or state.balance(id) < amount:
			return false
	return true


## Retourne les ressources manquantes {id: quantité manquante}.
func missing(costs: Dictionary) -> Dictionary:
	var out := {}
	for id in costs:
		var gap := int(costs[id]) - state.balance(id)
		if gap > 0:
			out[id] = gap
	return out


func spend(costs: Dictionary, reason: String = "") -> bool:
	if not can_afford(costs):
		return false
	for id in costs:
		state._set_balance(id, state.balance(id) - int(costs[id]))
	QuestTracker.record(state, "gems_spent", int(costs.get("gems", 0)))
	journal.append({"op": "spend", "deltas": costs.duplicate(), "reason": reason})
	return true


func add(gains: Dictionary, reason: String = "") -> bool:
	for id in gains:
		if int(gains[id]) < 0:
			return false
	for id in gains:
		if int(gains[id]) == 0:
			continue
		state._set_balance(id, state.balance(id) + int(gains[id]))
	journal.append({"op": "add", "deltas": gains.duplicate(), "reason": reason})
	return true
