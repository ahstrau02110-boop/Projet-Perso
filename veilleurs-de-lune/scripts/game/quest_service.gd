class_name QuestService
extends RefCounted
## Quêtes quotidiennes/hebdomadaires, succès et coffres d'activité.
## Progression d'une quête de période = compteur de vie (QuestTracker) − ligne de base
## prise au début de la période (jour UTC, semaine commençant le lundi UTC).
## Les succès lisent directement les compteurs de vie ou les records, et forment des
## chaînes (`after`) : un succès n'apparaît qu'une fois le précédent réclamé.

enum Err { OK, UNKNOWN, NOT_DONE, CLAIMED, LOCKED }

const PERIODS := {"daily": "day", "weekly": "week"}

var data: DataLoader


func _init(data_loader: DataLoader) -> void:
	data = data_loader


static func qstate(state: GameState) -> Dictionary:
	var q := QuestTracker.tracker(state)
	for p in ["daily", "weekly"]:
		var s: Dictionary = q.get_or_add(p, {})
		s.get_or_add("key", "")
		s.get_or_add("base", {})
		s.get_or_add("claimed", [])
		s.get_or_add("points", 0)
		s.get_or_add("chests", [])
	q.get_or_add("achievements", [])
	return q


## Clé de semaine : date UTC du lundi de la semaine.
static func week_key(now_unix: int) -> String:
	var d := Time.get_date_dict_from_unix_time(now_unix)
	var since_monday := (int(d["weekday"]) + 6) % 7
	return AfkCalculator.day_key(now_unix - since_monday * 86400)


## Réinitialise les périodes échues. Une nouvelle journée compte comme une connexion.
## Retourne true si une période a changé.
func refresh(state: GameState, now_unix: int) -> bool:
	var q := qstate(state)
	var changed := false
	var keys := {"daily": AfkCalculator.day_key(now_unix), "weekly": week_key(now_unix)}
	for p in ["daily", "weekly"]:
		var s: Dictionary = q[p]
		if s["key"] != keys[p]:
			s["key"] = keys[p]
			s["base"] = (q["stats"] as Dictionary).duplicate()
			s["claimed"] = []
			s["points"] = 0
			s["chests"] = []
			changed = true
	if changed and (q["daily"]["base"] as Dictionary).get("login", 0) == QuestTracker.stat(state, "login"):
		QuestTracker.record(state, "login")
	return changed


## Quêtes d'un type, triées ; les succès ne montrent que le maillon courant de chaque chaîne.
func list(state: GameState, kind: String) -> Array[Dictionary]:
	var out: Array[Dictionary] = []
	var claimed: Array = qstate(state)["achievements"]
	for id in data.quests:
		var q: Dictionary = data.quests[id]
		if q["kind"] != kind:
			continue
		if kind == "achievement":
			if id in claimed:
				continue
			if q.has("after") and not (q["after"] in claimed):
				continue
		out.append(q)
	out.sort_custom(func(a: Dictionary, b: Dictionary) -> bool:
		if a["key"] != b["key"] and kind == "achievement":
			return String(a["key"]) < String(b["key"])
		return int(a["order"]) < int(b["order"]))
	return out


func progress(state: GameState, quest_id: String) -> int:
	var q: Dictionary = data.quests[quest_id]
	var value := 0
	if q["source"] == "best":
		# records dérivés de l'état (robustes aux sauvegardes antérieures au suivi)
		match q["key"]:
			"heroes": value = state.heroes().size()
			"campaign": value = state.cleared().size()
			"tower": value = TowerService.tstate(state)["floor"]
			_: value = QuestTracker.best(state, q["key"])
	else:
		value = QuestTracker.stat(state, q["key"])
		if PERIODS.has(q["kind"]):
			value -= int(qstate(state)[q["kind"]]["base"].get(q["key"], 0))
	return clampi(value, 0, int(q["count"]))


func is_done(state: GameState, quest_id: String) -> bool:
	return progress(state, quest_id) >= int(data.quests[quest_id]["count"])


func is_claimed(state: GameState, quest_id: String) -> bool:
	var q: Dictionary = data.quests[quest_id]
	if q["kind"] == "achievement":
		return quest_id in qstate(state)["achievements"]
	return quest_id in qstate(state)[q["kind"]]["claimed"]


## `unlocked` : fonctions débloquées (une quête liée à une fonction verrouillée est grisée).
func claim(state: GameState, quest_id: String, unlocked: Callable = Callable()) -> Dictionary:
	if not data.quests.has(quest_id):
		return {"error": Err.UNKNOWN}
	var q: Dictionary = data.quests[quest_id]
	if q.has("feature") and unlocked.is_valid() and not unlocked.call(q["feature"]):
		return {"error": Err.LOCKED}
	if is_claimed(state, quest_id):
		return {"error": Err.CLAIMED}
	if not is_done(state, quest_id):
		return {"error": Err.NOT_DONE}
	if q["kind"] == "achievement":
		qstate(state)["achievements"].append(quest_id)
	else:
		var s: Dictionary = qstate(state)[q["kind"]]
		s["claimed"].append(quest_id)
		s["points"] = int(s["points"]) + int(q.get("points", 0))
	var granted := Rewards.grant(data, state, q["rewards"], "quest:" + quest_id)
	return {"error": Err.OK, "granted": granted}


func points(state: GameState, period: String) -> int:
	return int(qstate(state)[period]["points"])


func chests(period: String) -> Array:
	return data.quests_config.get(period + "_chests", [])


func chest_claimed(state: GameState, period: String, index: int) -> bool:
	return index in qstate(state)[period]["chests"]


func claim_chest(state: GameState, period: String, index: int) -> Dictionary:
	var list_c := chests(period)
	if index < 0 or index >= list_c.size():
		return {"error": Err.UNKNOWN}
	if chest_claimed(state, period, index):
		return {"error": Err.CLAIMED}
	if points(state, period) < int(list_c[index]["points"]):
		return {"error": Err.NOT_DONE}
	qstate(state)[period]["chests"].append(index)
	return {"error": Err.OK, "granted": Rewards.grant(data, state, list_c[index]["rewards"], "activity:%s:%d" % [period, index])}


## Nombre de récompenses à réclamer (pastille de notification).
func claimable_count(state: GameState, unlocked: Callable = Callable()) -> int:
	var n := 0
	for kind in ["daily", "weekly", "achievement"]:
		for q in list(state, kind):
			if q.has("feature") and unlocked.is_valid() and not unlocked.call(q["feature"]):
				continue
			if not is_claimed(state, q["id"]) and is_done(state, q["id"]):
				n += 1
	for period in ["daily", "weekly"]:
		var c := chests(period)
		for i in c.size():
			if not chest_claimed(state, period, i) and points(state, period) >= int(c[i]["points"]):
				n += 1
	return n
