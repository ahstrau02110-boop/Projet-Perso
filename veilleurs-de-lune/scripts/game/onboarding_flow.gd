class_name OnboardingFlow
extends RefCounted
## Onboarding guidé : suite d'étapes (config/onboarding.json) validées soit par un
## appui (« tap »), soit par l'événement de jeu réel attendu (« event »).
## L'étape courante est sauvegardée : l'app peut être fermée à tout moment.
## Les récompenses d'étape (`grant`) sont versées une seule fois, même en cas de saut.

var data: DataLoader


func _init(data_loader: DataLoader) -> void:
	data = data_loader


static func ostate(state: GameState) -> Dictionary:
	var o: Dictionary = state.data.get_or_add("onboarding", {})
	o.get_or_add("step", 0)
	o.get_or_add("done", false)
	o.get_or_add("granted", [])
	return o


func steps() -> Array:
	return data.onboarding.get("steps", [])


func is_active(state: GameState) -> bool:
	return not ostate(state)["done"] and not steps().is_empty()


func step_index(state: GameState) -> int:
	return int(ostate(state)["step"])


func current(state: GameState) -> Dictionary:
	if not is_active(state):
		return {}
	var i := step_index(state)
	return steps()[i] if i < steps().size() else {}


## Appui sur la bulle : valide une étape « tap ».
func tap(state: GameState) -> bool:
	var st := current(state)
	if st.is_empty() or st["advance"] != "tap":
		return false
	_complete(state, st)
	return true


## Événement de jeu : valide l'étape courante s'il est celui attendu.
func handle(state: GameState, event: String) -> bool:
	var st := current(state)
	if st.is_empty() or st["advance"] != "event" or st.get("event", "") != event:
		return false
	_complete(state, st)
	return true


## Rattrapage au chargement : une étape de combat déjà gagnée (fermeture de l'app entre
## la victoire et l'événement) ou une invocation novice déjà faite est validée d'office.
func catch_up(state: GameState, gacha: GachaService) -> void:
	var guard := 0
	while guard < 64:
		guard += 1
		var st := current(state)
		if st.is_empty() or st["advance"] != "event":
			return
		var ev: String = st["event"]
		var ok := false
		if ev.begins_with("stage_cleared:"):
			ok = ev.trim_prefix("stage_cleared:") in state.cleared()
		elif ev == "summon_done":
			ok = gacha.banner_pulls(state, "beginner") > 0
		if not ok:
			return
		_complete(state, st)


## Saut du tutoriel : toutes les récompenses restantes sont versées.
func skip(state: GameState) -> void:
	for st in steps():
		_grant(state, st)
	ostate(state)["done"] = true


func _complete(state: GameState, st: Dictionary) -> void:
	_grant(state, st)
	var o := ostate(state)
	o["step"] = int(o["step"]) + 1
	if int(o["step"]) >= steps().size():
		o["done"] = true


func _grant(state: GameState, st: Dictionary) -> void:
	var o := ostate(state)
	if st.has("grant") and not (st["id"] in o["granted"]):
		o["granted"].append(st["id"])
		Rewards.grant(data, state, st["grant"], "onboarding:" + st["id"])
