class_name QuestTracker
extends RefCounted
## Compteurs d'activité du joueur, alimentés par toutes les actions de jeu.
##  - stats : totaux de vie (combats gagnés, tirages, niveaux montés…) ;
##  - best  : records (étage de tour, étapes de campagne terminées…).
## Aucune dépendance aux données ni à l'horloge : les quêtes de période
## comparent ces totaux à une ligne de base prise au début du jour/de la semaine.

const EVENTS := [
	"login", "battle_win", "campaign_clear", "summon", "afk_claim", "afk_quick",
	"hero_level", "hero_star", "equip_upgrade", "tower_win", "dungeon_run",
	"shop_buy", "ad_watch", "gems_spent", "arena_fight", "guild_checkin",
]


static func tracker(state: GameState) -> Dictionary:
	var q: Dictionary = state.data.get_or_add("quests", {})
	q.get_or_add("stats", {})
	q.get_or_add("best", {})
	return q


static func record(state: GameState, event: String, amount: int = 1) -> void:
	if amount <= 0:
		return
	var s: Dictionary = tracker(state)["stats"]
	s[event] = int(s.get(event, 0)) + amount


static func record_best(state: GameState, key: String, value: int) -> void:
	var b: Dictionary = tracker(state)["best"]
	if value > int(b.get(key, 0)):
		b[key] = value


static func stat(state: GameState, event: String) -> int:
	return int(tracker(state)["stats"].get(event, 0))


static func best(state: GameState, key: String) -> int:
	return int(tracker(state)["best"].get(key, 0))
