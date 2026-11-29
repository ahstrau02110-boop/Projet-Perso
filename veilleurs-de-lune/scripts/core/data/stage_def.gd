class_name StageDef
extends RefCounted
## Définition d'une étape. formation : [{unit, slot, level}] (slots 0-1 avant, 2-4 arrière).

const DEFAULT_TIME_LIMIT_MS := 90000

var id: String
var chapter: String
var index: int
var is_boss: bool
var battle_bg: String
var time_limit_ms: int
var recommended_level: int
var formation: Array[Dictionary] = []
var first_clear_rewards: Dictionary
var repeat_rewards: Dictionary


static func from_dict(d: Dictionary) -> StageDef:
	var s := StageDef.new()
	s.id = d["id"]
	s.chapter = d["chapter"]
	s.index = d["index"]
	s.is_boss = d.get("is_boss", false)
	s.battle_bg = d["battle_bg"]
	s.time_limit_ms = d.get("time_limit_ms", DEFAULT_TIME_LIMIT_MS)
	s.recommended_level = d["recommended_level"]
	for f in d["formation"]:
		s.formation.append(f)
	s.first_clear_rewards = d["rewards"]["first_clear"]
	s.repeat_rewards = d["rewards"].get("repeat", {})
	return s
